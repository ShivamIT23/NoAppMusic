package handlers

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io"
	"net/http"
	"regexp"
	"strings"
	"time"

	"noappmusic/backend/internal/auth"
	"noappmusic/backend/internal/config"
	"noappmusic/backend/internal/d1"
	"noappmusic/backend/internal/localmusic"
	"noappmusic/backend/internal/online"
	"noappmusic/backend/internal/r2"
)

const maxUploadBytes = 100 * 1024 * 1024

var (
	sha256Re    = regexp.MustCompile(`^[0-9a-fA-F]{64}$`)
	emailRe     = regexp.MustCompile(`^[^\s@]+@[^\s@]+\.[^\s@]+$`)
	audiusIDRe  = regexp.MustCompile(`^[a-zA-Z0-9_-]+$`)
)

type Server struct {
	cfg    *config.Config
	db     *d1.Client
	r2     *r2.Client
	auth   *auth.Service
	local  *localmusic.Service
	online *online.Service
}

func New(cfg *config.Config, db *d1.Client, r2c *r2.Client, authSvc *auth.Service, localSvc *localmusic.Service, onlineSvc *online.Service) *Server {
	return &Server{
		cfg:    cfg,
		db:     db,
		r2:     r2c,
		auth:   authSvc,
		local:  localSvc,
		online: onlineSvc,
	}
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func d1NotConfigured(w http.ResponseWriter) {
	writeJSON(w, http.StatusServiceUnavailable, map[string]any{
		"ok":    false,
		"code":  "D1_NOT_CONFIGURED",
		"error": "Cloudflare D1 credentials are missing. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN to your .env.",
	})
}

func r2NotConfigured(w http.ResponseWriter) {
	writeJSON(w, http.StatusServiceUnavailable, map[string]any{
		"ok":    false,
		"code":  "R2_NOT_CONFIGURED",
		"error": "Cloudflare R2 credentials are missing. Add R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME to your .env.",
	})
}

func localDiskDisabled(w http.ResponseWriter) {
	writeJSON(w, http.StatusForbidden, map[string]any{
		"ok":    false,
		"code":  "LOCAL_DISK_DISABLED",
		"error": "Local disk streaming is disabled. Set ENABLE_LOCAL_DISK=true to opt in.",
	})
}

func (s *Server) Register(mux *http.ServeMux) {
	// Health & status
	mux.HandleFunc("GET /health", s.handleHealth)
	mux.HandleFunc("GET /api/status", s.handleStatus)
	mux.HandleFunc("GET /api/pricing", s.handlePricing)
	mux.HandleFunc("GET /api/site-content/{id}", s.handleGetSiteContent)

	// Admin auth (dedicated admins table)
	mux.HandleFunc("GET /api/admin/auth/status", s.handleAdminAuthStatus)
	mux.HandleFunc("POST /api/admin/auth/setup", s.handleAdminAuthSetup)
	mux.HandleFunc("POST /api/admin/auth/login", s.handleAdminAuthLogin)
	mux.HandleFunc("POST /api/admin/auth/logout", s.handleAdminAuthLogout)
	mux.HandleFunc("GET /api/admin/auth/me", s.handleAdminAuthMe)

	// Admin (requires ADMIN_API_TOKEN, admin_sessions token, or session user with role='admin')
	mux.HandleFunc("GET /api/admin/overview", s.handleAdminOverview)
	mux.HandleFunc("GET /api/admin/audit-logs", s.handleAdminListAuditLogs)
	mux.HandleFunc("GET /api/admin/site-content", s.handleAdminListSiteContent)
	mux.HandleFunc("PUT /api/admin/site-content/{id}", s.handleAdminUpsertSiteContent)
	mux.HandleFunc("DELETE /api/admin/site-content/{id}", s.handleAdminDeleteSiteContent)
	mux.HandleFunc("GET /api/admin/pricing", s.handleAdminListPricing)
	mux.HandleFunc("PUT /api/admin/pricing/{id}", s.handleAdminUpsertPricing)
	mux.HandleFunc("GET /api/admin/users", s.handleAdminListUsers)
	mux.HandleFunc("PATCH /api/admin/users/{id}/role", s.handleAdminUpdateUserRole)

	// Auth
	mux.HandleFunc("POST /api/auth/signup", s.handleSignup)
	mux.HandleFunc("POST /api/auth/login", s.handleLogin)
	mux.HandleFunc("POST /api/auth/logout", s.handleLogout)
	mux.HandleFunc("GET /api/auth/me", s.handleMe)

	// Subscriptions
	mux.HandleFunc("POST /api/subscriptions/checkout", s.handleCheckout)

	// Playlists
	mux.HandleFunc("GET /api/playlists", s.handleListPlaylists)
	mux.HandleFunc("POST /api/playlists", s.handleSavePlaylists)
	mux.HandleFunc("DELETE /api/playlists/{id}", s.handleDeletePlaylist)

	// Cloud tracks (D1 + R2)
	mux.HandleFunc("POST /api/cloud/check", s.handleCloudCheck)
	mux.HandleFunc("POST /api/cloud/upload", s.handleCloudUpload)
	mux.HandleFunc("GET /api/cloud/tracks", s.handleCloudListTracks)
	mux.HandleFunc("DELETE /api/cloud/tracks/{sha256}", s.handleCloudDeleteTrack)
	mux.HandleFunc("GET /api/cloud/stream/{sha256}", s.handleCloudStream)

	// Local folders & streaming (opt-in ENABLE_LOCAL_DISK=true)
	mux.HandleFunc("GET /api/folders", s.handleListFolders)
	mux.HandleFunc("POST /api/folders/add", s.handleAddFolder)
	mux.HandleFunc("POST /api/folders/remove", s.handleRemoveFolder)
	mux.HandleFunc("POST /api/folders/rescan", s.handleRescanFolder)
	mux.HandleFunc("GET /api/browse", s.handleBrowse)
	mux.HandleFunc("POST /api/pick-folder", s.handlePickFolder)
	mux.HandleFunc("GET /api/stream/{trackId}", s.handleStreamLocal)

	// Online music & lyrics
	mux.HandleFunc("GET /api/online/trending", s.handleOnlineTrending)
	mux.HandleFunc("GET /api/online/search", s.handleOnlineSearch)
	mux.HandleFunc("GET /api/online/stream/audius/{trackId}", s.handleOnlineStreamAudius)
	mux.HandleFunc("GET /api/lyrics", s.handleLyrics)
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":       true,
		"service":  "noappmusic-go-backend",
		"d1":       s.db.Configured(),
		"r2":       s.r2.Configured(),
		"localDisk": s.local.Enabled(),
		"ts":       time.Now().UnixMilli(),
	})
}

