package online

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

const (
	appName  = "NoAppMusic"
	cacheTTL = 5 * time.Minute
)

var audiusHosts = []string{"api.audius.co", "discoveryprovider.audius.co"}

type Track struct {
	ID             string  `json:"id"`
	ProviderID     string  `json:"providerId"`
	Provider       string  `json:"provider"`
	Title          string  `json:"title"`
	ArtistName     string  `json:"artistName"`
	ArtistVerified bool    `json:"artistVerified"`
	ArtistCover    string  `json:"artistCover"`
	AlbumName      string  `json:"albumName"`
	Duration       float64 `json:"duration"`
	Plays          float64 `json:"plays"`
	Genre          string  `json:"genre"`
	Cover          string  `json:"cover"`
	StreamURL      string  `json:"streamUrl"`
	FullLength     bool    `json:"fullLength"`
}

type cacheEntry struct {
	expiresAt time.Time
	tracks    []Track
}

type Service struct {
	client *http.Client
	mu     sync.RWMutex
	cache  map[string]cacheEntry
}

func New() *Service {
	return &Service{
		client: &http.Client{Timeout: 8 * time.Second},
		cache:  make(map[string]cacheEntry),
	}
}

func (s *Service) getCached(key string) ([]Track, bool) {
	s.mu.RLock()
	e, ok := s.cache[key]
	s.mu.RUnlock()
	if ok && time.Now().Before(e.expiresAt) {
		return e.tracks, true
	}
	return nil, false
}

func (s *Service) setCached(key string, tracks []Track) {
	s.mu.Lock()
	s.cache[key] = cacheEntry{expiresAt: time.Now().Add(cacheTTL), tracks: tracks}
	s.mu.Unlock()
}

func mapAudius(raw map[string]any) *Track {
	idVal := raw["id"]
	title, _ := raw["title"].(string)
	if idVal == nil || title == "" {
		return nil
	}
	id := fmt.Sprint(idVal)
	cover := ""
	if art, ok := raw["artwork"].(map[string]any); ok {
		for _, k := range []string{"480x480", "1000x1000", "150x150"} {
			if v, ok := art[k].(string); ok && v != "" {
				cover = v
				break
			}
		}
	}
	artistName := "Audius Artist"
	verified := false
	avatar := cover
	if u, ok := raw["user"].(map[string]any); ok {
		if n, ok := u["name"].(string); ok && n != "" {
			artistName = n
		} else if h, ok := u["handle"].(string); ok && h != "" {
			artistName = h
		}
		verified, _ = u["is_verified"].(bool)
		if pp, ok := u["profile_picture"].(map[string]any); ok {
			if v, ok := pp["480x480"].(string); ok && v != "" {
				avatar = v
			} else if v, ok := pp["150x150"].(string); ok && v != "" {
				avatar = v
			}
		}
	}
	album := "Audius Single"
	if m, ok := raw["mood"].(string); ok && m != "" {
		album = m
	} else if g, ok := raw["genre"].(string); ok && g != "" {
		album = g
	}
	genre := "Music"
	if g, ok := raw["genre"].(string); ok && g != "" {
		genre = g
	}
	dur, _ := raw["duration"].(float64)
	if dur <= 0 {
		dur = 180
	}
	plays, _ := raw["play_count"].(float64)
	return &Track{
		ID:             "aud-" + id,
		ProviderID:     id,
		Provider:       "audius",
		Title:          title,
		ArtistName:     artistName,
		ArtistVerified: verified,
		ArtistCover:    avatar,
		AlbumName:      album,
		Duration:       dur,
		Plays:          plays,
		Genre:          genre,
		Cover:          cover,
		StreamURL:      "/api/online/stream/audius/" + url.PathEscape(id),
		FullLength:     true,
	}
}

