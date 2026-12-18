# peekmd

A tiny Markdown previewer. Drop in a file and start reading.

The browser renders files locally. Remote images and links may still make network requests.

## Demo

https://github.com/user-attachments/assets/5a49ec15-fe8f-46f2-b85a-9b1d12d4183e

## Run locally

```sh
npm install
npm run dev
```

## Open from Rex on iPhone

On the host, install the Node version in `.nvmrc`, Go 1.24 or later and Rex with `rex open`. Enable Remote Control on the intended Rex client. From the checkout in Fish, build the viewer before compiling the CLI because Go embeds the production assets.

```fish
npm ci
npm run build
mkdir -p ~/.local/bin ~/.agents/skills
go build -o ~/.local/bin/peekmd .
fish_add_path ~/.local/bin
ln -s "$PWD/skills/peekmd" ~/.agents/skills/peekmd
```

Run these commands in a Rex terminal after deploying the viewer to [PeekMD](https://peekmd-gamma.vercel.app/). Until then, add `--local` before the file name or after the command when piping.

```fish
peekmd README.md
printf '# Why the build failed\n\nThe lockfile is stale.\n' | peekmd
rex client ls
peekmd --client 'My iPhone' --local README.md
```

Replace the example label with your phone's label or full ID. Rex honours `--client` and `REX_CLIENT` before trying the terminal owner, focused block and sole connected app. With several clients, set `set -gx REX_CLIENT 'My iPhone'` in the phone's Fish session to pin the destination.

In a new Codex session, say “Open that explanation in PeekMD on my iPhone”. The skill checks connected apps, asks when ambiguous and passes the full ID. It pipes explanations directly to the CLI. Background processes can inherit another terminal's block ID.

### Transport and privacy

The CLI compresses UTF-8 Markdown with gzip and encodes it as unpadded base64url after `https://peekmd-gamma.vercel.app/#md=`. The HTTP request omits the fragment. The viewer removes it from the current history entry before decoding. Refresh returns to the file picker. Compression provides no secrecy. Browser history or sync, process arguments, Rex and scripts on the viewer origin can see the original URL. The CLI suppresses Rex output to keep URLs out of diagnostics.

The provisional limit is 8,192 characters for the complete encoded URL. A synthetic URL of that length survived Rex 1.0.1 on macOS with an exact fragment check through localhost forwarding. The iPhone limit still needs confirmation.

For longer URLs or `--local`, Rex forwards a loopback server on a random port. It serves the bundled app and one in-memory document behind a random token. The document response disables caching. The CLI waits for the fetch and stops the server two seconds later, on open failure or after a 90-second wait. Refresh after shutdown fails. Run the command again to reopen. Remote images and links can still contact other sites.

Run `npm run verify` followed by `go test .` to check both parts. Rebuild the CLI after changing the bundled viewer.

## Credits

Ideas and help from Sam ([@SamFHarrison](https://github.com/SamFHarrison))