func (s *Server) handleStatus(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, s.local.Status())
}

func (s *Server) handlePricing(w http.ResponseWriter, r *http.Request) {
	if s.db.Configured() {
		if err := s.db.EnsureSchema(r.Context()); err == nil {
			rows, err := s.db.Query(r.Context(), `SELECT * FROM pricing_plans WHERE active = 1 ORDER BY sort_order ASC`)
			if err == nil && len(rows) > 0 {
				plans := make([]auth.PlanSummary, 0, len(rows))
				for _, row := range rows {
					var feats []string
					_ = json.Unmarshal([]byte(d1.AsString(row, "features_json")), &feats)
					if feats == nil {
						feats = []string{}
					}
					plans = append(plans, auth.PlanSummary{
						ID:                d1.AsString(row, "id"),
						Name:              d1.AsString(row, "name"),
						Slug:              d1.AsString(row, "slug"),
						PriceMonthlyCents: d1.AsInt64(row, "price_monthly_cents"),
						Currency:          d1.AsString(row, "currency"),
						StorageLimitBytes: d1.AsInt64(row, "storage_limit_bytes"),
						PlaylistLimit:     d1.AsInt64(row, "playlist_limit"),
						Description:       d1.AsString(row, "description"),
						Features:          feats,
						IsPopular:         d1.AsInt64(row, "is_popular") != 0,
					})
				}
				writeJSON(w, http.StatusOK, map[string]any{"ok": true, "plans": plans})
				return
			}
		}
	}
	plans := make([]auth.PlanSummary, 0, len(d1.DefaultPricingPlans))
	for _, p := range d1.DefaultPricingPlans {
		plans = append(plans, auth.PlanSummary{
			ID:                p.ID,
			Name:              p.Name,
			Slug:              p.Slug,
			PriceMonthlyCents: p.PriceMonthlyCents,
			Currency:          p.Currency,
			StorageLimitBytes: p.StorageLimitBytes,
			PlaylistLimit:     p.PlaylistLimit,
			Description:       p.Description,
			Features:          p.Features,
			IsPopular:         p.IsPopular != 0,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "plans": plans})
}

func (s *Server) handleSignup(w http.ResponseWriter, r *http.Request) {
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	var body struct {
		Name     string `json:"name"`
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64*1024)).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Invalid JSON request body"})
		return
	}
	name := strings.TrimSpace(body.Name)
	if len(name) > 60 {
		name = name[:60]
	}
	email := strings.ToLower(strings.TrimSpace(body.Email))
	if name == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Please enter your name"})
		return
	}
	if !emailRe.MatchString(email) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Please enter a valid email address"})
		return
	}
	if len(body.Password) < 6 {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Password must be at least 6 characters"})
		return
	}

	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	existing, err := s.db.First(ctx, `SELECT id FROM users WHERE email = ? LIMIT 1`, email)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	if existing != nil {
		writeJSON(w, http.StatusConflict, map[string]any{"ok": false, "error": "An account with this email already exists"})
		return
	}

	userID := auth.GenerateID("usr")
	now := time.Now().UnixMilli()
	hash, salt := auth.HashPassword(body.Password)
	if err := s.db.Exec(
		ctx,
		`INSERT INTO users (id, name, email, password_hash, password_salt, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'user', ?, ?)`,
		userID, name, email, hash, salt, now, now,
	); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	periodEnd := now + auth.SessionTTLMs
	if err := s.db.Exec(
		ctx,
		`INSERT INTO user_subscriptions (id, user_id, plan_id, status, current_period_start, current_period_end, created_at, updated_at) VALUES (?, ?, 'free', 'active', ?, ?, ?, ?)`,
		auth.GenerateID("sub"), userID, now, periodEnd, now, now,
	); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": "Failed to initialize account subscription"})
		return
	}
	token, _, err := s.auth.CreateSession(ctx, userID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	entitlements, _ := s.auth.GetUserEntitlements(ctx, userID)
	s.auth.SetSessionCookie(w, r, token, int(auth.SessionTTLMs/1000))
	writeJSON(w, http.StatusCreated, map[string]any{
		"ok":           true,
		"user":         auth.User{ID: userID, Name: name, Email: email, Role: "user", CreatedAt: now},
		"entitlements": entitlements,
	})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64*1024)).Decode(&body); err != nil {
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
		`SELECT id, name, email, role, password_hash, password_salt, created_at FROM users WHERE email = ? LIMIT 1`,
		email,
	)
	if err != nil || row == nil || !auth.VerifyPassword(body.Password, d1.AsString(row, "password_salt"), d1.AsString(row, "password_hash")) {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"ok": false, "error": "Invalid email or password"})
		return
	}
	userID := d1.AsString(row, "id")
	token, _, err := s.auth.CreateSession(ctx, userID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	entitlements, _ := s.auth.GetUserEntitlements(ctx, userID)
	s.auth.SetSessionCookie(w, r, token, int(auth.SessionTTLMs/1000))
	writeJSON(w, http.StatusOK, map[string]any{
		"ok": true,
		"user": auth.User{
			ID:        userID,
			Name:      d1.AsString(row, "name"),
			Email:     d1.AsString(row, "email"),
			Role:      d1.AsString(row, "role"),
			CreatedAt: d1.AsInt64(row, "created_at"),
		},
		"entitlements": entitlements,
	})
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
	token := auth.ReadTokenFromRequest(r)
	if token != "" {
		_ = s.auth.DeleteSessionByToken(r.Context(), token)
	}
	s.auth.ClearSessionCookie(w, r)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	if !s.db.Configured() {
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "user": nil, "entitlements": nil, "d1Configured": false})
		return
	}
	user := s.auth.GetSessionUser(r.Context(), r)
	if user == nil {
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "user": nil, "entitlements": nil, "d1Configured": true})
		return
	}
	entitlements, _ := s.auth.GetUserEntitlements(r.Context(), user.ID)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "user": user, "entitlements": entitlements, "d1Configured": true})
}

