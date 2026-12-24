package auth

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"noappmusic/backend/internal/config"
	"noappmusic/backend/internal/d1"
)

const (
	SessionCookieName = "noappmusic_session"
	SessionTTLMs      = int64(30 * 24 * 60 * 60 * 1000)
	pbkdf2Iterations  = 210000
	legacyPBKDF2Iter  = 10000
)

type User struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Email     string `json:"email"`
	Role      string `json:"role"`
	CreatedAt int64  `json:"createdAt"`
}

type PlanSummary struct {
	ID                string   `json:"id"`
	Name              string   `json:"name"`
	Slug              string   `json:"slug"`
	PriceMonthlyCents int64    `json:"priceMonthlyCents"`
	Currency          string   `json:"currency"`
	StorageLimitBytes int64    `json:"storageLimitBytes"`
	PlaylistLimit     int64    `json:"playlistLimit"`
	Description       string   `json:"description"`
	Features          []string `json:"features"`
	IsPopular         bool     `json:"isPopular"`
}

type Entitlements struct {
	Plan               PlanSummary `json:"plan"`
	SubscriptionStatus string      `json:"subscriptionStatus"`
	CurrentPeriodEnd   *int64      `json:"currentPeriodEnd"`
	StorageUsedBytes   int64       `json:"storageUsedBytes"`
	PlaylistCount      int64       `json:"playlistCount"`
}

type Service struct {
	cfg *config.Config
	db  *d1.Client
}

func New(cfg *config.Config, db *d1.Client) *Service {
	return &Service{cfg: cfg, db: db}
}

func GenerateID(prefix string) string {
	b := make([]byte, 12)
	_, _ = rand.Read(b)
	return prefix + "_" + hex.EncodeToString(b)
}

// pbkdf2SHA256 implements RFC 2898 PBKDF2-HMAC-SHA256 using only Go stdlib.
func pbkdf2SHA256(password, salt []byte, iter, keyLen int) []byte {
	hashLen := sha256.Size
	numBlocks := (keyLen + hashLen - 1) / hashLen
	dk := make([]byte, 0, numBlocks*hashLen)
	var blockBuf [4]byte

	for block := 1; block <= numBlocks; block++ {
		blockBuf[0] = byte(block >> 24)
		blockBuf[1] = byte(block >> 16)
		blockBuf[2] = byte(block >> 8)
		blockBuf[3] = byte(block)

		mac := hmac.New(sha256.New, password)
		mac.Write(salt)
		mac.Write(blockBuf[:])
		u := mac.Sum(nil)
		t := make([]byte, len(u))
		copy(t, u)

		for i := 2; i <= iter; i++ {
			mac.Reset()
			mac.Write(u)
			u = mac.Sum(nil)
			for j := range t {
				t[j] ^= u[j]
			}
		}
		dk = append(dk, t...)
	}
	return dk[:keyLen]
}

func HashPassword(password string) (hashHex string, saltHex string) {
	salt := make([]byte, 16)
	_, _ = rand.Read(salt)
	derived := pbkdf2SHA256([]byte(password), salt, pbkdf2Iterations, 32)
	return fmt.Sprintf("pbkdf2:%d:%s", pbkdf2Iterations, hex.EncodeToString(derived)), hex.EncodeToString(salt)
}

func VerifyPassword(password, saltHex, storedHash string) bool {
	if !strings.HasPrefix(storedHash, "pbkdf2:") {
		return false
	}
	salt, err := hex.DecodeString(saltHex)
	if err != nil {
		return false
	}
	rest := strings.TrimPrefix(storedHash, "pbkdf2:")
	iter := legacyPBKDF2Iter
	hashHex := rest
	if idx := strings.IndexByte(rest, ':'); idx > 0 {
		parsedIter, err := strconv.Atoi(rest[:idx])
		if err != nil || parsedIter < 1000 || parsedIter > 2000000 {
			return false
		}
		iter = parsedIter
		hashHex = rest[idx+1:]
	}
	expected, err := hex.DecodeString(hashHex)
	if err != nil || len(expected) == 0 {
		return false
	}
	derived := pbkdf2SHA256([]byte(password), salt, iter, len(expected))
	return subtle.ConstantTimeCompare(derived, expected) == 1
}

func (s *Service) HashSessionToken(token string) string {
	mac := hmac.New(sha256.New, []byte(s.cfg.AuthSecret))
	mac.Write([]byte(token))
	return hex.EncodeToString(mac.Sum(nil))
}

func (s *Service) CreateSession(ctx context.Context, userID string) (string, int64, error) {
	if err := s.db.EnsureSchema(ctx); err != nil {
		return "", 0, err
	}
	raw := make([]byte, 32)
	if _, err := rand.Read(raw); err != nil {
		return "", 0, err
	}
	token := base64.RawURLEncoding.EncodeToString(raw)
	tokenHash := s.HashSessionToken(token)
	now := time.Now().UnixMilli()
	expiresAt := now + SessionTTLMs

	err := s.db.Exec(
		ctx,
		`INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`,
		GenerateID("ses"), userID, tokenHash, expiresAt, now,
	)
	return token, expiresAt, err
}

func (s *Service) DeleteSessionByToken(ctx context.Context, token string) error {
	if !s.db.Configured() || token == "" {
		return nil
	}
	if err := s.db.EnsureSchema(ctx); err != nil {
		return err
	}
	return s.db.Exec(ctx, `DELETE FROM sessions WHERE token_hash = ?`, s.HashSessionToken(token))
}

