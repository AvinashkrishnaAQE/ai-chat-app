"use client";

import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { ArrowRight, Loader2, Paperclip, Sparkles } from "lucide-react";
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
      <div className="mx-auto w-full max-w-[700px]">
        {fileInput}
        <div
          className={cn(
            "relative flex items-end gap-2 rounded-[28px] border border-border/90 bg-card/85 px-3 py-2 backdrop-blur-xl transition-all sm:gap-2.5 sm:px-3.5 sm:py-2.5",
            "shadow-[0_20px_50px_-20px_rgba(0,0,0,0.22),0_0_0_1px_rgb(255_122_47/0.08)] dark:bg-[#1a1815]/88 dark:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.82),0_0_36px_-18px_rgb(255_122_47/0.22)]",
            "focus-within:border-primary/60 focus-within:shadow-[0_24px_56px_-18px_rgb(255_122_47/0.24)]"
          )}
        >
          <span
            aria-hidden
            className="mb-1 flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/14 text-primary shadow-[0_0_18px_-4px_rgb(255_122_47/0.5)] sm:mb-0.5 sm:size-10"
          >
            <Sparkles className="size-4.5" strokeWidth={1.9} />
          </span>

          <textarea
            ref={textareaRef}
            rows={1}
            value={draftInput}
            onChange={(e) => setDraftInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={resolvedPlaceholder}
            aria-label="Message prompt"
            className="chat-scroll min-h-[42px] w-full flex-1 resize-none bg-transparent py-2.5 text-[16px] leading-snug text-foreground placeholder:text-muted-foreground/75 focus:outline-none sm:min-h-[44px] sm:py-2.5 sm:text-[15.5px]"
          />

          <div className="mb-0.5 flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach text or code file"
              title="Attach text or code file"
              className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Paperclip className="size-4.5" strokeWidth={1.85} aria-hidden />
            </button>

            <button
              type="button"
              onClick={submit}
              disabled={!canSend}
              aria-label={isBusy ? "Generating response" : "Send message"}
              className={cn(
                "inline-flex size-10 shrink-0 items-center justify-center rounded-full transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                canSend
                  ? "cursor-pointer bg-primary text-primary-foreground shadow-[0_8px_22px_-6px_rgb(255_122_47/0.75)] hover:opacity-95 active:scale-95"
                  : "cursor-not-allowed bg-primary/25 text-primary/70 dark:bg-primary/20 dark:text-primary/80"
              )}
            >
              {isBusy ? (
                <Loader2 className="size-4.5 animate-spin" aria-hidden />
              ) : (
                <ArrowRight className="size-4.5" strokeWidth={2.2} aria-hidden />
              )}
            </button>
          </div>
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
      <div className="overflow-hidden rounded-2xl border border-border bg-elevated/95 shadow-xs backdrop-blur-md transition-colors focus-within:border-primary/65">
        <textarea
          ref={textareaRef}
          rows={1}
          value={draftInput}
          onChange={(e) => setDraftInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={resolvedPlaceholder}
          aria-label="Message prompt"
          className="chat-scroll block w-full resize-none bg-transparent px-3.5 pt-3 pb-1.5 text-[16px] text-foreground placeholder:text-muted-foreground/75 focus:outline-none sm:px-4 sm:text-[14.5px]"
        />
        <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5">
          <div className="flex items-center gap-1.5">
            <ModelPicker />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach text or code file"
              title="Attach text or code file"
              className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:size-8"
            >
              <Paperclip className="size-4" strokeWidth={1.8} aria-hidden />
            </button>
          </div>

          <button
            type="button"
            onClick={submit}
            disabled={!canSend}
            aria-label={isBusy ? "Generating response" : "Send message"}
            className={cn(
              "inline-flex size-10 shrink-0 items-center justify-center rounded-full transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:size-9",
              canSend
                ? "cursor-pointer bg-primary text-primary-foreground shadow-[0_6px_16px_-6px_rgb(255_122_47/0.65)] hover:opacity-90"
                : "cursor-not-allowed bg-muted text-muted-foreground/60"
            )}
          >
            {isBusy ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <ArrowRight className="size-4" strokeWidth={2.2} aria-hidden />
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
