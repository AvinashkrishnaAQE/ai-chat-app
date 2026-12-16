"use client";

import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { ArrowUp, Loader2, Plus } from "lucide-react";
import { cn } from "cn";
import { useChatStore } from "@/store/useChatStore";
import ModelPicker from "./ModelPicker";

interface Props {
  variant?: "docked" | "landing";
  placeholder?: string;
}

const MAX_ATTACHMENT_BYTES = 100_000;

export default function Composer({ variant = "docked", placeholder }: Props) {
  const draftInput = useChatStore((s) => s.draftInput);
  const setDraftInput = useChatStore((s) => s.setDraftInput);
  const sendMessage = useChatStore((s) => s.sendMessage);
  const startNewConversation = useChatStore((s) => s.startNewConversation);
  const isStreaming = useChatStore((s) => s.isStreaming);
  const startingConversation = useChatStore((s) => s.startingConversation);
  const activeConversationId = useChatStore((s) => s.activeConversationId);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [attachNotice, setAttachNotice] = useState<string | null>(null);

  const isLanding = variant === "landing";
  const isBusy = isStreaming || startingConversation;
  const canSend = draftInput.trim().length > 0 && !isBusy;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const maxHeight = Math.min(168, Math.max(96, Math.round(window.innerHeight * 0.28)));
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
  }, [draftInput]);

  useEffect(() => {
    if (!isLanding || typeof window === "undefined") return;
    if (window.matchMedia("(pointer: fine)").matches && window.innerWidth >= 768) {
      textareaRef.current?.focus();
    }
  }, [isLanding]);

  const submit = () => {
    if (!canSend) return;
    setAttachNotice(null);
    const content = draftInput.trim();
    if (!activeConversationId) {
      void startNewConversation(content);
    } else {
      void sendMessage(content);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size > MAX_ATTACHMENT_BYTES) {
      setAttachNotice("Please select a text or code file under 100 KB.");
      return;
    }

    try {
      const text = await file.text();
      if (text.includes("\u0000")) {
        setAttachNotice("Only text and code files can be attached to the prompt.");
        return;
      }
      const snippet = `\`\`\`${file.name}\n${text.trimEnd()}\n\`\`\``;
      const next = draftInput.trim() ? `${draftInput.trimEnd()}\n\n${snippet}` : snippet;
      setDraftInput(next);
      setAttachNotice(`Attached ${file.name}`);
      textareaRef.current?.focus();
      window.setTimeout(() => setAttachNotice(null), 2400);
    } catch {
      setAttachNotice("Could not read the selected file.");
    }
  };

  const resolvedPlaceholder = placeholder ?? "Ask anything...";

  const fileInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept=".txt,.md,.csv,.json,.js,.jsx,.ts,.tsx,.py,.yaml,.yml,.xml,.html,.css,.sql,.log"
      onChange={(e) => void handleFileChange(e)}
      className="sr-only"
      aria-label="Attach text or code file"
    />
  );

  if (isLanding) {
    return (
      <div className="mx-auto w-full max-w-[720px]">
        {fileInput}
        <div
          className={cn(
            "relative flex items-end gap-2 rounded-[28px] border border-border/80 bg-elevated px-2.5 py-1.5 transition-colors sm:px-3 sm:py-1.5",
            "focus-within:border-ring"
          )}
        >
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach text or code file"
            title="Attach text or code file"
            className="mb-0.5 inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Plus className="size-4.5" strokeWidth={1.9} aria-hidden />
          </button>

          <textarea
            ref={textareaRef}
            rows={1}
            value={draftInput}
            onChange={(e) => setDraftInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={resolvedPlaceholder}
            aria-label="Message prompt"
            className="chat-scroll min-h-[38px] w-full flex-1 resize-none bg-transparent py-2 text-[15px] leading-snug text-foreground placeholder:text-muted-foreground focus:outline-none"
          />

          <button
            type="button"
            onClick={submit}
            disabled={!canSend}
            aria-label={isBusy ? "Generating response" : "Send message"}
            className={cn(
              "mb-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              canSend
                ? "cursor-pointer bg-[#2f6feb] text-white hover:bg-[#3b7bf5] active:scale-95"
                : "cursor-not-allowed bg-[#2f6feb]/70 text-white/80"
            )}
          >
            {isBusy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <ArrowUp className="size-4" strokeWidth={2.2} aria-hidden />
            )}
          </button>
        </div>

        {attachNotice ? (
          <p role="status" className="mt-2 text-center text-xs text-muted-foreground">
            {attachNotice}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      {fileInput}
      <div className="overflow-hidden rounded-[26px] border border-border bg-elevated transition-colors focus-within:border-ring">
        <textarea
          ref={textareaRef}
          rows={1}
          value={draftInput}
          onChange={(e) => setDraftInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={resolvedPlaceholder}
          aria-label="Message prompt"
          className="chat-scroll block w-full resize-none bg-transparent px-4 pt-3 pb-1.5 text-[15px] text-foreground placeholder:text-muted-foreground focus:outline-none"
        />
        <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach text or code file"
              title="Attach text or code file"
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Plus className="size-4" strokeWidth={1.9} aria-hidden />
            </button>
            <ModelPicker />
          </div>

          <button
            type="button"
            onClick={submit}
            disabled={!canSend}
            aria-label={isBusy ? "Generating response" : "Send message"}
            className={cn(
              "inline-flex size-9 shrink-0 items-center justify-center rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:size-8",
              canSend
                ? "cursor-pointer bg-[#2f6feb] text-white hover:bg-[#3b7bf5]"
                : "cursor-not-allowed bg-accent text-muted-foreground/60"
            )}
          >
            {isBusy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <ArrowUp className="size-4" strokeWidth={2.2} aria-hidden />
            )}
          </button>
        </div>
      </div>

      {attachNotice ? (
        <p role="status" className="mt-1.5 px-1 text-xs text-muted-foreground">
          {attachNotice}
        </p>
      ) : null}
    </div>
  );
}
