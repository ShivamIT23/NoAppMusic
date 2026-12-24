package r2

import "testing"

func TestExtForAllowedMIME(t *testing.T) {
	if ext, ok := ExtForAllowedMIME("audio/mpeg"); !ok || ext != "mp3" {
		t.Fatalf("expected audio/mpeg -> mp3, got %q %v", ext, ok)
	}
	if _, ok := ExtForAllowedMIME("text/html"); ok {
		t.Fatal("expected text/html to be rejected")
	}
	if _, ok := ExtForAllowedMIME("image/svg+xml"); ok {
		t.Fatal("expected image/svg+xml to be rejected")
	}
}

func TestIsValidAudioBytes(t *testing.T) {
	cases := []struct {
		name string
		data []byte
		want bool
	}{
		{"mp3 id3", []byte{'I', 'D', '3', 0x04, 0x00, 0x00}, true},
		{"mp3 sync", []byte{0xFF, 0xFB, 0x90, 0x00}, true},
		{"flac", []byte{'f', 'L', 'a', 'C', 0x00}, true},
		{"ogg", []byte{'O', 'g', 'g', 'S', 0x00}, true},
		{"wav", []byte("RIFF\x24\x00\x00\x00WAVEfmt "), true},
		{"m4a ftyp", []byte{0x00, 0x00, 0x00, 0x20, 'f', 't', 'y', 'p', 'M', '4', 'A'}, true},
		{"webm", []byte{0x1A, 0x45, 0xDF, 0xA3, 0x01}, true},
		{"amr", []byte("#!AMR\n"), true},
		{"html xss", []byte("<!doctype html><script>alert(1)</script>"), false},
		{"svg xss", []byte("<svg onload=alert(1)></svg>"), false},
		{"too short", []byte("ID"), false},
		{"plain text", []byte("hello world not audio"), false},
	}
	for _, tc := range cases {
		if got := IsValidAudioBytes(tc.data); got != tc.want {
			t.Errorf("%s: got %v, want %v", tc.name, got, tc.want)
		}
	}
}