// Security fix (SA-1): Paid plans can ONLY be activated with ENABLE_DEMO_BILLING=true
// until real server-side payment provider signature verification is integrated.
func (s *Server) handleCheckout(w http.ResponseWriter, r *http.Request) {
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	user := s.auth.GetSessionUser(r.Context(), r)
	if user == nil {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"ok": false, "error": "Please log in to subscribe to a plan"})
		return
	}
	var body struct {
		PlanID string `json:"planId"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16*1024)).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Invalid JSON request body"})
		return
	}
	planID := strings.TrimSpace(body.PlanID)
	if planID == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "planId is required"})
		return
	}

	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	plan, err := s.db.First(ctx, `SELECT id, name, price_monthly_cents, currency FROM pricing_plans WHERE id = ? AND active = 1 LIMIT 1`, planID)
	if err != nil || plan == nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"ok": false, "error": "Pricing plan not found"})
		return
	}
	priceCents := d1.AsInt64(plan, "price_monthly_cents")
	if priceCents > 0 && !s.cfg.EnableDemoBilling {
		writeJSON(w, http.StatusPaymentRequired, map[string]any{
			"ok":    false,
			"code":  "PAYMENT_GATEWAY_REQUIRED",
			"error": "Paid checkout requires verified server-side payment processing or ENABLE_DEMO_BILLING=true for testing.",
		})
		return
	}

	now := time.Now().UnixMilli()
	periodEnd := now + auth.SessionTTLMs
	provider := "free"
	if priceCents > 0 {
		provider = "demo"
	}
	paymentID := auth.GenerateID("pay")
	if err := s.db.Exec(
		ctx,
		`INSERT INTO payments (id, user_id, plan_id, amount_cents, currency, status, provider, provider_ref, period_start, period_end, created_at)
		 VALUES (?, ?, ?, ?, ?, 'paid', ?, ?, ?, ?, ?)`,
		paymentID, user.ID, planID, priceCents, d1.AsString(plan, "currency"), provider, provider+"_"+paymentID, now, periodEnd, now,
	); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": "Failed to record payment"})
		return
	}

	existingSub, err := s.db.First(ctx, `SELECT id FROM user_subscriptions WHERE user_id = ? LIMIT 1`, user.ID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": "Failed to read subscription"})
		return
	}
	if existingSub != nil {
		err = s.db.Exec(
			ctx,
			`UPDATE user_subscriptions SET plan_id = ?, status = 'active', current_period_start = ?, current_period_end = ?, updated_at = ? WHERE user_id = ?`,
			planID, now, periodEnd, now, user.ID,
		)
	} else {
		err = s.db.Exec(
			ctx,
			`INSERT INTO user_subscriptions (id, user_id, plan_id, status, current_period_start, current_period_end, created_at, updated_at)
			 VALUES (?, ?, ?, 'active', ?, ?, ?, ?)`,
			auth.GenerateID("sub"), user.ID, planID, now, periodEnd, now, now,
		)
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": "Failed to update subscription"})
		return
	}
	entitlements, _ := s.auth.GetUserEntitlements(ctx, user.ID)
	writeJSON(w, http.StatusOK, map[string]any{
		"ok": true,
		"payment": map[string]any{
			"id":          paymentID,
			"planId":      planID,
			"planName":    d1.AsString(plan, "name"),
			"amountCents": priceCents,
			"currency":    d1.AsString(plan, "currency"),
			"provider":    provider,
			"periodEnd":   periodEnd,
		},
		"entitlements": entitlements,
	})
}

func (s *Server) handleListPlaylists(w http.ResponseWriter, r *http.Request) {
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	user := s.auth.GetSessionUser(r.Context(), r)
	if user == nil {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"ok": false, "error": "Unauthorized"})
		return
	}
	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	rows, err := s.db.Query(
		ctx,
		`SELECT id, name, description, color, cover, pinned, track_ids_json, tracks_json, created_at, updated_at
		 FROM playlists WHERE user_id = ? ORDER BY pinned DESC, updated_at DESC`,
		user.ID,
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	playlists := make([]map[string]any, 0, len(rows))
	for _, row := range rows {
		var trackIDs []string
		var tracks []any
		_ = json.Unmarshal([]byte(d1.AsString(row, "track_ids_json")), &trackIDs)
		_ = json.Unmarshal([]byte(d1.AsString(row, "tracks_json")), &tracks)
		if trackIDs == nil {
			trackIDs = []string{}
		}
		if tracks == nil {
			tracks = []any{}
		}
		playlists = append(playlists, map[string]any{
			"id":          d1.AsString(row, "id"),
			"name":        d1.AsString(row, "name"),
			"description": d1.AsString(row, "description"),
			"creator":     user.Name,
			"color":       d1.AsString(row, "color"),
			"cover":       d1.AsString(row, "cover"),
			"pinned":      d1.AsInt64(row, "pinned") != 0,
			"trackIds":    trackIDs,
			"tracks":      tracks,
			"createdAt":   d1.AsInt64(row, "created_at"),
			"updatedAt":   d1.AsInt64(row, "updated_at"),
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "playlists": playlists})
}

func (s *Server) handleSavePlaylists(w http.ResponseWriter, r *http.Request) {
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	user := s.auth.GetSessionUser(r.Context(), r)
	if user == nil {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"ok": false, "error": "Please log in to sync playlists"})
		return
	}
	type incomingPlaylist struct {
		ID          string   `json:"id"`
		Name        string   `json:"name"`
		Description string   `json:"description"`
		Color       string   `json:"color"`
		Cover       string   `json:"cover"`
		Pinned      bool     `json:"pinned"`
		TrackIDs    []string `json:"trackIds"`
		Tracks      []any    `json:"tracks"`
	}
	var body struct {
		Playlist  *incomingPlaylist  `json:"playlist"`
		Playlists []incomingPlaylist `json:"playlists"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 4*1024*1024)).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Invalid JSON body"})
		return
	}
	incoming := body.Playlists
	if len(incoming) == 0 && body.Playlist != nil {
		incoming = []incomingPlaylist{*body.Playlist}
	}
	if len(incoming) == 0 {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "No playlists provided"})
		return
	}

	ctx := r.Context()
	entitlements, err := s.auth.GetUserEntitlements(ctx, user.ID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	limit := entitlements.Plan.PlaylistLimit
	now := time.Now().UnixMilli()
	synced, skipped := 0, 0

	if len(incoming) > 100 {
		incoming = incoming[:100]
	}
	for _, pl := range incoming {
		name := strings.TrimSpace(pl.Name)
		if name == "" {
			continue
		}
		if len(name) > 80 {
			name = name[:80]
		}
		plID := strings.TrimSpace(pl.ID)
		if plID == "" {
			plID = auth.GenerateID("pl")
		}
		pinned := int64(0)
		if pl.Pinned {
			pinned = 1
		}
		tidsJSON, _ := json.Marshal(pl.TrackIDs)
		trksJSON, _ := json.Marshal(pl.Tracks)

		existing, _ := s.db.First(ctx, `SELECT id, user_id FROM playlists WHERE id = ? LIMIT 1`, plID)
		if existing != nil && d1.AsString(existing, "user_id") == user.ID {
			if err := s.db.Exec(
				ctx,
				`UPDATE playlists SET name = ?, description = ?, color = ?, cover = ?, pinned = ?, track_ids_json = ?, tracks_json = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
				name, pl.Description, pl.Color, pl.Cover, pinned, string(tidsJSON), string(trksJSON), now, plID, user.ID,
			); err != nil {
				writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": "Failed to update playlist"})
				return
			}
			synced++
		} else {
			if limit >= 0 {
				cntRow, _ := s.db.First(ctx, `SELECT COUNT(*) AS cnt FROM playlists WHERE user_id = ?`, user.ID)
				if d1.AsInt64(cntRow, "cnt") >= limit {
					skipped++
					continue
				}
			}
			safeID := plID
			if existing != nil {
				safeID = auth.GenerateID("pl")
			}
			if err := s.db.Exec(
				ctx,
				`INSERT INTO playlists (id, user_id, name, description, color, cover, pinned, track_ids_json, tracks_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				safeID, user.ID, name, pl.Description, pl.Color, pl.Cover, pinned, string(tidsJSON), string(trksJSON), now, now,
			); err != nil {
				writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": "Failed to save playlist"})
				return
			}
			synced++
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "synced": synced, "skipped": skipped, "playlistLimit": limit})
}

func (s *Server) handleDeletePlaylist(w http.ResponseWriter, r *http.Request) {
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	user := s.auth.GetSessionUser(r.Context(), r)
	if user == nil {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"ok": false, "error": "Unauthorized"})
		return
	}
	id := r.PathValue("id")
	if err := s.db.Exec(r.Context(), `DELETE FROM playlists WHERE id = ? AND user_id = ?`, id, user.ID); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": "Failed to delete playlist"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "deletedId": id})
}

