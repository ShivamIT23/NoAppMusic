package r2

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"net/http"
	"net/url"
	"path"
	"sort"
	"strings"
	"time"

	"noappmusic/backend/internal/config"
)

// Pure Go standard-library S3/R2 client signed with AWS SigV4 (zero external dependencies).
type Client struct {
	cfg        *config.Config
	httpClient *http.Client
}

func New(cfg *config.Config) *Client {
	return &Client{
		cfg: cfg,
		httpClient: &http.Client{
			Timeout: 60 * time.Second,
		},
	}
}

func (c *Client) Configured() bool {
	return c.cfg.IsR2Configured()
}

var AllowedAudioMIME = map[string]string{
	"audio/mpeg":      "mp3",
	"audio/mp3":       "mp3",
	"audio/wav":       "wav",
	"audio/x-wav":     "wav",
	"audio/flac":      "flac",
	"audio/x-flac":    "flac",
	"audio/mp4":       "m4a",
	"audio/x-m4a":     "m4a",
	"audio/ogg":       "ogg",
	"audio/opus":      "opus",
	"audio/aac":       "aac",
	"audio/webm":      "webm",
	"audio/x-ms-wma":  "wma",
	"audio/amr":       "amr",
	"audio/3gpp":      "3gp",
}

func ExtForAllowedMIME(mimeType string) (string, bool) {
	mt := strings.ToLower(strings.TrimSpace(strings.Split(mimeType, ";")[0]))
	ext, ok := AllowedAudioMIME[mt]
	return ext, ok
}

// IsValidAudioBytes checks file magic bytes so spoofed HTML/SVG/JS uploads are rejected.
func IsValidAudioBytes(data []byte) bool {
	if len(data) < 4 {
		return false
	}
	// Reject obvious active text/HTML/SVG payloads immediately
	prefix := strings.ToLower(strings.TrimSpace(string(data[:min(len(data), 64)])))
	if strings.HasPrefix(prefix, "<!doctype") || strings.HasPrefix(prefix, "<html") ||
		strings.HasPrefix(prefix, "<svg") || strings.HasPrefix(prefix, "<?xml") ||
		strings.HasPrefix(prefix, "<script") {
		return false
	}
	// ID3 (MP3)
	if len(data) >= 3 && data[0] == 'I' && data[1] == 'D' && data[2] == '3' {
		return true
	}
	// MP3/AAC ADTS frame sync (0xFF 0xE0..0xFF)
	if data[0] == 0xFF && (data[1]&0xE0) == 0xE0 {
		return true
	}
	// FLAC ("fLaC")
	if data[0] == 'f' && data[1] == 'L' && data[2] == 'a' && data[3] == 'C' {
		return true
	}
	// OGG / Opus ("OggS")
	if data[0] == 'O' && data[1] == 'g' && data[2] == 'g' && data[3] == 'S' {
		return true
	}
	// WAV ("RIFF....WAVE")
	if len(data) >= 12 && string(data[0:4]) == "RIFF" && string(data[8:12]) == "WAVE" {
		return true
	}
	// MP4 / M4A / 3GP ("....ftyp")
	if len(data) >= 8 && string(data[4:8]) == "ftyp" {
		return true
	}
	// WebM / Matroska (EBML 1A 45 DF A3)
	if data[0] == 0x1A && data[1] == 0x45 && data[2] == 0xDF && data[3] == 0xA3 {
		return true
	}
	// WMA / ASF (30 26 B2 75)
	if data[0] == 0x30 && data[1] == 0x26 && data[2] == 0xB2 && data[3] == 0x75 {
		return true
	}
	// AMR ("#!AMR")
	if len(data) >= 5 && string(data[0:5]) == "#!AMR" {
		return true
	}
	return false
}

func sha256Hex(data []byte) string {
	h := sha256.Sum256(data)
	return hex.EncodeToString(h[:])
}

func hmacSHA256(key []byte, data string) []byte {
	mac := hmac.New(sha256.New, key)
	mac.Write([]byte(data))
	return mac.Sum(nil)
}

