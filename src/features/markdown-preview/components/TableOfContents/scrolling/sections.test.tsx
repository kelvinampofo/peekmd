import { collectSections } from "./sections";

describe("collectSections", () => {
  it("tracks the first element when a later element repeats a heading id", () => {
    const content = document.createElement("article");
    content.innerHTML = `
      <h2 id="footnote-label">Footnote label</h2>
      <section><h2 id="footnote-label">Footnotes</h2></section>
    `;
    const drawer = document.createElement("nav");
    drawer.innerHTML = `<li data-heading-id="footnote-label"></li>`;

    const [section] = collectSections(content, drawer, [
      { id: "footnote-label", text: "Footnote label", level: 2 },
    ]);

    expect(section?.heading.textContent).toBe("Footnote label");
  });
});
