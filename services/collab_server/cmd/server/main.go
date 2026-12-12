// AGIX Real-Time Collaboration Daemon in Go.
package main

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/agix/collab-server/internal/auth"
	"github.com/agix/collab-server/internal/hub"
	"github.com/agix/collab-server/internal/protocol"
	"github.com/agix/collab-server/internal/room"
)

const (
	maxApprovalBodyBytes = 64 << 10 // 64 KB
	rateLimitMaxRequests = 120
	rateLimitWindow      = time.Minute
)

type rateLimiter struct {
	mu      sync.Mutex
	buckets map[string][]time.Time
}

func newRateLimiter() *rateLimiter {
	return &rateLimiter{buckets: make(map[string][]time.Time)}
}

func (rl *rateLimiter) Allow(key string) bool {
	now := time.Now()
	cutoff := now.Add(-rateLimitWindow)

	rl.mu.Lock()
	defer rl.mu.Unlock()

	recent := rl.buckets[key][:0]
	for _, ts := range rl.buckets[key] {
		if ts.After(cutoff) {
			recent = append(recent, ts)
		}
	}
	if len(recent) >= rateLimitMaxRequests {
		rl.buckets[key] = recent
		return false
	}
	rl.buckets[key] = append(recent, now)
	return true
}

func extractBearerOrReviewToken(r *http.Request) string {
	authHeader := strings.TrimSpace(r.Header.Get("Authorization"))
	if len(authHeader) > 7 && strings.EqualFold(authHeader[:7], "Bearer ") {
		return strings.TrimSpace(authHeader[7:])
	}
	if reviewTok := strings.TrimSpace(r.Header.Get("X-Review-Token")); reviewTok != "" {
		return reviewTok
	}
	return ""
}

func clientIPKey(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil && host != "" {
		return host
	}
	return r.RemoteAddr
}

func writeJSONError(w http.ResponseWriter, status int, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"error": msg,
	})
}

func isAllowedRole(role auth.UserRole, allowed []auth.UserRole) bool {
	for _, candidate := range allowed {
		if role == candidate {
			return true
		}
	}
	return false
}

// NewServerMux builds the authenticated HTTP handler for the Go collab daemon.
func NewServerMux(collabHub *hub.Hub, roomManager *room.Manager, tokenSvc *auth.TokenService) http.Handler {
	mux := http.NewServeMux()
	limiter := newRateLimiter()

	withRateAndAuth := func(allowedRoles []auth.UserRole, next func(http.ResponseWriter, *http.Request, *auth.TokenClaims)) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			if !limiter.Allow(clientIPKey(r)) {
				writeJSONError(w, http.StatusTooManyRequests, "rate limit exceeded")
				return
			}

			rawToken := extractBearerOrReviewToken(r)
			if rawToken == "" {
				writeJSONError(w, http.StatusUnauthorized, "missing bearer or review token")
				return
			}

			claims, err := tokenSvc.ValidateToken(rawToken)
			if err != nil {
				writeJSONError(w, http.StatusUnauthorized, "invalid or expired token")
				return
			}

			if !isAllowedRole(claims.Role, allowedRoles) {
				writeJSONError(w, http.StatusForbidden, "insufficient role permissions")
				return
			}

			next(w, r, claims)
		}
	}

	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"status":      "online",
			"engine":      "AGIX Real-Time Go Sync Daemon",
			"concurrency": "goroutines",
			"auth":        "jwt-hs256",
			"uptime":      time.Now().Format(time.RFC3339),
		})
	})

	projectRoles := []auth.UserRole{
		auth.RoleLeadDesigner,
		auth.RoleCollaborator,
		auth.RoleClientViewer,
	}

	mux.HandleFunc("/api/project/state", withRateAndAuth(projectRoles, func(w http.ResponseWriter, r *http.Request, claims *auth.TokenClaims) {
		if r.Method != http.MethodGet {
			writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}

		requestedProjectID := strings.TrimSpace(r.URL.Query().Get("projectId"))
		if requestedProjectID != "" && requestedProjectID != claims.ProjectID {
			writeJSONError(w, http.StatusForbidden, "token is not authorized for requested projectId")
			return
		}

		state := roomManager.GetOrCreate(claims.ProjectID)
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(state)
	}))

	mux.HandleFunc("/api/approval/submit", withRateAndAuth(projectRoles, func(w http.ResponseWriter, r *http.Request, claims *auth.TokenClaims) {
		if r.Method != http.MethodPost {
			writeJSONError(w, http.StatusMethodNotAllowed, "method not allowed")
			return
		}

		r.Body = http.MaxBytesReader(w, r.Body, maxApprovalBodyBytes)
		var payload protocol.ClientApprovalPayload
		dec := json.NewDecoder(r.Body)
		dec.DisallowUnknownFields()
		if err := dec.Decode(&payload); err != nil {
			var maxBytesErr *http.MaxBytesError
			if errors.As(err, &maxBytesErr) {
				writeJSONError(w, http.StatusRequestEntityTooLarge, "request body exceeds 64KB limit")
				return
			}
			writeJSONError(w, http.StatusBadRequest, "invalid approval payload")
			return
		}

		if payload.ProjectID != "" && payload.ProjectID != claims.ProjectID {
			writeJSONError(w, http.StatusForbidden, "cross-project approval submission rejected")
			return
		}
		if claims.ClientEmail != "" && payload.ClientEmail != "" && !strings.EqualFold(payload.ClientEmail, claims.ClientEmail) {
			writeJSONError(w, http.StatusForbidden, "client_email does not match verified review token")
			return
		}
		if payload.DirectionID == "" {
			writeJSONError(w, http.StatusBadRequest, "direction_id is required")
			return
		}

		payload.ProjectID = claims.ProjectID
		actorEmail := claims.ClientEmail
		if actorEmail == "" {
			actorEmail = payload.ClientEmail
		}

		collabHub.BroadcastEvent(protocol.EventEnvelope{
			Type:      protocol.EventClientApproval,
			ProjectID: claims.ProjectID,
			UserID:    actorEmail,
			Payload:   payload,
		})

		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]interface{}{
			"success":    true,
			"project_id": claims.ProjectID,
			"status":     "approval_broadcasted",
		})
	}))

	return mux
}

func loadJWTSecret() string {
	if secret := strings.TrimSpace(os.Getenv("COLLAB_JWT_SECRET")); secret != "" {
		return secret
	}
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		log.Fatalf("Failed to generate ephemeral COLLAB_JWT_SECRET: %v", err)
	}
	log.Println("[AGIX WARN] COLLAB_JWT_SECRET not set; using ephemeral in-memory key for this process.")
	return hex.EncodeToString(buf)
}

func main() {
	port := 8080
	collabHub := hub.NewHub()
	go collabHub.Run()

	roomManager := room.NewManager()
	tokenSvc := auth.NewTokenService(loadJWTSecret())
	handler := NewServerMux(collabHub, roomManager, tokenSvc)

	log.Printf("[AGIX] Authenticated Go Collab Server starting on port :%d\n", port)
	if err := http.ListenAndServe(fmt.Sprintf(":%d", port), handler); err != nil {
		log.Fatalf("Server startup failed: %v", err)
	}
}