func (s *Server) handleCloudCheck(w http.ResponseWriter, r *http.Request) {
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	user := s.auth.GetSessionUser(r.Context(), r)
	if user == nil {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"ok": false, "error": "Please log in to save music to cloud"})
		return
	}
	var body struct {
		SHA256     string `json:"sha256"`
		Title      string `json:"title"`
		ArtistName string `json:"artistName"`
		AlbumName  string `json:"albumName"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64*1024)).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Invalid JSON body"})
		return
	}
	hash := strings.ToLower(strings.TrimSpace(body.SHA256))
	if !sha256Re.MatchString(hash) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Valid 64-char SHA-256 hex digest required"})
		return
	}
	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	existing, err := s.db.First(ctx, `SELECT * FROM cloud_tracks WHERE sha256 = ? LIMIT 1`, hash)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	if existing == nil {
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "exists": false})
		return
	}
	title := strings.TrimSpace(body.Title)
	if title == "" {
		title = d1.AsString(existing, "title")
	}
	artist := strings.TrimSpace(body.ArtistName)
	if artist == "" {
		artist = d1.AsString(existing, "artist_name")
	}
	album := strings.TrimSpace(body.AlbumName)
	if album == "" {
		album = d1.AsString(existing, "album_name")
	}
	userLink, _ := s.db.First(ctx, `SELECT id FROM user_cloud_tracks WHERE user_id = ? AND sha256 = ? LIMIT 1`, user.ID, hash)
	if userLink == nil {
		ent, _ := s.auth.GetUserEntitlements(ctx, user.ID)
		if ent != nil && ent.StorageUsedBytes+d1.AsInt64(existing, "size_bytes") > ent.Plan.StorageLimitBytes {
			writeJSON(w, http.StatusPaymentRequired, map[string]any{"ok": false, "code": "QUOTA_EXCEEDED", "error": "Storage quota exceeded"})
			return
		}
		if err := s.db.Exec(
			ctx,
			`INSERT INTO user_cloud_tracks (id, user_id, sha256, title, artist_name, album_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
			auth.GenerateID("uct"), user.ID, hash, title, artist, album, time.Now().UnixMilli(),
		); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": "Failed to link track to account"})
			return
		}
		_ = s.db.Exec(ctx, `UPDATE cloud_tracks SET upload_count = upload_count + 1 WHERE sha256 = ?`, hash)
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":           true,
		"exists":       true,
		"deduplicated": true,
		"track": map[string]any{
			"id":         "cld-" + hash[:16],
			"sha256":     hash,
			"title":      title,
			"artistName": artist,
			"albumName":  album,
			"duration":   d1.AsInt64(existing, "duration"),
			"sizeBytes":  d1.AsInt64(existing, "size_bytes"),
			"mimeType":   d1.AsString(existing, "mime_type"),
			"streamUrl":  "/api/cloud/stream/" + hash,
		},
	})
}