func (s *Service) fetchAudius(ctx context.Context, pathAndQuery string) ([]Track, error) {
	var lastErr error
	for _, host := range audiusHosts {
		sep := "?"
		if strings.Contains(pathAndQuery, "?") {
			sep = "&"
		}
		target := fmt.Sprintf("https://%s%s%sapp_name=%s", host, pathAndQuery, sep, appName)
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, target, nil)
		if err != nil {
			lastErr = err
			continue
		}
		req.Header.Set("Accept", "application/json")
		req.Header.Set("User-Agent", appName)
		res, err := s.client.Do(req)
		if err != nil {
			lastErr = err
			continue
		}
		var payload struct {
			Data []map[string]any `json:"data"`
		}
		err = json.NewDecoder(res.Body).Decode(&payload)
		res.Body.Close()
		if err != nil || res.StatusCode >= 400 {
			lastErr = fmt.Errorf("audius HTTP %d", res.StatusCode)
			continue
		}
		tracks := make([]Track, 0, len(payload.Data))
		for _, item := range payload.Data {
			if t := mapAudius(item); t != nil {
				tracks = append(tracks, *t)
			}
		}
		return tracks, nil
	}
	return nil, lastErr
}

func (s *Service) Trending(ctx context.Context, genre string) ([]Track, string, error) {
	key := "trending:" + strings.ToLower(strings.TrimSpace(genre))
	if cached, ok := s.getCached(key); ok {
		return cached, "audius", nil
	}
	q := "/v1/tracks/trending?time=week"
	if g := strings.TrimSpace(genre); g != "" && !strings.EqualFold(g, "all") {
		q += "&genre=" + url.QueryEscape(g)
	}
	tracks, err := s.fetchAudius(ctx, q)
	if err != nil {
		return []Track{}, "audius", err
	}
	s.setCached(key, tracks)
	return tracks, "audius", nil
}

func (s *Service) Search(ctx context.Context, query string) ([]Track, string, error) {
	q := strings.TrimSpace(query)
	if q == "" {
		return []Track{}, "audius", nil
	}
	key := "search:" + strings.ToLower(q)
	if cached, ok := s.getCached(key); ok {
		return cached, "audius", nil
	}
	tracks, err := s.fetchAudius(ctx, "/v1/tracks/search?query="+url.QueryEscape(q))
	if err != nil {
		return []Track{}, "audius", err
	}
	s.setCached(key, tracks)
	return tracks, "audius", nil
}

func (s *Service) StreamAudius(w http.ResponseWriter, r *http.Request, trackID string) {
	var lastErr error
	for _, host := range audiusHosts {
		target := fmt.Sprintf("https://%s/v1/tracks/%s/stream?app_name=%s", host, url.PathEscape(trackID), appName)
		req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, target, nil)
		if err != nil {
			lastErr = err
			continue
		}
		req.Header.Set("User-Agent", appName)
		if rng := r.Header.Get("Range"); rng != "" {
			req.Header.Set("Range", rng)
		}
		res, err := s.client.Do(req)
		if err != nil {
			lastErr = err
			continue
		}
		if res.StatusCode >= 400 {
			res.Body.Close()
			lastErr = fmt.Errorf("upstream HTTP %d", res.StatusCode)
			continue
		}
		for _, h := range []string{"Content-Type", "Content-Length", "Content-Range", "Accept-Ranges"} {
			if v := res.Header.Get(h); v != "" {
				w.Header().Set(h, v)
			}
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.WriteHeader(res.StatusCode)
		_, _ = io.Copy(w, res.Body)
		res.Body.Close()
		return
	}
	errMsg := "Failed to stream Audius track"
	if lastErr != nil {
		errMsg = lastErr.Error()
	}
	http.Error(w, errMsg, http.StatusBadGateway)
}

func (s *Service) FetchLyrics(ctx context.Context, title, artist string) (map[string]any, error) {
	u := fmt.Sprintf("https://lrclib.net/api/get?track_name=%s&artist_name=%s", url.QueryEscape(title), url.QueryEscape(artist))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", appName)
	res, err := s.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode == http.StatusNotFound {
		return nil, nil
	}
	if res.StatusCode >= 400 {
		return nil, fmt.Errorf("lrclib HTTP %d", res.StatusCode)
	}
	var out map[string]any
	if err := json.NewDecoder(res.Body).Decode(&out); err != nil {
		return nil, err
	}
	return out, nil
}
