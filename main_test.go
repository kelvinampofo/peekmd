package main

import (
	"os"
	"os/exec"
	"strings"
	"testing"
)

func TestViewerDecodesCLIFragment(t *testing.T) {
	source := "# 東京 🌍\n\n```fish\nprintf '#?&=%+/'\n```"
	url := fragment([]byte(source))

	// gzip encoders can produce different bytes for the same input
	const decode = `
  import { decodeMarkdown } from "./src/preview.ts";

  const { hash } = new URL(process.argv[1]);
  process.stdout.write(await decodeMarkdown(hash.slice("#md=".length)));
 `

	cmd := exec.Command("node", "--input-type=module", "-e", decode, url)
	output, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("viewer failed to decode the fragment: %v\n%s", err, output)
	}

	if string(output) != source {
		t.Fatalf("decoded %q, want %q", output, source)
	}
}

func TestRemoteControlErrorKeepsDocumentPrivate(t *testing.T) {
	dir := t.TempDir()
	script := []byte("#!/bin/sh\necho 'Turn on Remote Control' \"$@\" >&2\nexit 1\n")
	if err := os.WriteFile(dir+"/rex", script, 0700); err != nil {
		t.Fatal(err)
	}

	t.Setenv("PATH", dir)

	err := rexOpen("iPhone", viewer+"private")
	if err == nil || !strings.Contains(err.Error(), "Remote Control") {
		t.Fatalf("expected safe Remote Control guidance, got %v", err)
	}

	if strings.Contains(err.Error(), "private") {
		t.Fatal("diagnostic exposed the document")
	}
}
