import { parseMarkdown } from "@tanstack/markdown";

const markdownPrefix = "#md=";
const localPrefix = "#local=";

export function isPreviewLink(hash: string) {
  return hash.startsWith(markdownPrefix) || hash.startsWith(localPrefix);
}

export async function readPreview(hash: string) {
  if (!isPreviewLink(hash)) return { status: "idle" } as const;

  // remove the document or access token before any asynchronous work
  history.replaceState(history.state, "", location.pathname + location.search);

  const local = hash.startsWith(localPrefix);

  try {
    const source = local
      ? await readLocal(hash.slice(localPrefix.length))
      : await decodeMarkdown(hash.slice(markdownPrefix.length));

    return { status: "loaded", document: parseMarkdown(source) } as const;
  } catch {
    const message = local
      ? "Local preview unavailable. Run peekmd again."
      : "Invalid Markdown link. Reopen the document with peekmd.";

    return { status: "error", message } as const;
  }
}

export async function decodeMarkdown(payload: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(payload)) {
    throw new Error("Invalid base64url");
  }

  const binary = atob(payload.replaceAll("-", "+").replaceAll("_", "/"));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));

  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  const markdown = await new Response(stream).arrayBuffer();

  return new TextDecoder("utf-8", { fatal: true }).decode(markdown);
}

async function readLocal(token: string) {
  const loopback = ["localhost", "127.0.0.1"].includes(location.hostname);

  // Go's rand.Text guarantees at least 128 bits in base32
  if (!loopback || !/^[A-Z2-7]{26,}$/.test(token)) {
    throw new Error("Invalid local preview");
  }

  const response = await fetch("/" + token, { cache: "no-store", redirect: "error" });
  if (!response.ok) throw new Error("Preview expired");

  return response.text();
}
