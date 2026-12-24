package main

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"noappmusic/backend/internal/config"
)

func TestCORSPreflightAndOrigins(t *testing.T) {
	cfg := &config.Config{
		Env:           "production",
		AllowedOrigin: "https://custom.noappmusic.online, https://other.example.com/",
	}
	h := withCORS(cfg, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))

	// Allowed default admin origins preflight
	for _, origin := range []string{"https://admin.noappmusic.online", "https://noappmusic-admin.vercel.app"} {
		req := httptest.NewRequest(http.MethodOptions, "/api/admin/site-content/default", nil)
		req.Header.Set("Origin", origin)
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != http.StatusNoContent {
			t.Fatalf("expected 204 for %s preflight, got %d", origin, rec.Code)
		}
		if got := rec.Header().Get("Access-Control-Allow-Origin"); got != origin {
			t.Fatalf("unexpected ACAO header for %s: %q", origin, got)
		}
	}

	// Configured extra origin (trailing slash stripped)
	req2 := httptest.NewRequest(http.MethodOptions, "/api/admin/overview", nil)
	req2.Header.Set("Origin", "https://other.example.com")
	rec2 := httptest.NewRecorder()
	h.ServeHTTP(rec2, req2)
	if rec2.Code != http.StatusNoContent {
		t.Fatalf("expected 204 for configured origin, got %d", rec2.Code)
	}

	// Untrusted origin denied
	reqBad := httptest.NewRequest(http.MethodOptions, "/api/admin/overview", nil)
	reqBad.Header.Set("Origin", "https://evil.example.com")
	recBad := httptest.NewRecorder()
	h.ServeHTTP(recBad, reqBad)
	if recBad.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for untrusted preflight, got %d", recBad.Code)
	}
	if got := recBad.Header().Get("Access-Control-Allow-Origin"); got != "" {
		t.Fatalf("expected empty ACAO for untrusted origin, got %q", got)
	}

	// Localhost not allowed in production
	reqLocal := httptest.NewRequest(http.MethodOptions, "/api/admin/overview", nil)
	reqLocal.Header.Set("Origin", "http://localhost:5174")
	recLocal := httptest.NewRecorder()
	h.ServeHTTP(recLocal, reqLocal)
	if recLocal.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for localhost in production, got %d", recLocal.Code)
	}
}
