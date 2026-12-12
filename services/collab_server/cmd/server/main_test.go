package main

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/agix/collab-server/internal/auth"
	"github.com/agix/collab-server/internal/hub"
	"github.com/agix/collab-server/internal/room"
)

func setupTestServer() (*hub.Hub, *auth.TokenService, http.Handler) {
	h := hub.NewHub()
	go h.Run()
	rm := room.NewManager()
	ts := auth.NewTokenService("test-super-secret-signing-key-32bytes")
	return h, ts, NewServerMux(h, rm, ts)
}

func TestHealthHandler(t *testing.T) {
	_, _, handler := setupTestServer()
	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	rec := httptest.NewRecorder()

	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "online") {
		t.Fatalf("unexpected health response: %d %s", rec.Code, rec.Body.String())
	}
}

func TestCollabEndpointsRequireAuth(t *testing.T) {
	_, _, handler := setupTestServer()

	// Unauthenticated state request -> 401
	req1 := httptest.NewRequest(http.MethodGet, "/api/project/state?projectId=orblinn", nil)
	rec1 := httptest.NewRecorder()
	handler.ServeHTTP(rec1, req1)
	if rec1.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for unauthenticated state request, got %d", rec1.Code)
	}

	// Unauthenticated approval submission -> 401
	req2 := httptest.NewRequest(http.MethodPost, "/api/approval/submit", strings.NewReader(`{"direction_id":"d1","approved":true}`))
	rec2 := httptest.NewRecorder()
	handler.ServeHTTP(rec2, req2)
	if rec2.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for unauthenticated approval submission, got %d", rec2.Code)
	}
}

func TestCrossProjectRejectionAndVerifiedBroadcast(t *testing.T) {
	_, ts, handler := setupTestServer()
	tok, err := ts.GenerateClientReviewLink("proj-orblinn", "client@orblinn.com", time.Hour)
	if err != nil {
		t.Fatalf("token generation failed: %v", err)
	}

	// Querying a different projectId -> 403 Forbidden
	reqWrong := httptest.NewRequest(http.MethodGet, "/api/project/state?projectId=proj-other", nil)
	reqWrong.Header.Set("Authorization", "Bearer "+tok)
	recWrong := httptest.NewRecorder()
	handler.ServeHTTP(recWrong, reqWrong)
	if recWrong.Code != http.StatusForbidden {
		t.Fatalf("expected 403 on cross-project state read, got %d", recWrong.Code)
	}

	// Submitting cross-project approval -> 403 Forbidden
	reqCross := httptest.NewRequest(http.MethodPost, "/api/approval/submit", strings.NewReader(`{"project_id":"proj-other","direction_id":"dir-1","approved":true}`))
	reqCross.Header.Set("Authorization", "Bearer "+tok)
	recCross := httptest.NewRecorder()
	handler.ServeHTTP(recCross, reqCross)
	if recCross.Code != http.StatusForbidden {
		t.Fatalf("expected 403 on cross-project approval submit, got %d", recCross.Code)
	}

	// Valid approval request returns verified project_id (never "active")
	reqOK := httptest.NewRequest(http.MethodPost, "/api/approval/submit", strings.NewReader(`{"project_id":"proj-orblinn","direction_id":"dir-1","direction_name":"Editorial","approved":true}`))
	reqOK.Header.Set("Authorization", "Bearer "+tok)
	recOK := httptest.NewRecorder()
	handler.ServeHTTP(recOK, reqOK)
	if recOK.Code != http.StatusOK {
		t.Fatalf("expected 200 on valid approval submit, got %d: %s", recOK.Code, recOK.Body.String())
	}

	var resp map[string]interface{}
	if err := json.Unmarshal(recOK.Body.Bytes(), &resp); err != nil {
		t.Fatalf("invalid json response: %v", err)
	}
	if resp["project_id"] != "proj-orblinn" {
		t.Fatalf("expected project_id=proj-orblinn, got %v", resp["project_id"])
	}
}

func TestOversizedApprovalBodyRejected(t *testing.T) {
	_, ts, handler := setupTestServer()
	tok, _ := ts.GenerateStudioToken("proj-nova", auth.RoleLeadDesigner, "lead@studio.com", time.Hour)

	hugeNotes := strings.Repeat("A", 70*1024)
	body := bytes.NewBufferString(`{"direction_id":"dir-1","notes":"` + hugeNotes + `","approved":true}`)
	req := httptest.NewRequest(http.MethodPost, "/api/approval/submit", body)
	req.Header.Set("Authorization", "Bearer "+tok)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("expected 413 for >64KB payload, got %d", rec.Code)
	}
}
