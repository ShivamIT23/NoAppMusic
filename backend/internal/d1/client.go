package d1

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"noappmusic/backend/internal/config"
)

type PricingPlanSeed struct {
	ID                 string
	Name               string
	Slug               string
	PriceMonthlyCents  int64
	Currency           string
	StorageLimitBytes  int64
	PlaylistLimit      int64
	Description        string
	Features           []string
	IsPopular          int64
	SortOrder          int64
}

var DefaultPricingPlans = []PricingPlanSeed{
	{
		ID:                "free",
		Name:              "Free",
		Slug:              "free",
		PriceMonthlyCents: 0,
		Currency:          "USD",
		StorageLimitBytes: 104857600,
		PlaylistLimit:     5,
		Description:       "Play local folders offline forever with starter cloud sync.",
		Features: []string{
			"Unlimited local offline playback",
			"Up to 5 synced playlists",
			"Up to 20 songs upload",
			"5-band EQ, visualizer & synced lyrics",
			"Black & white + 6 accent themes",
		},
		IsPopular: 0,
		SortOrder: 1,
	},
	{
		ID:                "plus",
		Name:              "Plus",
		Slug:              "plus",
		PriceMonthlyCents: 499,
		Currency:          "USD",
		StorageLimitBytes: 10737418240,
		PlaylistLimit:     -1,
		Description:       "Sync unlimited playlists and back up your favorite songs across devices.",
		Features: []string{
			"Everything in Free",
			"Unlimited synced playlists",
			"100 songs upload",
			"Cross-device streaming",
			"JSON & M3U playlist export",
		},
		IsPopular: 1,
		SortOrder: 2,
	},
	{
		ID:                "pro",
		Name:              "Pro",
		Slug:              "pro",
		PriceMonthlyCents: 999,
		Currency:          "USD",
		StorageLimitBytes: 107374182400,
		PlaylistLimit:     -1,
		Description:       "Built for large lossless FLAC/WAV libraries and power listeners.",
		Features: []string{
			"Everything in Plus",
			"200 songs upload",
			"Lossless FLAC & WAV backup",
			"Unlimited synced playlists & export",
			"Priority streaming & early features",
		},
		IsPopular: 0,
		SortOrder: 3,
	},
}

