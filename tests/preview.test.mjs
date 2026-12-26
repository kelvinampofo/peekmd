import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { gzipSync } from "node:zlib";

import { webkit } from "playwright";

test("the bundled reader preserves spacing at phone width", async (t) => {
  const browser = await webkit.launch();
  t.after(() => browser.close());

  const page = await browser.newPage({
    viewport: { width: 402, height: 874 },
    isMobile: true,
    colorScheme: "dark",
  });

  await page.route("https://peekmd.test/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({ path: path === "/" ? "dist/index.html" : "dist" + path });
  });

  const source = await readFile("README.md");
  const payload = gzipSync(source).toString("base64url");
  await page.goto("https://peekmd.test/#md=" + payload);

  const article = page.getByRole("article");
  await article.waitFor();

  const bounds = await article.boundingBox();
  assert.ok(bounds.x > 0 && bounds.x + bounds.width < 402, "missing page gutters");

  const paragraph = article.locator("p").first();
  const code = article.locator("pre").first();
  assert.ok(
    await paragraph.evaluate((p) => parseFloat(getComputedStyle(p).marginTop) > 0),
    "missing paragraph margin",
  );
  assert.ok(
    await code.evaluate((pre) => parseFloat(getComputedStyle(pre).paddingLeft) > 0),
    "missing code padding",
  );
});
