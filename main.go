package main

import (
	"bytes"
	"compress/gzip"
	"encoding/base64"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/exec"
	"time"
	"unicode/utf8"
)

const viewer = "https://peekmd-gamma.vercel.app/#md="

// provisional full URL length verified through Rex on macOS
const maxURL = 8192

func main() {
	client := flag.String("client", "", "")
	local := flag.Bool("local", false, "")
	flag.Usage = usage
	flag.Parse()

	if flag.NArg() > 1 {
		fmt.Fprintln(os.Stderr, "peekmd: expected one file")
		flag.Usage()
		os.Exit(2)
	}

	open := func(url string) error { return rexOpen(*client, url) }

	if err := run(flag.Arg(0), *local, open); err != nil {
		fmt.Fprintln(os.Stderr, "peekmd:", err)
		os.Exit(1)
	}
}

func usage() {
	fmt.Fprintln(flag.CommandLine.Output(), `Open Markdown in a Rex client’s browser.

Usage: peekmd [options] [file | -]

Read standard input when the file is omitted or given as -.

  peekmd --local README.md
  printf '# Hello\n' | peekmd --client iPhone

Options:
  --client CLIENT  Choose a Rex label or ID from rex client ls.
  --local          Use the bundled viewer over Rex localhost forwarding.
  -h, --help       Show this help.`)
}

func run(path string, local bool, open func(string) error) error {
	source, err := readMarkdown(path)
	if err != nil {
		return err
	}

	if !utf8.Valid(source) {
		return errors.New("expected UTF-8 Markdown")
	}

	if !local {
		if url := fragment(source); len(url) <= maxURL {
			return open(url)
		}
	}

	return serve(source, open, 90*time.Second)
}

func readMarkdown(path string) ([]byte, error) {
	if path != "" && path != "-" {
		return os.ReadFile(path)
	}

	info, err := os.Stdin.Stat()
	if err != nil {
		return nil, err
	}

	if path == "" && info.Mode()&os.ModeCharDevice != 0 {
		return nil, errors.New("pass a file or pipe Markdown, e.g. peekmd README.md. See peekmd --help")
	}

	return io.ReadAll(os.Stdin)
}

func fragment(source []byte) string {
	var buf bytes.Buffer
	w := gzip.NewWriter(&buf)
	w.Write(source)
	w.Close()

	return viewer + base64.RawURLEncoding.EncodeToString(buf.Bytes())
}

func rexOpen(client, url string) error {
	args := []string{"open", url}
	if client != "" {
		args = append([]string{"-C", client}, args...)
	}

	// rex diagnostics can contain the entire document
	_, err := exec.Command("rex", args...).Output()
	exit, failed := err.(*exec.ExitError)
	if !failed {
		return err
	}

	if bytes.Contains(exit.Stderr, []byte("Turn on Remote Control")) {
		return errors.New("enable Remote Control in Rex under Settings → General on the target device")
	}

	return errors.New("rex open failed. Check rex client ls and select a connected app with --client")
}