func ReadTokenFromRequest(r *http.Request) string {
	if c, err := r.Cookie(SessionCookieName); err == nil && c.Value != "" {
		if v, err := url.QueryUnescape(c.Value); err == nil {
			return v
		}
		return c.Value
	}
	return ""
}

func (s *Service) GetSessionUser(ctx context.Context, r *http.Request) *User {
	if !s.db.Configured() {
		return nil
	}
	if err := s.db.EnsureSchema(ctx); err != nil {
		return nil
	}
	token := ReadTokenFromRequest(r)
	if token == "" {
		return nil
	}
	tokenHash := s.HashSessionToken(token)
	row, err := s.db.First(
		ctx,
		`SELECT u.id, u.name, u.email, u.role, u.created_at, s.expires_at
		 FROM sessions s
		 JOIN users u ON u.id = s.user_id
		 WHERE s.token_hash = ?
		 LIMIT 1`,
		tokenHash,
	)
	if err != nil || row == nil {
		return nil
	}
	if d1.AsInt64(row, "expires_at") < time.Now().UnixMilli() {
		_ = s.db.Exec(ctx, `DELETE FROM sessions WHERE token_hash = ?`, tokenHash)
		return nil
	}
	return &User{
		ID:        d1.AsString(row, "id"),
		Name:      d1.AsString(row, "name"),
		Email:     d1.AsString(row, "email"),
		Role:      d1.AsString(row, "role"),
		CreatedAt: d1.AsInt64(row, "created_at"),
	}
}

func (s *Service) SetSessionCookie(w http.ResponseWriter, r *http.Request, token string, maxAgeSec int) {
	secure := s.cfg.CookieSecure || r.TLS != nil
	http.SetCookie(w, &http.Cookie{
		Name:     SessionCookieName,
		Value:    url.QueryEscape(token),
		Path:     "/",
		HttpOnly: true,
		Secure:   secure,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   maxAgeSec,
	})
}

func (s *Service) ClearSessionCookie(w http.ResponseWriter, r *http.Request) {
	s.SetSessionCookie(w, r, "", 0)
}

func (s *Service) GetUserEntitlements(ctx context.Context, userID string) (*Entitlements, error) {
	if err := s.db.EnsureSchema(ctx); err != nil {
		return nil, err
	}
	subRow, err := s.db.First(
		ctx,
		`SELECT s.status, s.current_period_end,
		        p.id, p.name, p.slug, p.price_monthly_cents, p.currency,
		        p.storage_limit_bytes, p.playlist_limit, p.description, p.features_json, p.is_popular
		 FROM user_subscriptions s
		 JOIN pricing_plans p ON p.id = s.plan_id
		 WHERE s.user_id = ?
		 LIMIT 1`,
		userID,
	)
	if err != nil {
		return nil, err
	}

	fb := d1.DefaultPricingPlans[0]
	plan := PlanSummary{
		ID:                fb.ID,
		Name:              fb.Name,
		Slug:              fb.Slug,
		PriceMonthlyCents: fb.PriceMonthlyCents,
		Currency:          fb.Currency,
		StorageLimitBytes: fb.StorageLimitBytes,
		PlaylistLimit:     fb.PlaylistLimit,
		Description:       fb.Description,
		Features:          fb.Features,
		IsPopular:         fb.IsPopular != 0,
	}
	status := "active"
	var periodEnd *int64

	if subRow != nil && d1.AsString(subRow, "status") == "active" && d1.AsInt64(subRow, "current_period_end") > time.Now().UnixMilli() {
		var features []string
		_ = json.Unmarshal([]byte(d1.AsString(subRow, "features_json")), &features)
		if features == nil {
			features = []string{}
		}
		plan = PlanSummary{
			ID:                d1.AsString(subRow, "id"),
			Name:              d1.AsString(subRow, "name"),
			Slug:              d1.AsString(subRow, "slug"),
			PriceMonthlyCents: d1.AsInt64(subRow, "price_monthly_cents"),
			Currency:          d1.AsString(subRow, "currency"),
			StorageLimitBytes: d1.AsInt64(subRow, "storage_limit_bytes"),
			PlaylistLimit:     d1.AsInt64(subRow, "playlist_limit"),
			Description:       d1.AsString(subRow, "description"),
			Features:          features,
			IsPopular:         d1.AsInt64(subRow, "is_popular") != 0,
		}
		status = d1.AsString(subRow, "status")
		pe := d1.AsInt64(subRow, "current_period_end")
		periodEnd = &pe
	}

	usageRow, _ := s.db.First(
		ctx,
		`SELECT COALESCE(SUM(ct.size_bytes), 0) AS used
		 FROM user_cloud_tracks uct
		 JOIN cloud_tracks ct ON ct.sha256 = uct.sha256
		 WHERE uct.user_id = ?`,
		userID,
	)
	plRow, _ := s.db.First(
		ctx,
		`SELECT COUNT(*) AS cnt FROM playlists WHERE user_id = ?`,
		userID,
	)

	return &Entitlements{
		Plan:               plan,
		SubscriptionStatus: status,
		CurrentPeriodEnd:   periodEnd,
		StorageUsedBytes:   d1.AsInt64(usageRow, "used"),
		PlaylistCount:      d1.AsInt64(plRow, "cnt"),
	}, nil
}

func FormatCookieToken(token string) string {
	return fmt.Sprintf("%s=%s", SessionCookieName, url.QueryEscape(token))
}
