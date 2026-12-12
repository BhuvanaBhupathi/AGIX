package auth

import (
	"testing"
	"time"
)

func TestTokenServiceGenerateAndValidate(t *testing.T) {
	svc := NewTokenService("test-secret-key-for-unit-tests")
	token, err := svc.GenerateClientReviewLink("proj-orblinn", "client@orblinn.com", time.Hour)
	if err != nil {
		t.Fatalf("failed to generate token: %v", err)
	}

	claims, err := svc.ValidateToken(token)
	if err != nil {
		t.Fatalf("expected valid token, got error: %v", err)
	}

	if claims.ProjectID != "proj-orblinn" {
		t.Fatalf("expected project ID proj-orblinn, got %s", claims.ProjectID)
	}
	if claims.Role != RoleClientViewer {
		t.Fatalf("expected role %s, got %s", RoleClientViewer, claims.Role)
	}
}

func TestTokenServiceRejectsTamperedAndExpiredTokens(t *testing.T) {
	svc := NewTokenService("test-secret-key")
	expired, err := svc.GenerateClientReviewLink("proj-1", "a@b.com", -time.Minute)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if _, err := svc.ValidateToken(expired); err == nil {
		t.Fatalf("expected error for expired token")
	}

	valid, _ := svc.GenerateClientReviewLink("proj-1", "a@b.com", time.Hour)
	if _, err := svc.ValidateToken(valid + "tamper"); err == nil {
		t.Fatalf("expected error for tampered signature")
	}
}
