package handlers

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"noappmusic/backend/internal/auth"
	"noappmusic/backend/internal/d1"
)

const (
	maxSiteContentBytes    = 512 * 1024
	adminSessionCookieName = "noappmusic_admin_session"
	adminSessionTTLMs      = int64(7 * 24 * 60 * 60 * 1000)
)

var (
	siteContentIDRe = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)
	planIDRe        = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)
)

type adminActor struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Email string `json:"email"`
	Role  string `json:"role"`
	Via   string `json:"via"`
}

func readAdminToken(r *http.Request) string {
	if authz := strings.TrimSpace(r.Header.Get("Authorization")); strings.HasPrefix(strings.ToLower(authz), "bearer ") {
		return strings.TrimSpace(authz[7:])
	}
	if t := strings.TrimSpace(r.Header.Get("X-Admin-Token")); t != "" {
		return t
	}
	if c, err := r.Cookie(adminSessionCookieName); err == nil && c.Value != "" {
		return c.Value
	}
	return ""
}

func (s *Server) setAdminCookie(w http.ResponseWriter, r *http.Request, token string, maxAgeSec int) {
	http.SetCookie(w, &http.Cookie{
		Name:     adminSessionCookieName,
		Value:    token,
		Path:     "/",
		HttpOnly: true,
		Secure:   s.cfg.CookieSecure,
		SameSite: http.SameSiteNoneMode,
		MaxAge:   maxAgeSec,
	})
}

func (s *Server) createAdminSession(ctx context.Context, adminID string) (string, int64, error) {
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return "", 0, err
	}
	token := base64.RawURLEncoding.EncodeToString(raw)
	tokenHash := s.auth.HashSessionToken(token)
	now := time.Now().UnixMilli()
	expiresAt := now + adminSessionTTLMs
	err := s.db.Exec(
		ctx,
		`INSERT INTO admin_sessions (id, admin_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`,
		auth.GenerateID("ases"), adminID, tokenHash, expiresAt, now,
	)
	return token, expiresAt, err
}

func (s *Server) getAdminBySessionToken(ctx context.Context, token string) *adminActor {
	if !s.db.Configured() || token == "" {
		return nil
	}
	if err := s.db.EnsureSchema(ctx); err != nil {
		return nil
	}
	tokenHash := s.auth.HashSessionToken(token)
	row, err := s.db.First(
		ctx,
		`SELECT a.id, a.name, a.email, a.role, a.is_active, s.expires_at
		 FROM admin_sessions s
		 JOIN admins a ON a.id = s.admin_id
		 WHERE s.token_hash = ? LIMIT 1`,
		tokenHash,
	)
	if err != nil || row == nil {
		return nil
	}
	if d1.AsInt64(row, "is_active") == 0 || d1.AsInt64(row, "expires_at") < time.Now().UnixMilli() {
		_ = s.db.Exec(ctx, `DELETE FROM admin_sessions WHERE token_hash = ?`, tokenHash)
		return nil
	}
	return &adminActor{
		ID:    d1.AsString(row, "id"),
		Name:  d1.AsString(row, "name"),
		Email: d1.AsString(row, "email"),
		Role:  d1.AsString(row, "role"),
		Via:   "admin_session",
	}
}

// requireAdmin authorizes via:
// 1. Authorization: Bearer <ADMIN_API_TOKEN> or X-Admin-Token: <ADMIN_API_TOKEN>
// 2. Active admin_sessions token (Bearer header, X-Admin-Token, or cookie)
// 3. Authenticated user session with role == "admin"
func (s *Server) requireAdmin(w http.ResponseWriter, r *http.Request) *adminActor {
	token := readAdminToken(r)
	hasAuthHeader := r.Header.Get("Authorization") != "" || r.Header.Get("X-Admin-Token") != ""

	if token != "" && s.cfg.AdminAPIToken != "" {
		if subtle.ConstantTimeCompare([]byte(token), []byte(s.cfg.AdminAPIToken)) == 1 {
			return &adminActor{
				ID:    "api_token",
				Name:  "API Token",
				Email: "api-token@admin",
				Role:  "superadmin",
				Via:   "api_token",
			}
		}
	}

	if token != "" {
		if actor := s.getAdminBySessionToken(r.Context(), token); actor != nil {
			return actor
		}
	}

	if hasAuthHeader {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"ok": false, "error": "Invalid or expired admin credentials"})
		return nil
	}

	if user := s.auth.GetSessionUser(r.Context(), r); user != nil {
		if user.Role == "admin" {
			return &adminActor{
				ID:    user.ID,
				Name:  user.Name,
				Email: user.Email,
				Role:  "admin",
				Via:   "user_session",
			}
		}
		writeJSON(w, http.StatusForbidden, map[string]any{"ok": false, "error": "Admin access required"})
		return nil
	}

	writeJSON(w, http.StatusUnauthorized, map[string]any{"ok": false, "error": "Admin authentication required"})
	return nil
}

