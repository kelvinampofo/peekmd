package main

import (
	"crypto/rand"
	"embed"
	"errors"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"sync"
	"time"
)

//go:embed dist/index.html dist/assets dist/favicon.svg
var site embed.FS

func serve(source []byte, open func(string) error, timeout time.Duration) error {
	token := rand.Text()
	delivered := make(chan struct{})
	deliver := sync.OnceFunc(func() { close(delivered) })

	assets, err := fs.Sub(site, "dist")
	if err != nil {
		return err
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

		deliver()
	})

	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return err
	}

	server := http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second}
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
