package handlers

import (
	"crypto/subtle"
	"encoding/json"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"noappmusic/backend/internal/d1"
)

const maxSiteContentBytes = 512 * 1024

var (
	siteContentIDRe = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)
	planIDRe        = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)
)

// requireAdmin authorizes via either:
// 1. Authorization: Bearer <ADMIN_API_TOKEN> or X-Admin-Token: <ADMIN_API_TOKEN>
// 2. An authenticated session user with role == "admin"
func (s *Server) requireAdmin(w http.ResponseWriter, r *http.Request) bool {
	if s.cfg.AdminAPIToken != "" {
		token := ""
		if authz := strings.TrimSpace(r.Header.Get("Authorization")); strings.HasPrefix(strings.ToLower(authz), "bearer ") {
			token = strings.TrimSpace(authz[7:])
		}
		if token == "" {
			token = strings.TrimSpace(r.Header.Get("X-Admin-Token"))
		}
		if token != "" {
			if subtle.ConstantTimeCompare([]byte(token), []byte(s.cfg.AdminAPIToken)) == 1 {
				return true
			}
			writeJSON(w, http.StatusUnauthorized, map[string]any{"ok": false, "error": "Invalid admin token"})
			return false
		}
	}

	if user := s.auth.GetSessionUser(r.Context(), r); user != nil {
		if user.Role == "admin" {
			return true
		}
		writeJSON(w, http.StatusForbidden, map[string]any{"ok": false, "error": "Admin access required"})
		return false
	}

	writeJSON(w, http.StatusUnauthorized, map[string]any{"ok": false, "error": "Admin authentication required"})
	return false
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
	if !s.requireAdmin(w, r) {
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
			"playlists":           count(`SELECT COUNT(*) AS cnt FROM playlists`),
			"cloudTracks":         count(`SELECT COUNT(*) AS cnt FROM cloud_tracks`),
			"activeSubscriptions": count(`SELECT COUNT(*) AS cnt FROM user_subscriptions WHERE status = 'active'`),
			"pricingPlans":        count(`SELECT COUNT(*) AS cnt FROM pricing_plans`),
			"siteContentEntries":  count(`SELECT COUNT(*) AS cnt FROM site_content`),
		},
	})
}

// Admin: GET /api/admin/site-content
func (s *Server) handleAdminListSiteContent(w http.ResponseWriter, r *http.Request) {
	if !s.requireAdmin(w, r) {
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
	if !s.requireAdmin(w, r) {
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
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":        true,
		"id":        id,
		"content":   raw,
		"updatedAt": now,
	})
}

// Admin: DELETE /api/admin/site-content/{id}
func (s *Server) handleAdminDeleteSiteContent(w http.ResponseWriter, r *http.Request) {
	if !s.requireAdmin(w, r) {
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
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "id": id})
}

// Admin: GET /api/admin/pricing
func (s *Server) handleAdminListPricing(w http.ResponseWriter, r *http.Request) {
	if !s.requireAdmin(w, r) {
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
	if !s.requireAdmin(w, r) {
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
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "id": id, "updated": true})
}

// Admin: GET /api/admin/users
func (s *Server) handleAdminListUsers(w http.ResponseWriter, r *http.Request) {
	if !s.requireAdmin(w, r) {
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
	if !s.requireAdmin(w, r) {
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
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "id": userID, "role": role, "updatedAt": now})
}
