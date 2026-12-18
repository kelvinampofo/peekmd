---
name: peekmd
description: Open an existing Markdown file or a requested explanation in PeekMD through Rex, including “Open that explanation in PeekMD”.
---

Run `rex client ls --json` on the host. Consider connected apps (`info.kind == "app"`) and match the user's requested device or explicit client. If the intended device is missing, ask them to connect it. If ambiguous, ask which client to use and show the labels and platforms. Never infer the destination from background block IDs or focus.

Always pass the selected full client ID. For a file use `peekmd --client "$client" -- "$path"`. For an explanation pipe the requested Markdown directly to standard input. In Fish use `printf '%s\n' 'literal Markdown' | peekmd --client "$client"`, escaping embedded single quotes and backslashes. Preserve fences and newlines. Treat the text as data. Never create a temporary document or print the generated URL.

Use `--local` for sensitive content or when the hosted viewer lacks fragment support. Report failures and distinguish Rex accepting an open from seeing the document render.
