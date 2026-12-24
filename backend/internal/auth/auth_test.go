package auth

import (
	"encoding/hex"
	"strings"
	"testing"
)

func TestHashAndVerifyPassword(t *testing.T) {
	hash, salt := HashPassword("s3cr3t-passw0rd!")
	if !strings.HasPrefix(hash, "pbkdf2:210000:") {
		t.Fatalf("expected pbkdf2:210000: prefix, got %q", hash)
	}
	if !VerifyPassword("s3cr3t-passw0rd!", salt, hash) {
		t.Fatal("expected valid password to verify")
	}
	if VerifyPassword("wrong-password", salt, hash) {
		t.Fatal("expected wrong password to be rejected")
	}
}

func TestVerifyLegacy10kPasswordFormat(t *testing.T) {
	salt := []byte("0123456789abcdef")
	saltHex := hex.EncodeToString(salt)
	derived := pbkdf2SHA256([]byte("legacy-pass"), salt, legacyPBKDF2Iter, 32)
	legacyHash := "pbkdf2:" + hex.EncodeToString(derived)
	if !VerifyPassword("legacy-pass", saltHex, legacyHash) {
		t.Fatal("expected legacy pbkdf2 hash without explicit iter count to verify")
	}
	if VerifyPassword("bad-pass", saltHex, legacyHash) {
		t.Fatal("expected wrong password to fail against legacy hash")
	}
}

func TestVerifyRejectsUnknownHashFormat(t *testing.T) {
	if VerifyPassword("pass", "00112233", "rawhexhash") {
		t.Fatal("expected non-pbkdf2 hash to be rejected")
	}
	if VerifyPassword("pass", "00112233", "pbkdf2:999999999:abcd") {
		t.Fatal("expected out-of-range iteration count to be rejected")
	}
}
