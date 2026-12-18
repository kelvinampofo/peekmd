package main

import (
	"crypto/rand"
	"embed"
	"errors"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"time"
)

//go:embed dist/index.html dist/assets dist/favicon.svg
var site embed.FS

func serve(source []byte, open func(string) error, timeout time.Duration) error {
	token := rand.Text()
	delivered := make(chan struct{}, 1)
	handler, err := previewHandler(source, token, delivered)
	if err != nil {
		return err
	}

	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return err
	}

	server := http.Server{Handler: handler, ReadHeaderTimeout: 5 * time.Second}
	defer server.Close()

	failed := make(chan error, 1)
	go func() { failed <- server.Serve(listener) }()

	port := listener.Addr().(*net.TCPAddr).Port
	if err := open(fmt.Sprintf("http://localhost:%d/#local=%s", port, token)); err != nil {
		return err
	}

	select {
	case err := <-failed:
		return err
	case <-time.After(timeout):
		return errors.New("preview timed out. Check Rex localhost forwarding and reopen the document")
	case <-delivered:
		// allow the browser to finish loading fonts
		time.Sleep(2 * time.Second)
		return nil
	}
}

func previewHandler(source []byte, token string, delivered chan<- struct{}) (http.Handler, error) {
	assets, err := fs.Sub(site, "dist")
	if err != nil {
		return nil, err
	}

	mux := http.NewServeMux()
	files := http.FileServerFS(assets)
	mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Referrer-Policy", "no-referrer")
		files.ServeHTTP(w, r)
	})

	mux.HandleFunc("GET /"+token, func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.Header().Set("X-Content-Type-Options", "nosniff")

		if _, err := w.Write(source); err != nil || r.Method == "HEAD" {
			return
		}

		// retries must not block once delivery has been signalled
		select {
		case delivered <- struct{}{}:
		default:
		}
	})

	return mux, nil
}