func (c *Client) signRequest(req *http.Request, payloadHash string) {
	now := time.Now().UTC()
	amzDate := now.Format("20060102T150405Z")
	dateStamp := now.Format("20060102")
	region := "auto"
	service := "s3"

	req.Header.Set("x-amz-date", amzDate)
	req.Header.Set("x-amz-content-sha256", payloadHash)
	req.Header.Set("host", req.URL.Host)

	headerKeys := make([]string, 0, len(req.Header))
	canonHeadersMap := make(map[string]string, len(req.Header))
	for k, vals := range req.Header {
		lk := strings.ToLower(k)
		if lk == "host" || lk == "content-type" || lk == "range" || strings.HasPrefix(lk, "x-amz-") {
			headerKeys = append(headerKeys, lk)
			canonHeadersMap[lk] = strings.TrimSpace(strings.Join(vals, ","))
		}
	}
	sort.Strings(headerKeys)

	var canonHeaders strings.Builder
	for _, k := range headerKeys {
		canonHeaders.WriteString(k)
		canonHeaders.WriteByte(':')
		canonHeaders.WriteString(canonHeadersMap[k])
		canonHeaders.WriteByte('\n')
	}
	signedHeaders := strings.Join(headerKeys, ";")

	canonicalURI := req.URL.EscapedPath()
	if canonicalURI == "" {
		canonicalURI = "/"
	}
	canonicalReq := strings.Join([]string{
		req.Method,
		canonicalURI,
		req.URL.RawQuery,
		canonHeaders.String(),
		signedHeaders,
		payloadHash,
	}, "\n")

	scope := fmt.Sprintf("%s/%s/%s/aws4_request", dateStamp, region, service)
	stringToSign := strings.Join([]string{
		"AWS4-HMAC-SHA256",
		amzDate,
		scope,
		sha256Hex([]byte(canonicalReq)),
	}, "\n")

	kDate := hmacSHA256([]byte("AWS4"+c.cfg.R2SecretAccessKey), dateStamp)
	kRegion := hmacSHA256(kDate, region)
	kService := hmacSHA256(kRegion, service)
	kSigning := hmacSHA256(kService, "aws4_request")
	sig := hex.EncodeToString(hmacSHA256(kSigning, stringToSign))

	authHeader := fmt.Sprintf(
		"AWS4-HMAC-SHA256 Credential=%s/%s, SignedHeaders=%s, Signature=%s",
		c.cfg.R2AccessKeyID,
		scope,
		signedHeaders,
		sig,
	)
	req.Header.Set("Authorization", authHeader)
}

func (c *Client) objectURL(key string) (string, error) {
	base := strings.TrimRight(c.cfg.R2Endpoint, "/")
	u, err := url.Parse(base)
	if err != nil {
		return "", err
	}
	cleanKey := strings.TrimLeft(path.Clean("/"+key), "/")
	u.Path = "/" + url.PathEscape(c.cfg.R2BucketName) + "/" + cleanKey
	return u.String(), nil
}

func (c *Client) Put(ctx context.Context, key string, data []byte, contentType string) error {
	endpoint, err := c.objectURL(key)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPut, endpoint, bytes.NewReader(data))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", contentType)
	req.ContentLength = int64(len(data))
	c.signRequest(req, sha256Hex(data))

	res, err := c.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return fmt.Errorf("R2 PUT failed with HTTP %d", res.StatusCode)
	}
	return nil
}

func (c *Client) Get(ctx context.Context, key string, rangeHeader string) (*http.Response, error) {
	endpoint, err := c.objectURL(key)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, err
	}
	if rangeHeader != "" {
		req.Header.Set("Range", rangeHeader)
	}
	c.signRequest(req, "UNSIGNED-PAYLOAD")

	res, err := c.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	if res.StatusCode >= 400 {
		res.Body.Close()
		return nil, fmt.Errorf("R2 GET failed with HTTP %d", res.StatusCode)
	}
	return res, nil
}

func (c *Client) Delete(ctx context.Context, key string) error {
	endpoint, err := c.objectURL(key)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodDelete, endpoint, nil)
	if err != nil {
		return err
	}
	c.signRequest(req, "UNSIGNED-PAYLOAD")

	res, err := c.httpClient.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	if res.StatusCode >= 400 && res.StatusCode != http.StatusNotFound {
		return fmt.Errorf("R2 DELETE failed with HTTP %d", res.StatusCode)
	}
	return nil
}
