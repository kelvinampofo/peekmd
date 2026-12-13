import { collectMarkdownHeadings } from "@tanstack/markdown/extensions/headings";
import type { MarkdownDocument } from "@tanstack/markdown";
import { Markdown } from "@tanstack/markdown/react";
import { useRef, type RefObject } from "react";
import TableOfContents from "../TableOfContents/TableOfContents";
import type { Heading } from "../TableOfContents/types/heading";

import "./Article.css";

interface ArticleProps {
  document: MarkdownDocument;
  scrollContainerRef: RefObject<HTMLElement | null>;
}

function isHeadingLevel(level: number): level is Heading["level"] {
  return Number.isInteger(level) && level >= 1 && level <= 6;
}

export default function Article({ document, scrollContainerRef }: ArticleProps) {
  const articleRef = useRef<HTMLElement>(null);
  const headings = collectMarkdownHeadings(document).flatMap((heading) =>
    isHeadingLevel(heading.level) && heading.text.trim() !== ""
      ? [{ id: heading.id, text: heading.text, level: heading.level }]
      : [],
  );

  return (
    <div className="markdown-preview-layout">
      <TableOfContents
        headings={headings}
        contentRootRef={articleRef}
        scrollRootRef={scrollContainerRef}
      />
      <article className="markdown-document" ref={articleRef}>
        <Markdown>{document}</Markdown>
      </article>
    </div>
  );
}