var schemaStatements = []string{
	`CREATE TABLE IF NOT EXISTS users (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		email TEXT NOT NULL UNIQUE,
		password_hash TEXT NOT NULL,
		password_salt TEXT NOT NULL,
		role TEXT NOT NULL DEFAULT 'user',
		created_at INTEGER NOT NULL,
		updated_at INTEGER NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)`,
	`CREATE TABLE IF NOT EXISTS sessions (
		id TEXT PRIMARY KEY,
		user_id TEXT NOT NULL,
		token_hash TEXT NOT NULL UNIQUE,
		expires_at INTEGER NOT NULL,
		created_at INTEGER NOT NULL,
		FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
	)`,
	`CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
	`CREATE TABLE IF NOT EXISTS pricing_plans (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		slug TEXT NOT NULL UNIQUE,
		price_monthly_cents INTEGER NOT NULL,
		currency TEXT NOT NULL DEFAULT 'USD',
		storage_limit_bytes INTEGER NOT NULL,
		playlist_limit INTEGER NOT NULL,
		description TEXT NOT NULL,
		features_json TEXT NOT NULL,
		is_popular INTEGER NOT NULL DEFAULT 0,
		sort_order INTEGER NOT NULL DEFAULT 0,
		active INTEGER NOT NULL DEFAULT 1,
		created_at INTEGER NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS user_subscriptions (
		id TEXT PRIMARY KEY,
		user_id TEXT NOT NULL UNIQUE,
		plan_id TEXT NOT NULL,
		status TEXT NOT NULL DEFAULT 'active',
		current_period_start INTEGER NOT NULL,
		current_period_end INTEGER NOT NULL,
		created_at INTEGER NOT NULL,
		updated_at INTEGER NOT NULL,
		FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
		FOREIGN KEY (plan_id) REFERENCES pricing_plans(id)
	)`,
	`CREATE TABLE IF NOT EXISTS payments (
		id TEXT PRIMARY KEY,
		user_id TEXT NOT NULL,
		plan_id TEXT NOT NULL,
		amount_cents INTEGER NOT NULL,
		currency TEXT NOT NULL DEFAULT 'USD',
		status TEXT NOT NULL,
		provider TEXT NOT NULL DEFAULT 'manual',
		provider_ref TEXT,
		period_start INTEGER NOT NULL,
		period_end INTEGER NOT NULL,
		created_at INTEGER NOT NULL,
		FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
		FOREIGN KEY (plan_id) REFERENCES pricing_plans(id)
	)`,
	`CREATE TABLE IF NOT EXISTS playlists (
		id TEXT PRIMARY KEY,
		user_id TEXT NOT NULL,
		name TEXT NOT NULL,
		description TEXT NOT NULL DEFAULT '',
		color TEXT NOT NULL DEFAULT '#1ed760',
		cover TEXT NOT NULL DEFAULT '',
		pinned INTEGER NOT NULL DEFAULT 0,
		track_ids_json TEXT NOT NULL DEFAULT '[]',
		tracks_json TEXT NOT NULL DEFAULT '[]',
		created_at INTEGER NOT NULL,
		updated_at INTEGER NOT NULL,
		FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
	)`,
	`CREATE INDEX IF NOT EXISTS idx_playlists_user ON playlists(user_id)`,
	`CREATE TABLE IF NOT EXISTS cloud_tracks (
		sha256 TEXT PRIMARY KEY,
		r2_key TEXT NOT NULL UNIQUE,
		mime_type TEXT NOT NULL,
		size_bytes INTEGER NOT NULL,
		title TEXT NOT NULL,
		artist_name TEXT NOT NULL DEFAULT 'Local Artist',
		album_name TEXT NOT NULL DEFAULT 'Cloud Upload',
		duration INTEGER NOT NULL DEFAULT 180,
		upload_count INTEGER NOT NULL DEFAULT 1,
		created_at INTEGER NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS user_cloud_tracks (
		id TEXT PRIMARY KEY,
		user_id TEXT NOT NULL,
		sha256 TEXT NOT NULL,
		title TEXT NOT NULL,
		artist_name TEXT NOT NULL DEFAULT 'Local Artist',
		album_name TEXT NOT NULL DEFAULT 'Cloud Upload',
		created_at INTEGER NOT NULL,
		UNIQUE(user_id, sha256),
		FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
		FOREIGN KEY (sha256) REFERENCES cloud_tracks(sha256) ON DELETE CASCADE
	)`,
	`CREATE INDEX IF NOT EXISTS idx_uct_user ON user_cloud_tracks(user_id)`,
	`CREATE INDEX IF NOT EXISTS idx_uct_sha ON user_cloud_tracks(sha256)`,
	`CREATE TABLE IF NOT EXISTS site_content (
		id TEXT PRIMARY KEY,
		content_json TEXT NOT NULL,
		updated_at INTEGER NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS admins (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		email TEXT NOT NULL UNIQUE,
		password_hash TEXT NOT NULL,
		password_salt TEXT NOT NULL,
		role TEXT NOT NULL DEFAULT 'superadmin',
		is_active INTEGER NOT NULL DEFAULT 1,
		last_login_at INTEGER,
		created_at INTEGER NOT NULL,
		updated_at INTEGER NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS idx_admins_email ON admins(email)`,
	`CREATE TABLE IF NOT EXISTS admin_sessions (
		id TEXT PRIMARY KEY,
		admin_id TEXT NOT NULL,
		token_hash TEXT NOT NULL UNIQUE,
		expires_at INTEGER NOT NULL,
		created_at INTEGER NOT NULL,
		FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
	)`,
	`CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin ON admin_sessions(admin_id)`,
	`CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires ON admin_sessions(expires_at)`,
	`CREATE TABLE IF NOT EXISTS admin_audit_logs (
		id TEXT PRIMARY KEY,
		admin_id TEXT,
		admin_email TEXT NOT NULL DEFAULT 'system',
		action TEXT NOT NULL,
		target TEXT NOT NULL DEFAULT '',
		details_json TEXT NOT NULL DEFAULT '{}',
		created_at INTEGER NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_logs(created_at DESC)`,
}

type Client struct {
	cfg        *config.Config
	httpClient *http.Client
	mu         sync.Mutex
	inited     bool
}

type apiResponse struct {
	Success bool `json:"success"`
	Errors  []struct {
		Code    int    `json:"code"`
		Message string `json:"message"`
	} `json:"errors"`
	Result []struct {
		Results []map[string]any `json:"results"`
		Success bool             `json:"success"`
	} `json:"result"`
}

func New(cfg *config.Config) *Client {
	return &Client{
		cfg: cfg,
		httpClient: &http.Client{
			Timeout: 15 * time.Second,
		},
	}
}

func (c *Client) Configured() bool {
	return c.cfg.IsD1Configured()
}

func (c *Client) Query(ctx context.Context, sql string, params ...any) ([]map[string]any, error) {
	if !c.Configured() {
		return nil, errors.New("Cloudflare D1 is not configured")
	}
	if params == nil {
		params = []any{}
	}
	body, err := json.Marshal(map[string]any{
		"sql":    sql,
		"params": params,
	})
	if err != nil {
		return nil, err
	}
	endpoint := fmt.Sprintf(
		"https://api.cloudflare.com/client/v4/accounts/%s/d1/database/%s/query",
		url.PathEscape(c.cfg.CloudflareAcctID),
		url.PathEscape(c.cfg.D1DatabaseID),
	)
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+c.cfg.CloudflareAPIToken)
	req.Header.Set("Content-Type", "application/json")

	res, err := c.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()

	var payload apiResponse
	if err := json.NewDecoder(res.Body).Decode(&payload); err != nil {
		return nil, fmt.Errorf("Cloudflare D1 HTTP %d", res.StatusCode)
	}
	if res.StatusCode < 200 || res.StatusCode >= 300 || !payload.Success {
		msgs := make([]string, 0, len(payload.Errors))
		for _, e := range payload.Errors {
			msgs = append(msgs, e.Message)
		}
		if len(msgs) > 0 {
			return nil, errors.New(strings.Join(msgs, "; "))
		}
		return nil, fmt.Errorf("Cloudflare D1 HTTP %d", res.StatusCode)
	}
	if len(payload.Result) == 0 {
		return []map[string]any{}, nil
	}
	return payload.Result[0].Results, nil
}

func (c *Client) First(ctx context.Context, sql string, params ...any) (map[string]any, error) {
	rows, err := c.Query(ctx, sql, params...)
	if err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return nil, nil
	}
	return rows[0], nil
}

func (c *Client) Exec(ctx context.Context, sql string, params ...any) error {
	_, err := c.Query(ctx, sql, params...)
	return err
}

func (c *Client) EnsureSchema(ctx context.Context) error {
	if !c.Configured() {
		return nil
	}
	c.mu.Lock()
	if c.inited {
		c.mu.Unlock()
		return nil
	}
	c.mu.Unlock()

	for _, stmt := range schemaStatements {
		if err := c.Exec(ctx, stmt); err != nil {
			return err
		}
	}
	now := time.Now().UnixMilli()
	for _, p := range DefaultPricingPlans {
		featuresJSON, _ := json.Marshal(p.Features)
		if err := c.Exec(
			ctx,
			`INSERT OR IGNORE INTO pricing_plans (
				id, name, slug, price_monthly_cents, currency, storage_limit_bytes, playlist_limit,
				description, features_json, is_popular, sort_order, active, created_at
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
			p.ID, p.Name, p.Slug, p.PriceMonthlyCents, p.Currency, p.StorageLimitBytes,
			p.PlaylistLimit, p.Description, string(featuresJSON), p.IsPopular, p.SortOrder, now,
		); err != nil {
			return err
		}
	}

	c.mu.Lock()
	c.inited = true
	c.mu.Unlock()
	return nil
}

// Helpers for reading D1 JSON values safely.
func AsString(m map[string]any, key string) string {
	if v, ok := m[key]; ok && v != nil {
		if s, ok := v.(string); ok {
			return s
		}
		return fmt.Sprint(v)
	}
	return ""
}

func AsInt64(m map[string]any, key string) int64 {
	if v, ok := m[key]; ok && v != nil {
		switch n := v.(type) {
		case float64:
			return int64(n)
		case int64:
			return n
		case json.Number:
			i, _ := n.Int64()
			return i
		}
	}
	return 0
}
