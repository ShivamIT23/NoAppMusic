package handlers

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"noappmusic/backend/internal/auth"
	"noappmusic/backend/internal/config"
	"noappmusic/backend/internal/d1"
	"noappmusic/backend/internal/localmusic"
	"noappmusic/backend/internal/online"
	"noappmusic/backend/internal/r2"
)

func newTestMux(enableLocalDisk bool) *http.ServeMux {
	cfg := &config.Config{
		Env:             "test",
		AuthSecret:      "test-secret-key",
		EnableLocalDisk: enableLocalDisk,
	}
	db := d1.New(cfg)
	r2c := r2.New(cfg)
	authSvc := auth.New(cfg, db)
	localSvc := localmusic.New(cfg)
	onlineSvc := online.New()
	mux := http.NewServeMux()
	New(cfg, db, r2c, authSvc, localSvc, onlineSvc).Register(mux)
	return mux
}

func TestHealthEndpoint(t *testing.T) {
	mux := newTestMux(false)
	req := httptest.NewRequest(http.MethodGet, "/health", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("invalid json: %v", err)
	}
	if body["ok"] != true || body["service"] != "noappmusic-go-backend" {
		t.Fatalf("unexpected body: %v", body)
	}
	if rec.Header().Get("X-Content-Type-Options") != "nosniff" {
		t.Fatal("expected X-Content-Type-Options: nosniff")
	}
}

func TestLocalFoldersDisabledReturns403(t *testing.T) {
	mux := newTestMux(false)
	req := httptest.NewRequest(http.MethodGet, "/api/folders", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 when local disk disabled, got %d", rec.Code)
	}
}

func TestPricingReturnsDefaultPlans(t *testing.T) {
	mux := newTestMux(false)
	req := httptest.NewRequest(http.MethodGet, "/api/pricing", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var body struct {
		OK    bool               `json:"ok"`
		Plans []auth.PlanSummary `json:"plans"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("invalid json: %v", err)
	}
	if !body.OK || len(body.Plans) < 3 {
		t.Fatalf("expected at least 3 default plans, got %+v", body)
	}
}

func newAdminTestMux(adminToken string) *http.ServeMux {
	cfg := &config.Config{
		Env:           "test",
		AuthSecret:    "test-secret-key",
		AdminAPIToken: adminToken,
	}
	db := d1.New(cfg)
	r2c := r2.New(cfg)
	authSvc := auth.New(cfg, db)
	localSvc := localmusic.New(cfg)
	onlineSvc := online.New()
	mux := http.NewServeMux()
	New(cfg, db, r2c, authSvc, localSvc, onlineSvc).Register(mux)
	return mux
}

func TestAdminRequiresAuth(t *testing.T) {
	mux := newAdminTestMux("secret-admin-token")

	req := httptest.NewRequest(http.MethodGet, "/api/admin/overview", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 without token, got %d", rec.Code)
	}

	reqBad := httptest.NewRequest(http.MethodGet, "/api/admin/overview", nil)
	reqBad.Header.Set("Authorization", "Bearer wrong-token")
	recBad := httptest.NewRecorder()
	mux.ServeHTTP(recBad, reqBad)
	if recBad.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 with wrong token, got %d", recBad.Code)
	}

	reqOK := httptest.NewRequest(http.MethodGet, "/api/admin/overview", nil)
	reqOK.Header.Set("Authorization", "Bearer secret-admin-token")
	recOK := httptest.NewRecorder()
	mux.ServeHTTP(recOK, reqOK)
	// Auth passes and hits the D1_NOT_CONFIGURED guard in unit tests.
	if recOK.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 after valid admin auth (no D1 in test), got %d", recOK.Code)
	}

	reqHeader := httptest.NewRequest(http.MethodGet, "/api/admin/site-content", nil)
	reqHeader.Header.Set("X-Admin-Token", "secret-admin-token")
	recHeader := httptest.NewRecorder()
	mux.ServeHTTP(recHeader, reqHeader)
	if recHeader.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 after valid X-Admin-Token (no D1 in test), got %d", recHeader.Code)
	}
}

func TestSiteContentValidatesID(t *testing.T) {
	mux := newAdminTestMux("secret-admin-token")
	req := httptest.NewRequest(http.MethodGet, "/api/site-content/bad$id", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid id, got %d", rec.Code)
	}
}
