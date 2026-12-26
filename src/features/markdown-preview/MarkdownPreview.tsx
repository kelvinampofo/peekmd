import { useRef, useState } from "react";
import { parseMarkdown } from "@tanstack/markdown";
import type { MarkdownDocument } from "@tanstack/markdown";
import { useFileDrop } from "./hooks/useFileDrop/useFileDrop";
import { usePullToClear } from "./hooks/usePullToClear/usePullToClear";
import { useShortcuts } from "./hooks/useShortcuts/useShortcuts";

import DocumentActions from "./components/DocumentActions/DocumentActions";
import DropTarget from "./components/DropTarget/DropTarget";
import EmptyState from "./components/EmptyState/EmptyState";
import Article from "./components/Article/Article";

import "./MarkdownPreview.css";

type FileReadState =
  | { status: "idle" }
  | { status: "reading" }
  | { status: "loaded"; document: MarkdownDocument }
  | { status: "error"; message: string };

export default function MarkdownPreview({
  initialState = { status: "idle" },
}: {
  initialState?: FileReadState;
}) {
  const [fileReadState, setFileReadState] = useState<FileReadState>(initialState);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileReadVersion = useRef(0);

  const { isDraggingOver, dropHandlers } = useFileDrop(handleFileOpen);

  const scrollRef = usePullToClear({
    enabled: fileReadState.status === "loaded",
    onClear: clearPreview,
  });

  useShortcuts({
    C: clearPreview,
    O: openFilePicker,
  });

  function openFilePicker() {
    fileInputRef.current?.click();
  }

  function clearPreview() {
    fileReadVersion.current += 1;
    scrollRef.current?.scrollTo({ top: 0, behavior: "instant" });
    setFileReadState({ status: "idle" });
  }

  async function readMarkdownFile(file: File) {
    fileReadVersion.current += 1;
    const readVersion = fileReadVersion.current;

    const fileName = file.name.toLowerCase();
    const isMarkdownFile = fileName.endsWith(".md") || fileName.endsWith(".markdown");

    if (!isMarkdownFile) {
      setFileReadState({
        status: "error",
        message: "Drop a Markdown (.md or .markdown) file.",
      });
      return;
    }

    setFileReadState({ status: "reading" });

    try {
      const source = await file.text();

      const document = parseMarkdown(source);

      if (readVersion === fileReadVersion.current) {
        setFileReadState({ status: "loaded", document });
      }
    } catch {
      if (readVersion === fileReadVersion.current) {
        setFileReadState({
          status: "error",
          message: "This file could not be read. Please try another one.",
        });
      }
    }
  }

  function handleFileOpen(file: File) {
    void readMarkdownFile(file);
  }

  return (
    <main className="workspace">
      <DropTarget
        ref={scrollRef}
        aria-label="Markdown preview"
        aria-busy={fileReadState.status === "reading"}
        isDraggingOver={isDraggingOver}
        isLoaded={fileReadState.status === "loaded"}
        {...dropHandlers}
      >
        {fileReadState.status === "loaded" ? (
          <>
            <Article document={fileReadState.document} scrollContainerRef={scrollRef} />
            <DocumentActions
              ref={fileInputRef}
              onClear={clearPreview}
              onFileSelect={handleFileOpen}
            />
          </>
        ) : (
          <EmptyState
            ref={fileInputRef}
            message={isDraggingOver ? "Drop to preview" : "Drop a Markdown file"}
            onFileSelect={handleFileOpen}
            state={isDraggingOver ? "dragover" : "idle"}
          />
        )}
        {fileReadState.status === "error" ? (
          <p className="document-window__status" role="alert">
            {fileReadState.message}
          </p>
        ) : null}
      </DropTarget>
    </main>
  );
}
