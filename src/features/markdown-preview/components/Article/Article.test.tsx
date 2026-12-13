import { useRef } from "react";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";

import { requireElement } from "../../test/dom";
import { parseMarkdown } from "@tanstack/markdown";
import Article from "./Article";

function Preview({ source }: { source: string }) {
  const scrollContainerRef = useRef<HTMLElement>(null);

  return (
    <section ref={scrollContainerRef} aria-label="Preview scroller">
      <Article document={parseMarkdown(source)} scrollContainerRef={scrollContainerRef} />
    </section>
  );
}

describe("Article", () => {
  beforeEach(async () => {
    await page.viewport(1280, 800);
  });

  it("renders Markdown as an accessible document", async () => {
    const screen = await render(
      <Preview
        source={[
          "# Release notes",
          "",
          "This is **ready** with [details](https://example.com/notes).",
          "",
          "- Fast",
          "- Small",
          "",
          "> A useful quotation.",
        ].join("\n")}
      />,
    );

    const article = screen.getByRole("article");

    await expect.element(article).toBeVisible();
    await expect.element(article).toMatchAriaInlineSnapshot(`
      - article:
        - heading "Release notes" [level=1]
        - paragraph:
          - text: This is
          - strong: ready
          - text: with
          - link "details":
            - /url: https://example.com/notes
          - text: .
        - list:
          - listitem: Fast
          - listitem: Small
        - blockquote:
          - paragraph: A useful quotation.
    `);
  });

  it("lists every heading with its level and matching target", async () => {
    const screen = await render(
      <Preview source={"# One\n\n## Two\n\n### Three\n\n#### Four\n\n##### Five\n\n###### Six"} />,
    );

    const outline = screen.getByRole("navigation", { name: "Table of contents" }).element();
    const links = outline.querySelectorAll("a");

    expect(links).toHaveLength(6);
    expect(
      outline
        .closest(".table-of-contents-drawer")
        ?.querySelectorAll(".table-of-contents__scroll-thumb"),
    ).toHaveLength(1);
    links.forEach((link, index) => {
      const level = String(index + 1);

      const target = `#${link.textContent.toLowerCase()}`;

      expect(link.getAttribute("href")).toBe(target);
      expect(link.closest("li")?.dataset.level).toBe(level);
      expect(document.querySelector(target)).not.toBeNull();
    });
  });

  it("uses rendered text and duplicate-safe IDs for formatted headings", async () => {
    await render(<Preview source={"# **Release** `notes`!\n\n# **Release** `notes`!"} />);

    const links = document.querySelectorAll('.table-of-contents__link[href^="#release-notes"]');

    expect(links).toHaveLength(2);
    expect(links[0]?.textContent).toBe("Release notes!");
    expect(links[0]?.getAttribute("href")).toBe("#release-notes");
    expect(links[1]?.textContent).toBe("Release notes!");
    expect(links[1]?.getAttribute("href")).toBe("#release-notes-2");
    expect(document.getElementById("release-notes")).not.toBeNull();
    expect(document.getElementById("release-notes-2")).not.toBeNull();
  });

  it("links a heading whose text matches a duplicate's generated ID to itself", async () => {
    await render(<Preview source={"# A\n\n# A\n\n# A-2"} />);

    const links = Array.from(document.querySelectorAll(".table-of-contents__link"));
    const hrefs = links.map((link) => link.getAttribute("href"));

    expect(new Set(hrefs).size).toBe(3);
    expect(document.querySelector(hrefs[2] ?? "")?.textContent).toBe("A-2");
  });

  it("leaves headings without text out of the table of contents", async () => {
    await render(<Preview source={"# Start\n\n#\n\n##   \n\n## End"} />);

    const links = Array.from(document.querySelectorAll(".table-of-contents__link"));

    expect(links.map((link) => link.textContent)).toEqual(["Start", "End"]);
  });

  it("omits the table of contents when there are no headings", async () => {
    const screen = await render(<Preview source="Just a paragraph." />);

    await expect
      .element(screen.getByRole("navigation", { name: "Table of contents" }))
      .not.toBeInTheDocument();
  });

  it("wraps long fenced code instead of creating a horizontal scroller", async () => {
    await page.viewport(390, 844);
    await render(<Preview source={`\`\`\`ts\nconst value = "${"x".repeat(160)}";\n\`\`\``} />);

    const codeBlock = requireElement(document.querySelector("pre"), HTMLPreElement);

    expect(getComputedStyle(codeBlock).whiteSpace).toBe("pre-wrap");
    expect(getComputedStyle(codeBlock).overflowX).toBe("hidden");
    expect(codeBlock.scrollWidth).toBeLessThanOrEqual(codeBlock.clientWidth);
  });
  it("keeps the navigation control distinct from a matching Markdown heading", async () => {
    const screen = await render(<Preview source={"# Start\n\n## Table of contents navigation"} />);
    const heading = screen.getByRole("heading", { name: "Table of contents navigation" }).element();
    const navigation = screen.getByRole("navigation", { name: "Table of contents" }).element();
    const handle = screen.getByRole("button", {
      name: "Open table of contents",
      includeHidden: true,
    });

    expect(document.querySelectorAll('[id="table-of-contents-navigation"]')).toHaveLength(1);
    expect(document.getElementById("table-of-contents-navigation")).toBe(heading);
    expect(navigation.id).not.toBe(heading.id);
    await expect.element(handle).toHaveAttribute("aria-controls", navigation.id);

    await screen.getByRole("link", { name: "Table of contents navigation" }).click();

    expect(document.querySelector(":target")).toBe(heading);
  });
});