// Security fix (SA-2): Enforce explicit audio MIME allowlist on upload.
func (s *Server) handleCloudUpload(w http.ResponseWriter, r *http.Request) {
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	if !s.r2.Configured() {
		r2NotConfigured(w)
		return
	}
	user := s.auth.GetSessionUser(r.Context(), r)
	if user == nil {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"ok": false, "error": "Please log in to upload music to cloud"})
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxUploadBytes+1024*1024)
	if err := r.ParseMultipartForm(16 << 20); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Expected multipart/form-data upload (max 100 MB)"})
		return
	}
	file, header, err := r.FormFile("file")
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Audio file is required"})
		return
	}
	defer file.Close()

	mimeType := strings.ToLower(strings.TrimSpace(header.Header.Get("Content-Type")))
	ext, ok := r2.ExtForAllowedMIME(mimeType)
	if !ok {
		writeJSON(w, http.StatusUnsupportedMediaType, map[string]any{
			"ok":    false,
			"code":  "UNSUPPORTED_MIME",
			"error": "Only audio files are allowed (mp3, wav, flac, m4a, ogg, opus, aac, webm, wma, amr, 3gp).",
		})
		return
	}

	data, err := io.ReadAll(io.LimitReader(file, maxUploadBytes+1))
	if err != nil || len(data) == 0 || len(data) > maxUploadBytes {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "File must be between 1 byte and 100 MB"})
		return
	}
	if !r2.IsValidAudioBytes(data) {
		writeJSON(w, http.StatusUnsupportedMediaType, map[string]any{
			"ok":    false,
			"code":  "INVALID_AUDIO_SIGNATURE",
			"error": "Uploaded file content does not match a valid audio format.",
		})
		return
	}
	sum := sha256.Sum256(data)
	hash := hex.EncodeToString(sum[:])

	title := strings.TrimSpace(r.FormValue("title"))
	if title == "" {
		title = strings.TrimSuffix(header.Filename, "."+ext)
	}
	artist := strings.TrimSpace(r.FormValue("artistName"))
	if artist == "" {
		artist = "Local Artist"
	}
	album := strings.TrimSpace(r.FormValue("albumName"))
	if album == "" {
		album = "Cloud Upload"
	}

	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	existing, _ := s.db.First(ctx, `SELECT sha256, mime_type, size_bytes, duration FROM cloud_tracks WHERE sha256 = ? LIMIT 1`, hash)
	userLink, _ := s.db.First(ctx, `SELECT id FROM user_cloud_tracks WHERE user_id = ? AND sha256 = ? LIMIT 1`, user.ID, hash)

	if userLink == nil {
		ent, _ := s.auth.GetUserEntitlements(ctx, user.ID)
		if ent != nil && ent.StorageUsedBytes+int64(len(data)) > ent.Plan.StorageLimitBytes {
			writeJSON(w, http.StatusPaymentRequired, map[string]any{"ok": false, "code": "QUOTA_EXCEEDED", "error": "Storage quota exceeded"})
			return
		}
	}

	deduplicated := existing != nil
	now := time.Now().UnixMilli()
	var uploadedR2Key string
	if !deduplicated {
		r2Key := "tracks/" + hash + "." + ext
		if err := s.r2.Put(ctx, r2Key, data, mimeType); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
			return
		}
		uploadedR2Key = r2Key
		if err := s.db.Exec(
			ctx,
			`INSERT INTO cloud_tracks (sha256, r2_key, mime_type, size_bytes, title, artist_name, album_name, duration, upload_count, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, 180, 1, ?)`,
			hash, r2Key, mimeType, int64(len(data)), title, artist, album, now,
		); err != nil {
			// Roll back R2 upload so no orphaned object remains
			_ = s.r2.Delete(ctx, uploadedR2Key)
			writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": "Failed to save track metadata"})
			return
		}
	}
	if userLink == nil {
		if err := s.db.Exec(
			ctx,
			`INSERT INTO user_cloud_tracks (id, user_id, sha256, title, artist_name, album_name, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?)`,
			auth.GenerateID("uct"), user.ID, hash, title, artist, album, now,
		); err != nil {
			if uploadedR2Key != "" {
				_ = s.r2.Delete(ctx, uploadedR2Key)
				_ = s.db.Exec(ctx, `DELETE FROM cloud_tracks WHERE sha256 = ?`, hash)
			}
			writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": "Failed to link track to account"})
			return
		}
		if deduplicated {
			_ = s.db.Exec(ctx, `UPDATE cloud_tracks SET upload_count = upload_count + 1 WHERE sha256 = ?`, hash)
		}
	}

	status := http.StatusCreated
	if deduplicated {
		status = http.StatusOK
	}
	writeJSON(w, status, map[string]any{
		"ok":           true,
		"deduplicated": deduplicated,
		"track": map[string]any{
			"id":         "cld-" + hash[:16],
			"sha256":     hash,
			"title":      title,
			"artistName": artist,
			"albumName":  album,
			"sizeBytes":  int64(len(data)),
			"mimeType":   mimeType,
			"streamUrl":  "/api/cloud/stream/" + hash,
		},
	})
}

