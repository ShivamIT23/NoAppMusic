package localmusic

import (
	"crypto/sha1"
	"encoding/hex"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"noappmusic/backend/internal/config"
)

const (
	maxScanDepth      = 5
	maxFilesPerFolder = 2000
)

var audioMIME = map[string]string{
	".mp3":  "audio/mpeg",
	".wav":  "audio/wav",
	".ogg":  "audio/ogg",
	".opus": "audio/opus",
	".m4a":  "audio/mp4",
	".m4b":  "audio/mp4",
	".flac": "audio/flac",
	".aac":  "audio/aac",
	".webm": "audio/webm",
	".wma":  "audio/x-ms-wma",
	".amr":  "audio/amr",
	".3gp":  "audio/3gpp",
}

var skipDirs = map[string]bool{
	"node_modules": true, ".git": true, "$recycle.bin": true,
	"system volume information": true, "windows": true,
	"program files": true, "program files (x86)": true,
	"appdata": true, ".thumbnails": true, ".cache": true,
}

type Track struct {
	ID           string `json:"id"`
	Title        string `json:"title"`
	ArtistName   string `json:"artistName"`
	AlbumName    string `json:"albumName"`
	FolderID     string `json:"folderId"`
	FolderName   string `json:"folderName"`
	Subfolder    string `json:"subfolder"`
	RelativePath string `json:"relativePath"`
	FileKey      string `json:"fileKey"`
	Size         int64  `json:"size"`
	StreamURL    string `json:"streamUrl"`
}

type Folder struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	DirPath     string   `json:"dirPath"`
	Tracks      []Track  `json:"tracks"`
	Subfolders  []string `json:"subfolders"`
	LastScanned int64    `json:"lastScanned"`
	Source      string   `json:"source"`
}

type Service struct {
	cfg      *config.Config
	mu       sync.RWMutex
	folders  map[string]*Folder
	trackMap map[string]string // trackID -> absolute disk path
}

func New(cfg *config.Config) *Service {
	return &Service{
		cfg:      cfg,
		folders:  make(map[string]*Folder),
		trackMap: make(map[string]string),
	}
}

func (s *Service) Enabled() bool {
	return s.cfg.EnableLocalDisk
}

func hashID(prefix, input string) string {
	sum := sha1.Sum([]byte(input))
	return prefix + "-" + hex.EncodeToString(sum[:])[:12]
}

func (s *Service) Status() map[string]any {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return map[string]any{
		"ok":              true,
		"serverMode":      s.Enabled(),
		"localDisk":       s.Enabled(),
		"folderCount":     len(s.folders),
		"trackCount":      len(s.trackMap),
		"supportsPickers": false,
		"backend":         "go",
	}
}

func (s *Service) ListFolders() []*Folder {
	s.mu.RLock()
	defer s.mu.RUnlock()
	out := make([]*Folder, 0, len(s.folders))
	for _, f := range s.folders {
		out = append(out, f)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	return out
}

func (s *Service) scanDir(dirPath string) (*Folder, map[string]string, error) {
	absRoot, err := filepath.Abs(dirPath)
	if err != nil {
		return nil, nil, err
	}
	info, err := os.Stat(absRoot)
	if err != nil || !info.IsDir() {
		return nil, nil, os.ErrNotExist
	}

	folderID := hashID("fld", strings.ToLower(absRoot))
	folderName := filepath.Base(absRoot)
	tracks := make([]Track, 0)
	localPaths := make(map[string]string)
	subSet := make(map[string]bool)

	_ = filepath.WalkDir(absRoot, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		rel, err := filepath.Rel(absRoot, p)
		if err != nil {
			return nil
		}
		depth := strings.Count(filepath.ToSlash(rel), "/")
		if d.IsDir() {
			if p != absRoot && (skipDirs[strings.ToLower(d.Name())] || depth >= maxScanDepth) {
				return filepath.SkipDir
			}
			return nil
		}
		if len(tracks) >= maxFilesPerFolder {
			return filepath.SkipAll
		}
		ext := strings.ToLower(filepath.Ext(d.Name()))
		if _, ok := audioMIME[ext]; !ok {
			return nil
		}
		fi, err := d.Info()
		if err != nil {
			return nil
		}
		normRel := filepath.ToSlash(rel)
		sub := "Root"
		if idx := strings.LastIndex(normRel, "/"); idx > 0 {
			sub = normRel[:idx]
		}
		subSet[sub] = true
		baseTitle := strings.TrimSuffix(d.Name(), filepath.Ext(d.Name()))
		tid := hashID("srv", strings.ToLower(p))
		tracks = append(tracks, Track{
			ID:           tid,
			Title:        strings.ReplaceAll(baseTitle, "_", " "),
			ArtistName:   "Local Artist",
			AlbumName:    folderName,
			FolderID:     folderID,
			FolderName:   folderName,
			Subfolder:    sub,
			RelativePath: normRel,
			FileKey:      normRel,
			Size:         fi.Size(),
			StreamURL:    "/api/stream/" + tid,
		})
		localPaths[tid] = p
		return nil
	})

	subs := make([]string, 0, len(subSet))
	for sf := range subSet {
		subs = append(subs, sf)
	}
	sort.Strings(subs)

	return &Folder{
		ID:          folderID,
		Name:        folderName,
		DirPath:     absRoot,
		Tracks:      tracks,
		Subfolders:  subs,
		LastScanned: time.Now().UnixMilli(),
		Source:      "server",
	}, localPaths, nil
}

func (s *Service) AddFolder(dirPath string) (*Folder, error) {
	f, paths, err := s.scanDir(dirPath)
	if err != nil {
		return nil, err
	}
	s.mu.Lock()
	s.folders[f.ID] = f
	for k, v := range paths {
		s.trackMap[k] = v
	}
	s.mu.Unlock()
	return f, nil
}

func (s *Service) RemoveFolder(id string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	f, ok := s.folders[id]
	if !ok {
		return false
	}
	for _, t := range f.Tracks {
		delete(s.trackMap, t.ID)
	}
	delete(s.folders, id)
	return true
}

func (s *Service) RescanFolder(id string) (*Folder, error) {
	s.mu.RLock()
	existing, ok := s.folders[id]
	s.mu.RUnlock()
	if !ok {
		return nil, os.ErrNotExist
	}
	return s.AddFolder(existing.DirPath)
}

func (s *Service) Browse(dir string) ([]map[string]any, string, error) {
	if strings.TrimSpace(dir) == "" {
		home, _ := os.UserHomeDir()
		dir = home
	}
	abs, err := filepath.Abs(dir)
	if err != nil {
		return nil, "", err
	}
	entries, err := os.ReadDir(abs)
	if err != nil {
		return nil, "", err
	}
	dirs := make([]map[string]any, 0)
	for _, e := range entries {
		if e.IsDir() && !skipDirs[strings.ToLower(e.Name())] {
			dirs = append(dirs, map[string]any{
				"name": e.Name(),
				"path": filepath.Join(abs, e.Name()),
			})
		}
	}
	return dirs, abs, nil
}

func (s *Service) StreamTrack(w http.ResponseWriter, r *http.Request, trackID string) bool {
	s.mu.RLock()
	p, ok := s.trackMap[trackID]
	s.mu.RUnlock()
	if !ok {
		return false
	}
	ext := strings.ToLower(filepath.Ext(p))
	mime, ok := audioMIME[ext]
	if !ok {
		return false
	}
	w.Header().Set("Content-Type", mime)
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Accept-Ranges", "bytes")
	http.ServeFile(w, r, p)
	return true
}