func (s *Server) recordAdminAudit(ctx context.Context, actor *adminActor, action, target string, details any) {
	if !s.db.Configured() {
		return
	}
	detailsBytes, _ := json.Marshal(details)
	adminID := ""
	adminEmail := "system"
	if actor != nil {
		adminID = actor.ID
		adminEmail = actor.Email
	}
	_ = s.db.Exec(
		ctx,
		`INSERT INTO admin_audit_logs (id, admin_id, admin_email, action, target, details_json, created_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		auth.GenerateID("aud"), adminID, adminEmail, action, target, string(detailsBytes), time.Now().UnixMilli(),
	)
}

// Public: GET /api/admin/auth/status
func (s *Server) handleAdminAuthStatus(w http.ResponseWriter, r *http.Request) {
	adminCount := int64(0)
	if s.db.Configured() {
		if err := s.db.EnsureSchema(r.Context()); err == nil {
			if row, err := s.db.First(r.Context(), `SELECT COUNT(*) AS cnt FROM admins`); err == nil && row != nil {
				adminCount = d1.AsInt64(row, "cnt")
			}
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":           true,
		"d1":           s.db.Configured(),
		"needsSetup":   s.db.Configured() && adminCount == 0,
		"adminCount":   adminCount,
		"hasTokenAuth": s.cfg.AdminAPIToken != "",
	})
}

// POST /api/admin/auth/setup — creates the first admin account when admins table is empty.
// If ADMIN_API_TOKEN is configured, requires matching Bearer / X-Admin-Token.
func (s *Server) handleAdminAuthSetup(w http.ResponseWriter, r *http.Request) {
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	if s.cfg.AdminAPIToken != "" {
		token := readAdminToken(r)
		if token == "" || subtle.ConstantTimeCompare([]byte(token), []byte(s.cfg.AdminAPIToken)) != 1 {
			writeJSON(w, http.StatusUnauthorized, map[string]any{"ok": false, "error": "Valid ADMIN_API_TOKEN required for initial admin setup"})
			return
		}
	}
	var body struct {
		Name     string `json:"name"`
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 32*1024)).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Invalid JSON request body"})
		return
	}
	name := strings.TrimSpace(body.Name)
	email := strings.ToLower(strings.TrimSpace(body.Email))
	if name == "" {
		name = "Admin"
	}
	if !emailRe.MatchString(email) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Please enter a valid email address"})
		return
	}
	if len(body.Password) < 8 {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Password must be at least 8 characters"})
		return
	}
	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	if row, err := s.db.First(ctx, `SELECT COUNT(*) AS cnt FROM admins`); err == nil && row != nil && d1.AsInt64(row, "cnt") > 0 {
		writeJSON(w, http.StatusConflict, map[string]any{"ok": false, "error": "Admin account already exists. Please sign in."})
		return
	}
	adminID := auth.GenerateID("adm")
	hash, salt := auth.HashPassword(body.Password)
	now := time.Now().UnixMilli()
	if err := s.db.Exec(
		ctx,
		`INSERT INTO admins (id, name, email, password_hash, password_salt, role, is_active, last_login_at, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, 'superadmin', 1, ?, ?, ?)`,
		adminID, name, email, hash, salt, now, now, now,
	); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	token, _, err := s.createAdminSession(ctx, adminID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	actor := &adminActor{ID: adminID, Name: name, Email: email, Role: "superadmin", Via: "admin_session"}
	s.recordAdminAudit(ctx, actor, "admin.setup", adminID, map[string]any{"email": email})
	s.setAdminCookie(w, r, token, int(adminSessionTTLMs/1000))
	writeJSON(w, http.StatusCreated, map[string]any{"ok": true, "token": token, "admin": actor})
}

// POST /api/admin/auth/login
func (s *Server) handleAdminAuthLogin(w http.ResponseWriter, r *http.Request) {
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 32*1024)).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Invalid JSON request body"})
		return
	}
	email := strings.ToLower(strings.TrimSpace(body.Email))
	if email == "" || body.Password == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Email and password are required"})
		return
	}
	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	row, err := s.db.First(
		ctx,
		`SELECT id, name, email, role, is_active, password_hash, password_salt FROM admins WHERE email = ? LIMIT 1`,
		email,
	)
	if err != nil || row == nil || d1.AsInt64(row, "is_active") == 0 ||
		!auth.VerifyPassword(body.Password, d1.AsString(row, "password_salt"), d1.AsString(row, "password_hash")) {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"ok": false, "error": "Invalid admin email or password"})
		return
	}
	adminID := d1.AsString(row, "id")
	token, _, err := s.createAdminSession(ctx, adminID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	now := time.Now().UnixMilli()
	_ = s.db.Exec(ctx, `UPDATE admins SET last_login_at = ?, updated_at = ? WHERE id = ?`, now, now, adminID)
	actor := &adminActor{
		ID:    adminID,
		Name:  d1.AsString(row, "name"),
		Email: d1.AsString(row, "email"),
		Role:  d1.AsString(row, "role"),
		Via:   "admin_session",
	}
	s.recordAdminAudit(ctx, actor, "admin.login", adminID, map[string]any{"email": actor.Email})
	s.setAdminCookie(w, r, token, int(adminSessionTTLMs/1000))
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "token": token, "admin": actor})
}

// POST /api/admin/auth/logout
func (s *Server) handleAdminAuthLogout(w http.ResponseWriter, r *http.Request) {
	token := readAdminToken(r)
	if s.db.Configured() && token != "" {
		_ = s.db.EnsureSchema(r.Context())
		_ = s.db.Exec(r.Context(), `DELETE FROM admin_sessions WHERE token_hash = ?`, s.auth.HashSessionToken(token))
	}
	s.setAdminCookie(w, r, "", -1)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

// GET /api/admin/auth/me
func (s *Server) handleAdminAuthMe(w http.ResponseWriter, r *http.Request) {
	actor := s.requireAdmin(w, r)
	if actor == nil {
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "admin": actor})
}

// Public: GET /api/site-content/{id}
func (s *Server) handleGetSiteContent(w http.ResponseWriter, r *http.Request) {
	id := strings.TrimSpace(r.PathValue("id"))
	if !siteContentIDRe.MatchString(id) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Invalid site content id"})
		return
	}
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	row, err := s.db.First(ctx, `SELECT id, content_json, updated_at FROM site_content WHERE id = ? LIMIT 1`, id)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	if row == nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"ok": false, "error": "Site content not found"})
		return
	}
	var content any
	if err := json.Unmarshal([]byte(d1.AsString(row, "content_json")), &content); err != nil {
		content = d1.AsString(row, "content_json")
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":        true,
		"id":        d1.AsString(row, "id"),
		"content":   content,
		"updatedAt": d1.AsInt64(row, "updated_at"),
	})
}

// Admin: GET /api/admin/overview
func (s *Server) handleAdminOverview(w http.ResponseWriter, r *http.Request) {
	if s.requireAdmin(w, r) == nil {
		return
	}
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	count := func(query string) int64 {
		row, err := s.db.First(ctx, query)
		if err != nil || row == nil {
			return 0
		}
		return d1.AsInt64(row, "cnt")
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok": true,
		"counts": map[string]int64{
			"users":               count(`SELECT COUNT(*) AS cnt FROM users`),
			"admins":              count(`SELECT COUNT(*) AS cnt FROM admins`),
			"playlists":           count(`SELECT COUNT(*) AS cnt FROM playlists`),
			"cloudTracks":         count(`SELECT COUNT(*) AS cnt FROM cloud_tracks`),
			"activeSubscriptions": count(`SELECT COUNT(*) AS cnt FROM user_subscriptions WHERE status = 'active'`),
			"pricingPlans":        count(`SELECT COUNT(*) AS cnt FROM pricing_plans`),
			"siteContentEntries":  count(`SELECT COUNT(*) AS cnt FROM site_content`),
			"auditLogs":           count(`SELECT COUNT(*) AS cnt FROM admin_audit_logs`),
		},
	})
}

// Admin: GET /api/admin/audit-logs
func (s *Server) handleAdminListAuditLogs(w http.ResponseWriter, r *http.Request) {
	if s.requireAdmin(w, r) == nil {
		return
	}
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	limit := 50
	if l, err := strconv.Atoi(r.URL.Query().Get("limit")); err == nil && l > 0 && l <= 200 {
		limit = l
	}
	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	rows, err := s.db.Query(
		ctx,
		`SELECT id, admin_id, admin_email, action, target, details_json, created_at
		 FROM admin_audit_logs ORDER BY created_at DESC LIMIT ?`,
		limit,
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	logs := make([]map[string]any, 0, len(rows))
	for _, row := range rows {
		var details any
		_ = json.Unmarshal([]byte(d1.AsString(row, "details_json")), &details)
		logs = append(logs, map[string]any{
			"id":         d1.AsString(row, "id"),
			"adminId":    d1.AsString(row, "admin_id"),
			"adminEmail": d1.AsString(row, "admin_email"),
			"action":     d1.AsString(row, "action"),
			"target":     d1.AsString(row, "target"),
			"details":    details,
			"createdAt":  d1.AsInt64(row, "created_at"),
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "logs": logs})
}

// Admin: GET /api/admin/site-content
func (s *Server) handleAdminListSiteContent(w http.ResponseWriter, r *http.Request) {
	if s.requireAdmin(w, r) == nil {
		return
	}
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	rows, err := s.db.Query(ctx, `SELECT id, content_json, updated_at FROM site_content ORDER BY id ASC`)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	items := make([]map[string]any, 0, len(rows))
	for _, row := range rows {
		var content any
		if err := json.Unmarshal([]byte(d1.AsString(row, "content_json")), &content); err != nil {
			content = d1.AsString(row, "content_json")
		}
		items = append(items, map[string]any{
			"id":        d1.AsString(row, "id"),
			"content":   content,
			"updatedAt": d1.AsInt64(row, "updated_at"),
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "items": items})
}

// Admin: PUT /api/admin/site-content/{id}
func (s *Server) handleAdminUpsertSiteContent(w http.ResponseWriter, r *http.Request) {
	actor := s.requireAdmin(w, r)
	if actor == nil {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if !siteContentIDRe.MatchString(id) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Invalid site content id"})
		return
	}
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	var raw json.RawMessage
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxSiteContentBytes)).Decode(&raw); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Invalid JSON body (max 512 KB)"})
		return
	}
	trimmed := strings.TrimSpace(string(raw))
	if trimmed == "" || (!strings.HasPrefix(trimmed, "{") && !strings.HasPrefix(trimmed, "[")) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Content must be a JSON object or array"})
		return
	}
	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	now := time.Now().UnixMilli()
	if err := s.db.Exec(
		ctx,
		`INSERT INTO site_content (id, content_json, updated_at) VALUES (?, ?, ?)
		 ON CONFLICT(id) DO UPDATE SET content_json = excluded.content_json, updated_at = excluded.updated_at`,
		id, trimmed, now,
	); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	s.recordAdminAudit(ctx, actor, "site_content.upsert", id, map[string]any{"bytes": len(trimmed)})
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":        true,
		"id":        id,
		"content":   raw,
		"updatedAt": now,
	})
}

// Admin: DELETE /api/admin/site-content/{id}
func (s *Server) handleAdminDeleteSiteContent(w http.ResponseWriter, r *http.Request) {
	actor := s.requireAdmin(w, r)
	if actor == nil {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if !siteContentIDRe.MatchString(id) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Invalid site content id"})
		return
	}
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	if err := s.db.Exec(ctx, `DELETE FROM site_content WHERE id = ?`, id); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	s.recordAdminAudit(ctx, actor, "site_content.delete", id, map[string]any{})
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "id": id})
}

// Admin: GET /api/admin/pricing
func (s *Server) handleAdminListPricing(w http.ResponseWriter, r *http.Request) {
	if s.requireAdmin(w, r) == nil {
		return
	}
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	rows, err := s.db.Query(ctx, `SELECT * FROM pricing_plans ORDER BY sort_order ASC, id ASC`)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	plans := make([]map[string]any, 0, len(rows))
	for _, row := range rows {
		var feats []string
		_ = json.Unmarshal([]byte(d1.AsString(row, "features_json")), &feats)
		if feats == nil {
			feats = []string{}
		}
		plans = append(plans, map[string]any{
			"id":                d1.AsString(row, "id"),
			"name":              d1.AsString(row, "name"),
			"slug":              d1.AsString(row, "slug"),
			"priceMonthlyCents": d1.AsInt64(row, "price_monthly_cents"),
			"currency":          d1.AsString(row, "currency"),
			"storageLimitBytes": d1.AsInt64(row, "storage_limit_bytes"),
			"playlistLimit":     d1.AsInt64(row, "playlist_limit"),
			"description":       d1.AsString(row, "description"),
			"features":          feats,
			"isPopular":         d1.AsInt64(row, "is_popular") != 0,
			"sortOrder":         d1.AsInt64(row, "sort_order"),
			"active":            d1.AsInt64(row, "active") != 0,
			"createdAt":         d1.AsInt64(row, "created_at"),
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "plans": plans})
}

// Admin: PUT /api/admin/pricing/{id}
func (s *Server) handleAdminUpsertPricing(w http.ResponseWriter, r *http.Request) {
	actor := s.requireAdmin(w, r)
	if actor == nil {
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if !planIDRe.MatchString(id) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Invalid pricing plan id"})
		return
	}
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	var body struct {
		Name              string   `json:"name"`
		Slug              string   `json:"slug"`
		PriceMonthlyCents *int64   `json:"priceMonthlyCents"`
		Currency          string   `json:"currency"`
		StorageLimitBytes *int64   `json:"storageLimitBytes"`
		PlaylistLimit     *int64   `json:"playlistLimit"`
		Description       string   `json:"description"`
		Features          []string `json:"features"`
		IsPopular         *bool    `json:"isPopular"`
		SortOrder         *int64   `json:"sortOrder"`
		Active            *bool    `json:"active"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64*1024)).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Invalid JSON request body"})
		return
	}

	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	existing, err := s.db.First(ctx, `SELECT * FROM pricing_plans WHERE id = ? LIMIT 1`, id)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}

	if existing == nil {
		name := strings.TrimSpace(body.Name)
		slug := strings.ToLower(strings.TrimSpace(body.Slug))
		if slug == "" {
			slug = strings.ToLower(id)
		}
		if name == "" {
			writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "name is required when creating a pricing plan"})
			return
		}
		price := int64(0)
		if body.PriceMonthlyCents != nil && *body.PriceMonthlyCents >= 0 {
			price = *body.PriceMonthlyCents
		}
		currency := strings.ToUpper(strings.TrimSpace(body.Currency))
		if currency == "" {
			currency = "USD"
		}
		storageLimit := int64(104857600)
		if body.StorageLimitBytes != nil && *body.StorageLimitBytes >= 0 {
			storageLimit = *body.StorageLimitBytes
		}
		playlistLimit := int64(5)
		if body.PlaylistLimit != nil && *body.PlaylistLimit >= -1 {
			playlistLimit = *body.PlaylistLimit
		}
		feats := body.Features
		if feats == nil {
			feats = []string{}
		}
		featsJSON, _ := json.Marshal(feats)
		isPopular := int64(0)
		if body.IsPopular != nil && *body.IsPopular {
			isPopular = 1
		}
		sortOrder := int64(10)
		if body.SortOrder != nil {
			sortOrder = *body.SortOrder
		}
		active := int64(1)
		if body.Active != nil && !*body.Active {
			active = 0
		}
		now := time.Now().UnixMilli()
		if err := s.db.Exec(
			ctx,
			`INSERT INTO pricing_plans (
				id, name, slug, price_monthly_cents, currency, storage_limit_bytes, playlist_limit,
				description, features_json, is_popular, sort_order, active, created_at
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			id, name, slug, price, currency, storageLimit, playlistLimit,
			strings.TrimSpace(body.Description), string(featsJSON), isPopular, sortOrder, active, now,
		); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
			return
		}
		s.recordAdminAudit(ctx, actor, "pricing.create", id, map[string]any{"name": name, "priceMonthlyCents": price})
		writeJSON(w, http.StatusCreated, map[string]any{"ok": true, "id": id, "created": true})
		return
	}

	name := d1.AsString(existing, "name")
	if v := strings.TrimSpace(body.Name); v != "" {
		name = v
	}
	slug := d1.AsString(existing, "slug")
	if v := strings.ToLower(strings.TrimSpace(body.Slug)); v != "" {
		slug = v
	}
	price := d1.AsInt64(existing, "price_monthly_cents")
	if body.PriceMonthlyCents != nil && *body.PriceMonthlyCents >= 0 {
		price = *body.PriceMonthlyCents
	}
	currency := d1.AsString(existing, "currency")
	if v := strings.ToUpper(strings.TrimSpace(body.Currency)); v != "" {
		currency = v
	}
	storageLimit := d1.AsInt64(existing, "storage_limit_bytes")
	if body.StorageLimitBytes != nil && *body.StorageLimitBytes >= 0 {
		storageLimit = *body.StorageLimitBytes
	}
	playlistLimit := d1.AsInt64(existing, "playlist_limit")
	if body.PlaylistLimit != nil && *body.PlaylistLimit >= -1 {
		playlistLimit = *body.PlaylistLimit
	}
	description := d1.AsString(existing, "description")
	if strings.TrimSpace(body.Description) != "" {
		description = strings.TrimSpace(body.Description)
	}
	featsJSON := d1.AsString(existing, "features_json")
	if body.Features != nil {
		b, _ := json.Marshal(body.Features)
		featsJSON = string(b)
	}
	isPopular := d1.AsInt64(existing, "is_popular")
	if body.IsPopular != nil {
		if *body.IsPopular {
			isPopular = 1
		} else {
			isPopular = 0
		}
	}
	sortOrder := d1.AsInt64(existing, "sort_order")
	if body.SortOrder != nil {
		sortOrder = *body.SortOrder
	}
	active := d1.AsInt64(existing, "active")
	if body.Active != nil {
		if *body.Active {
			active = 1
		} else {
			active = 0
		}
	}

	if err := s.db.Exec(
		ctx,
		`UPDATE pricing_plans
		 SET name = ?, slug = ?, price_monthly_cents = ?, currency = ?, storage_limit_bytes = ?,
		     playlist_limit = ?, description = ?, features_json = ?, is_popular = ?, sort_order = ?, active = ?
		 WHERE id = ?`,
		name, slug, price, currency, storageLimit, playlistLimit,
		description, featsJSON, isPopular, sortOrder, active, id,
	); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	s.recordAdminAudit(ctx, actor, "pricing.update", id, map[string]any{"name": name, "priceMonthlyCents": price, "active": active != 0})
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "id": id, "updated": true})
}

// Admin: GET /api/admin/users
func (s *Server) handleAdminListUsers(w http.ResponseWriter, r *http.Request) {
	if s.requireAdmin(w, r) == nil {
		return
	}
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	limit := 50
	if l, err := strconv.Atoi(r.URL.Query().Get("limit")); err == nil && l > 0 && l <= 200 {
		limit = l
	}
	offset := 0
	if o, err := strconv.Atoi(r.URL.Query().Get("offset")); err == nil && o >= 0 {
		offset = o
	}
	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	rows, err := s.db.Query(
		ctx,
		`SELECT id, name, email, role, created_at, updated_at FROM users ORDER BY created_at DESC LIMIT ? OFFSET ?`,
		limit, offset,
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	users := make([]map[string]any, 0, len(rows))
	for _, row := range rows {
		users = append(users, map[string]any{
			"id":        d1.AsString(row, "id"),
			"name":      d1.AsString(row, "name"),
			"email":     d1.AsString(row, "email"),
			"role":      d1.AsString(row, "role"),
			"createdAt": d1.AsInt64(row, "created_at"),
			"updatedAt": d1.AsInt64(row, "updated_at"),
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "users": users, "limit": limit, "offset": offset})
}

// Admin: PATCH /api/admin/users/{id}/role
func (s *Server) handleAdminUpdateUserRole(w http.ResponseWriter, r *http.Request) {
	actor := s.requireAdmin(w, r)
	if actor == nil {
		return
	}
	userID := strings.TrimSpace(r.PathValue("id"))
	if userID == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "User id is required"})
		return
	}
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	var body struct {
		Role string `json:"role"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16*1024)).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Invalid JSON request body"})
		return
	}
	role := strings.ToLower(strings.TrimSpace(body.Role))
	if role != "user" && role != "admin" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Role must be 'user' or 'admin'"})
		return
	}
	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	existing, err := s.db.First(ctx, `SELECT id FROM users WHERE id = ? LIMIT 1`, userID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	if existing == nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"ok": false, "error": "User not found"})
		return
	}
	now := time.Now().UnixMilli()
	if err := s.db.Exec(ctx, `UPDATE users SET role = ?, updated_at = ? WHERE id = ?`, role, now, userID); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	s.recordAdminAudit(ctx, actor, "user.role_update", userID, map[string]any{"role": role})
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "id": userID, "role": role, "updatedAt": now})
}
