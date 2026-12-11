"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import { ArrowUp, Loader2 } from "lucide-react";
import { cn } from "cn";
import { useChatStore } from "@/store/useChatStore";
import ModelPicker from "./ModelPicker";

interface Props {
  variant?: "docked" | "landing";
  placeholder?: string;
}

export default function Composer({ variant = "docked", placeholder }: Props) {
  const draftInput = useChatStore((s) => s.draftInput);
  const setDraftInput = useChatStore((s) => s.setDraftInput);
  const sendMessage = useChatStore((s) => s.sendMessage);
  const startNewConversation = useChatStore((s) => s.startNewConversation);
  const isStreaming = useChatStore((s) => s.isStreaming);
  const startingConversation = useChatStore((s) => s.startingConversation);
  const activeConversationId = useChatStore((s) => s.activeConversationId);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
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

  const resolvedPlaceholder = placeholder ?? "Message MaDMinD...";

  return (
    <div
      className={cn(
        "mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-border bg-elevated transition-colors focus-within:border-primary/70",
        isLanding
          ? "shadow-[0_12px_32px_-16px_rgb(0_0_0/0.16)] dark:shadow-[0_16px_40px_-16px_rgb(0_0_0/0.65)]"
          : "shadow-xs"
      )}
    >
      <textarea
        ref={textareaRef}
        rows={1}
        value={draftInput}
        onChange={(e) => setDraftInput(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={resolvedPlaceholder}
        aria-label="Message prompt"
        className={cn(
          "chat-scroll block w-full resize-none bg-transparent px-3.5 text-foreground placeholder:text-muted-foreground/75 focus:outline-none sm:px-4",
          isLanding ? "pt-3.5 pb-2 text-[16px] sm:pt-4 sm:text-[15.5px]" : "pt-3 pb-1.5 text-[16px] sm:text-[14.5px]"
        )}
      />
      <div className="flex items-center justify-between gap-2 px-2.5 pb-2.5">
        <ModelPicker />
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
            <ArrowUp className="size-4" strokeWidth={2.2} aria-hidden />
          )}
        </button>
      </div>
    </div>
  );
}
