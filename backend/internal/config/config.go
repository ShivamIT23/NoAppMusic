package config

import (
	"bufio"
	"crypto/rand"
	"encoding/hex"
	"log"
	"os"
	"path/filepath"
	"strings"
)

const DefaultD1DatabaseID = "dd87e046-de8f-4a7f-b7e5-024c1e39a4cc"

type Config struct {
	Port               string
	Host               string
	Env                string
	AuthSecret         string
	EnableDemoBilling  bool
	EnableLocalDisk    bool
	CookieSecure       bool
	AdminAPIToken      string
	CloudflareAcctID   string
	CloudflareAPIToken string
	D1DatabaseID       string
	D1DatabaseName     string
	R2AccountID        string
	R2AccessKeyID      string
	R2SecretAccessKey  string
	R2BucketName       string
	R2Endpoint         string
	R2PublicURL        string
	AllowedOrigin      string
}

// loadDotEnv parses a local .env file without overriding already-set env vars.
func loadDotEnv(path string) {
	f, err := os.Open(path)
	if err != nil {
		return
	}
	defer f.Close()

	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		idx := strings.IndexByte(line, '=')
		if idx <= 0 {
			continue
		}
		key := strings.TrimSpace(line[:idx])
		val := strings.TrimSpace(line[idx+1:])
		if len(val) >= 2 && ((val[0] == '"' && val[len(val)-1] == '"') || (val[0] == '\'' && val[len(val)-1] == '\'')) {
			val = val[1 : len(val)-1]
		}
		if _, exists := os.LookupEnv(key); !exists {
			_ = os.Setenv(key, val)
		}
	}
}

func Load() *Config {
	// Load .env from repo root or current working dir if present
	loadDotEnv(".env")
	loadDotEnv(filepath.Join("..", ".env"))

	env := strings.ToLower(strings.TrimSpace(os.Getenv("NODE_ENV")))
	if env == "" {
		env = "development"
	}

	port := strings.TrimSpace(os.Getenv("GO_BACKEND_PORT"))
	if port == "" {
		port = strings.TrimSpace(os.Getenv("PORT"))
	}
	if port == "" {
		port = "8080"
	}

	host := strings.TrimSpace(os.Getenv("GO_BACKEND_HOST"))
	if host == "" {
		host = "127.0.0.1"
	}

	secret := strings.TrimSpace(os.Getenv("AUTH_SECRET"))
	if secret == "" {
		if env == "production" {
			log.Fatal("AUTH_SECRET must be set in production")
		}
		buf := make([]byte, 32)
		if _, err := rand.Read(buf); err != nil {
			log.Fatalf("failed to generate ephemeral dev AUTH_SECRET: %v", err)
		}
		secret = hex.EncodeToString(buf)
		log.Println("WARN: AUTH_SECRET not set; using random ephemeral secret for development")
	}

	cfAcct := strings.TrimSpace(os.Getenv("CLOUDFLARE_ACCOUNT_ID"))
	r2Acct := strings.TrimSpace(os.Getenv("R2_ACCOUNT_ID"))
	if r2Acct == "" {
		r2Acct = cfAcct
	}
	r2Endpoint := strings.TrimSpace(os.Getenv("R2_ENDPOINT"))
	if r2Endpoint == "" && r2Acct != "" {
		r2Endpoint = "https://" + r2Acct + ".r2.cloudflarestorage.com"
	}

	dbID := strings.TrimSpace(os.Getenv("CLOUDFLARE_D1_DATABASE_ID"))
	if dbID == "" {
		dbID = DefaultD1DatabaseID
	}
	dbName := strings.TrimSpace(os.Getenv("CLOUDFLARE_D1_DATABASE_NAME"))
	if dbName == "" {
		dbName = "noappmusic"
	}

	// Local disk access is OPT-IN (safer default than opt-out)
	enableLocalDisk := strings.EqualFold(strings.TrimSpace(os.Getenv("ENABLE_LOCAL_DISK")), "true")
	enableDemoBilling := strings.EqualFold(strings.TrimSpace(os.Getenv("ENABLE_DEMO_BILLING")), "true")

	// Secure cookies default true in production; allow explicit COOKIE_SECURE=false for local HTTP Docker tests.
	cookieSecure := env == "production"
	if cs := strings.ToLower(strings.TrimSpace(os.Getenv("COOKIE_SECURE"))); cs == "false" || cs == "0" {
		cookieSecure = false
	} else if cs == "true" || cs == "1" {
		cookieSecure = true
	}

	return &Config{
		Port:               port,
		Host:               host,
		Env:                env,
		AuthSecret:         secret,
		EnableDemoBilling:  enableDemoBilling,
		EnableLocalDisk:    enableLocalDisk,
		CookieSecure:       cookieSecure,
		AdminAPIToken:      strings.TrimSpace(os.Getenv("ADMIN_API_TOKEN")),
		CloudflareAcctID:   cfAcct,
		CloudflareAPIToken: strings.TrimSpace(os.Getenv("CLOUDFLARE_API_TOKEN")),
		D1DatabaseID:       dbID,
		D1DatabaseName:     dbName,
		R2AccountID:        r2Acct,
		R2AccessKeyID:      strings.TrimSpace(os.Getenv("R2_ACCESS_KEY_ID")),
		R2SecretAccessKey:  strings.TrimSpace(os.Getenv("R2_SECRET_ACCESS_KEY")),
		R2BucketName:       strings.TrimSpace(os.Getenv("R2_BUCKET_NAME")),
		R2Endpoint:         r2Endpoint,
		R2PublicURL:        strings.TrimRight(strings.TrimSpace(os.Getenv("R2_PUBLIC_URL")), "/"),
		AllowedOrigin:      strings.TrimSpace(os.Getenv("ALLOWED_ORIGIN")),
	}
}

func (c *Config) IsD1Configured() bool {
	return c.CloudflareAcctID != "" && c.CloudflareAPIToken != "" && c.D1DatabaseID != ""
}

func (c *Config) IsR2Configured() bool {
	return c.R2Endpoint != "" && c.R2AccessKeyID != "" && c.R2SecretAccessKey != "" && c.R2BucketName != ""
}
