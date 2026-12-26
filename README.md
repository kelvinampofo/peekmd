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

Enable **Settings → General → Remote Control** in Rex on your iPhone.

On the host, install Node.js (see `.nvmrc`) and Go 1.24 or later. From the repository root, run these commands in Fish.

```fish
npm ci
npm run build
mkdir -p ~/.local/bin ~/.agents/skills
go build -o ~/.local/bin/peekmd .
fish_add_path ~/.local/bin
ln -s "$PWD/skills/peekmd" ~/.agents/skills/peekmd
```

In Rex on your iPhone, open a file or pipe Markdown to PeekMD.

```fish
peekmd README.md
printf '# Hello\n' | peekmd
```

Or ask a coding agent, “Open that explanation in PeekMD on my iPhone”.

Use `peekmd --local README.md` to keep the text out of the URL and browser history. To reopen a preview after refreshing, run the command again.

## Credits

Ideas and help from Sam ([@SamFHarrison](https://github.com/SamFHarrison))
