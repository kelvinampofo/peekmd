import { decodeMarkdown, isPreviewLink, readPreview } from "./preview";

it("leaves ordinary heading links alone", async () => {
  expect(await readPreview("#introduction")).toEqual({ status: "idle" });
});

it.each(["#md=", "#local="])("recognises the preview prefix %s", (prefix) => {
  expect(isPreviewLink(prefix)).toBe(true);
});

it.each(["", "%", "AAAA"])("rejects malformed Markdown %s", async (payload) => {
  await expect(decodeMarkdown(payload)).rejects.toThrow();
});

it("rejects invalid UTF-8 after decompression", async () => {
  const bytes = new Uint8Array([0xff]);
  const gzip = new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"));
  const compressed = new Uint8Array(await new Response(gzip).arrayBuffer());
  const payload = btoa(String.fromCharCode(...compressed))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

  await expect(decodeMarkdown(payload)).rejects.toThrow(TypeError);
});
