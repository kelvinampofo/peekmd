import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

// declare layer order before components register their styles
import "./styles/system.css";

import { isPreviewLink, readPreview } from "./preview";
import MarkdownPreview from "./features/markdown-preview/MarkdownPreview";

const root = document.getElementById("root");

if (!root) {
  throw new Error("No root element found");
}

const app = createRoot(root);
let version = 0;

async function openPreview() {
  const current = ++version;
  const initialState = await readPreview(location.hash);

  // a newer link may have opened while this one was loading
  if (current !== version) return;

  app.render(
    <StrictMode>
      <MarkdownPreview key={current} initialState={initialState} />
    </StrictMode>,
  );
}

window.addEventListener("hashchange", () => {
  if (isPreviewLink(location.hash)) void openPreview();
});

void openPreview();