func (s *Server) handleCloudListTracks(w http.ResponseWriter, r *http.Request) {
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	user := s.auth.GetSessionUser(r.Context(), r)
	if user == nil {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"ok": false, "error": "Unauthorized"})
		return
	}
	ctx := r.Context()
	if err := s.db.EnsureSchema(ctx); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	rows, err := s.db.Query(
		ctx,
		`SELECT uct.sha256, uct.title, uct.artist_name, uct.album_name, uct.created_at,
		        ct.mime_type, ct.size_bytes, ct.duration
		 FROM user_cloud_tracks uct
		 JOIN cloud_tracks ct ON ct.sha256 = uct.sha256
		 WHERE uct.user_id = ?
		 ORDER BY uct.created_at DESC`,
		user.ID,
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	tracks := make([]map[string]any, 0, len(rows))
	for _, row := range rows {
		hash := d1.AsString(row, "sha256")
		tracks = append(tracks, map[string]any{
			"id":         "cld-" + hash[:16],
			"sha256":     hash,
			"title":      d1.AsString(row, "title"),
			"artistName": d1.AsString(row, "artist_name"),
			"albumName":  d1.AsString(row, "album_name"),
			"mimeType":   d1.AsString(row, "mime_type"),
			"sizeBytes":  d1.AsInt64(row, "size_bytes"),
			"duration":   d1.AsInt64(row, "duration"),
			"streamUrl":  "/api/cloud/stream/" + hash,
			"createdAt":  d1.AsInt64(row, "created_at"),
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "tracks": tracks})
}

func (s *Server) handleCloudDeleteTrack(w http.ResponseWriter, r *http.Request) {
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	user := s.auth.GetSessionUser(r.Context(), r)
	if user == nil {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"ok": false, "error": "Unauthorized"})
		return
	}
	hash := strings.ToLower(r.PathValue("sha256"))
	if !sha256Re.MatchString(hash) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Invalid track hash"})
		return
	}
	ctx := r.Context()
	if err := s.db.Exec(ctx, `DELETE FROM user_cloud_tracks WHERE user_id = ? AND sha256 = ?`, user.ID, hash); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"ok": false, "error": "Failed to delete cloud track"})
		return
	}
	remRow, _ := s.db.First(ctx, `SELECT COUNT(*) AS cnt FROM user_cloud_tracks WHERE sha256 = ?`, hash)
	refCount := d1.AsInt64(remRow, "cnt")
	if refCount == 0 {
		if ct, _ := s.db.First(ctx, `SELECT r2_key FROM cloud_tracks WHERE sha256 = ? LIMIT 1`, hash); ct != nil && s.r2.Configured() {
			_ = s.r2.Delete(ctx, d1.AsString(ct, "r2_key"))
		}
		_ = s.db.Exec(ctx, `DELETE FROM cloud_tracks WHERE sha256 = ?`, hash)
	} else {
		_ = s.db.Exec(ctx, `UPDATE cloud_tracks SET upload_count = ? WHERE sha256 = ?`, refCount, hash)
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "deletedSha256": hash, "remainingRefs": refCount})
}

