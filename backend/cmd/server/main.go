package main

import (
	"context"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"sync"
	"syscall"
	"time"

	"noappmusic/backend/internal/auth"
	"noappmusic/backend/internal/config"
	"noappmusic/backend/internal/d1"
	"noappmusic/backend/internal/handlers"
	"noappmusic/backend/internal/localmusic"
	"noappmusic/backend/internal/online"
	"noappmusic/backend/internal/r2"
)

func main() {
	cfg := config.Load()
	db := d1.New(cfg)
	r2c := r2.New(cfg)
	authSvc := auth.New(cfg, db)
	localSvc := localmusic.New(cfg)
	onlineSvc := online.New()

	mux := http.NewServeMux()
	srvHandlers := handlers.New(cfg, db, r2c, authSvc, localSvc, onlineSvc)
	srvHandlers.Register(mux)

	limiter := newIPRateLimiter(30, time.Minute)
	addr := cfg.Host + ":" + cfg.Port
	httpSrv := &http.Server{
		Addr:              addr,
		Handler:           withSecurityHeaders(withCORS(cfg, limiter.wrap(mux))),
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)

	go func() {
		log.Printf("NoAppMusic Go backend listening on http://%s (d1=%v r2=%v localDisk=%v demoBilling=%v cookieSecure=%v)",
			addr, cfg.IsD1Configured(), cfg.IsR2Configured(), cfg.EnableLocalDisk, cfg.EnableDemoBilling, cfg.CookieSecure)
		if err := httpSrv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("server failed: %v", err)
		}
	}()

	<-stop
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := httpSrv.Shutdown(ctx); err != nil {
		log.Printf("graceful shutdown error: %v", err)
	}
}

func withSecurityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		next.ServeHTTP(w, r)
	})
}

func buildAllowedOrigins(cfg *config.Config) map[string]struct{} {
	origins := map[string]struct{}{
		"https://admin.noappmusic.online":      {},
		"https://noappmusic-admin.vercel.app":  {},
	}
	if cfg.Env != "production" {
		origins["http://localhost:5174"] = struct{}{}
		origins["http://127.0.0.1:5174"] = struct{}{}
	}
	for _, raw := range strings.Split(cfg.AllowedOrigin, ",") {
		o := strings.TrimRight(strings.TrimSpace(raw), "/")
		if o != "" && o != "*" {
			origins[o] = struct{}{}
		}
	}
	return origins
}

func withCORS(cfg *config.Config, next http.Handler) http.Handler {
	allowed := buildAllowedOrigins(cfg)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := strings.TrimRight(strings.TrimSpace(r.Header.Get("Origin")), "/")
		if origin != "" {
			if _, ok := allowed[origin]; ok {
				w.Header().Set("Access-Control-Allow-Origin", origin)
				w.Header().Add("Vary", "Origin")
				w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
				w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Admin-Token")
				w.Header().Set("Access-Control-Max-Age", "86400")
				if r.Method == http.MethodOptions {
					w.WriteHeader(http.StatusNoContent)
					return
				}
			} else if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusForbidden)
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}

type bucket struct {
	count   int
	resetAt time.Time
}

type ipRateLimiter struct {
	mu      sync.Mutex
	limit   int
	window  time.Duration
	buckets map[string]*bucket
}

func newIPRateLimiter(limit int, window time.Duration) *ipRateLimiter {
	return &ipRateLimiter{
		limit:   limit,
		window:  window,
		buckets: make(map[string]*bucket),
	}
}

func (l *ipRateLimiter) allow(ip string) bool {
	now := time.Now()
	l.mu.Lock()
	defer l.mu.Unlock()
	if len(l.buckets) > 4096 {
		for k, b := range l.buckets {
			if now.After(b.resetAt) {
				delete(l.buckets, k)
			}
		}
	}
	b, ok := l.buckets[ip]
	if !ok || now.After(b.resetAt) {
		l.buckets[ip] = &bucket{count: 1, resetAt: now.Add(l.window)}
		return true
	}
	if b.count >= l.limit {
		return false
	}
	b.count++
	return true
}

func (l *ipRateLimiter) wrap(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p := r.URL.Path
		if r.Method == http.MethodPost && (strings.HasPrefix(p, "/api/auth/") || strings.HasPrefix(p, "/api/admin/auth/") || p == "/api/cloud/upload") {
			ip := r.RemoteAddr
			if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
				ip = host
			}
			if !l.allow(ip) {
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(http.StatusTooManyRequests)
				_, _ = w.Write([]byte(`{"ok":false,"code":"RATE_LIMITED","error":"Too many requests. Please try again shortly."}`))
				return
			}
		}
		next.ServeHTTP(w, r)
	})
}
