package main

import (
	"bytes"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"io"
	"net/http"
	"os"
	"strings"
	"testing"
	"time"
)

func TestLargeDocumentUsesLoopback(t *testing.T) {
	data := make([]byte, 12000)
	rand.Read(data)
	source := []byte(base64.StdEncoding.EncodeToString(data))

	path := t.TempDir() + "/large.md"
	if err := os.WriteFile(path, source, 0600); err != nil {
		t.Fatal(err)
	}

	var base string
	err := run(path, false, func(url string) error {
		var token string
		base, token, _ = strings.Cut(url, "#local=")
		if !strings.HasPrefix(base, "http://localhost:") || token == "" {
			t.Fatal("expected forwarded preview")
		}

		page, html := get(t, base)
		if !bytes.Contains(html, []byte("/assets/")) || page.Header.Get("Referrer-Policy") != "no-referrer" {
			t.Fatal("missing viewer or referrer policy")
		}

		other, _ := get(t, base+"other.md")
		if other.StatusCode != http.StatusNotFound {
			t.Fatal("unexpected access to another document")
		}

		document, body := get(t, base+token)
		if !bytes.Equal(source, body) || document.Header.Get("Cache-Control") != "no-store" {
			t.Fatal("incorrect document or cache policy")
		}

		return nil
	})
	if err != nil {
		t.Fatal(err)
	}

	assertClosed(t, base)
}

func TestCleanupOnTimeoutOrOpenFailure(t *testing.T) {
	for _, test := range []struct {
		name    string
		openErr error
	}{
		{"timeout", nil},
		{"open failure", errors.New("open failed")},
	} {
		t.Run(test.name, func(t *testing.T) {
			var url string
			open := func(target string) error {
				url = target
				return test.openErr
			}

			err := serve(nil, open, time.Millisecond)
			if err == nil || url == "" {
				t.Fatal("expected an error after attempting to open the preview")
			}

			if test.openErr != nil && !errors.Is(err, test.openErr) {
				t.Fatalf("expected open failure, got %v", err)
			}

			assertClosed(t, url)
		})
	}
}

func get(t *testing.T, url string) (*http.Response, []byte) {
	t.Helper()

	response, err := http.Get(url)
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()

	body, err := io.ReadAll(response.Body)
	if err != nil {
		t.Fatal(err)
	}

	return response, body
}

func assertClosed(t *testing.T, url string) {
	t.Helper()

	if response, err := http.Get(url); err == nil {
		response.Body.Close()
		t.Fatal("server still running")
	}
}