func (s *Server) handleCloudStream(w http.ResponseWriter, r *http.Request) {
	if !s.db.Configured() {
		d1NotConfigured(w)
		return
	}
	if !s.r2.Configured() {
		r2NotConfigured(w)
		return
	}
	user := s.auth.GetSessionUser(r.Context(), r)
	if user == nil {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"ok": false, "error": "Unauthorized"})
		return
	}
	hash := strings.ToLower(r.PathValue("sha256"))
	if !sha256Re.MatchString(hash) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Invalid track hash"})
		return
	}
	row, err := s.db.First(
		r.Context(),
		`SELECT ct.r2_key, ct.mime_type FROM user_cloud_tracks uct JOIN cloud_tracks ct ON ct.sha256 = uct.sha256 WHERE uct.user_id = ? AND uct.sha256 = ? LIMIT 1`,
		user.ID, hash,
	)
	if err != nil || row == nil {
		http.Error(w, "Cloud track not found", http.StatusNotFound)
		return
	}
	res, err := s.r2.Get(r.Context(), d1.AsString(row, "r2_key"), r.Header.Get("Range"))
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadGateway)
		return
	}
	defer res.Body.Close()
	mime := d1.AsString(row, "mime_type")
	if _, ok := r2.ExtForAllowedMIME(mime); !ok {
		mime = "application/octet-stream"
	}
	w.Header().Set("Content-Type", mime)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Accept-Ranges", "bytes")
	w.Header().Set("Cache-Control", "private, max-age=3600")
	if v := res.Header.Get("Content-Length"); v != "" {
		w.Header().Set("Content-Length", v)
	}
	if v := res.Header.Get("Content-Range"); v != "" {
		w.Header().Set("Content-Range", v)
	}
	w.WriteHeader(res.StatusCode)
	_, _ = io.Copy(w, res.Body)
}

func (s *Server) handleListFolders(w http.ResponseWriter, r *http.Request) {
	if !s.local.Enabled() {
		localDiskDisabled(w)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "folders": s.local.ListFolders()})
}

func (s *Server) handleAddFolder(w http.ResponseWriter, r *http.Request) {
	if !s.local.Enabled() {
		localDiskDisabled(w)
		return
	}
	var body struct {
		Path string `json:"path"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16*1024)).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Invalid JSON"})
		return
	}
	f, err := s.local.AddFolder(body.Path)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Folder not found or unreadable"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "folder": f})
}

func (s *Server) handleRemoveFolder(w http.ResponseWriter, r *http.Request) {
	if !s.local.Enabled() {
		localDiskDisabled(w)
		return
	}
	var body struct {
		ID string `json:"id"`
	}
	_ = json.NewDecoder(http.MaxBytesReader(w, r.Body, 16*1024)).Decode(&body)
	if !s.local.RemoveFolder(body.ID) {
		writeJSON(w, http.StatusNotFound, map[string]any{"ok": false, "error": "Folder not found"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleRescanFolder(w http.ResponseWriter, r *http.Request) {
	if !s.local.Enabled() {
		localDiskDisabled(w)
		return
	}
	var body struct {
		ID string `json:"id"`
	}
	_ = json.NewDecoder(http.MaxBytesReader(w, r.Body, 16*1024)).Decode(&body)
	f, err := s.local.RescanFolder(body.ID)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"ok": false, "error": "Folder not found"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "folder": f})
}

func (s *Server) handleBrowse(w http.ResponseWriter, r *http.Request) {
	if !s.local.Enabled() {
		localDiskDisabled(w)
		return
	}
	dirs, current, err := s.local.Browse(r.URL.Query().Get("dir"))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Could not read directory"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "current": current, "dirs": dirs})
}

func (s *Server) handlePickFolder(w http.ResponseWriter, r *http.Request) {
	if !s.local.Enabled() {
		localDiskDisabled(w)
		return
	}
	writeJSON(w, http.StatusNotImplemented, map[string]any{
		"ok":    false,
		"error": "Native OS picker is not used in headless Go backend; use /api/browse or browser folder picker.",
	})
}

func (s *Server) handleStreamLocal(w http.ResponseWriter, r *http.Request) {
	if !s.local.Enabled() {
		localDiskDisabled(w)
		return
	}
	if !s.local.StreamTrack(w, r, r.PathValue("trackId")) {
		http.Error(w, "Track not found", http.StatusNotFound)
	}
}

func (s *Server) handleOnlineTrending(w http.ResponseWriter, r *http.Request) {
	tracks, provider, err := s.online.Trending(r.Context(), r.URL.Query().Get("genre"))
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]any{"ok": false, "error": err.Error(), "tracks": []any{}})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "provider": provider, "tracks": tracks})
}

func (s *Server) handleOnlineSearch(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query().Get("q")
	tracks, provider, err := s.online.Search(r.Context(), q)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]any{"ok": false, "error": err.Error(), "tracks": []any{}})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "query": q, "provider": provider, "tracks": tracks})
}

func (s *Server) handleOnlineStreamAudius(w http.ResponseWriter, r *http.Request) {
	trackID := r.PathValue("trackId")
	if !audiusIDRe.MatchString(trackID) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "Invalid Audius track ID"})
		return
	}
	s.online.StreamAudius(w, r, trackID)
}

func (s *Server) handleLyrics(w http.ResponseWriter, r *http.Request) {
	title := strings.TrimSpace(r.URL.Query().Get("title"))
	artist := strings.TrimSpace(r.URL.Query().Get("artist"))
	if title == "" {
		writeJSON(w, http.StatusBadRequest, map[string]any{"ok": false, "error": "title is required"})
		return
	}
	data, err := s.online.FetchLyrics(r.Context(), title, artist)
	if err != nil {
		writeJSON(w, http.StatusBadGateway, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	if data == nil {
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "found": false, "lyrics": nil})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "found": true, "lyrics": data})
}
