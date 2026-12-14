"use client";

import { ClipboardList, Code2, Compass, FileText, Search } from "lucide-react";
import { useChatStore } from "@/store/useChatStore";

const PROMPTS = [
  { label: "Summarize", Icon: FileText, text: "Summarize the key points of:\n\n" },
  { label: "Test plan", Icon: ClipboardList, text: "Write a structured test plan for " },
  { label: "Explain code", Icon: Code2, text: "Explain how this code works step by step:\n\n" },
  { label: "Plan", Icon: Compass, text: "Create a clear step-by-step plan for " },
  { label: "Research", Icon: Search, text: "Compare the tradeoffs and best practices for " },
] as const;

/**
 * Compact pill-shaped prompt suggestions below the landing chat composer.
 */
export default function QuickPrompts() {
  const setDraftInput = useChatStore((s) => s.setDraftInput);

  return (
    <div className="mt-5 flex max-w-[700px] flex-wrap items-center justify-center gap-2 sm:mt-6 sm:gap-2.5">
      {PROMPTS.map(({ label, Icon, text }) => (
        <button
          key={label}
          type="button"
          onClick={() => setDraftInput(text)}
          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-border/80 bg-card/70 px-3.5 py-1.5 text-[13px] font-medium text-foreground/90 backdrop-blur-md transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:bg-elevated hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-9 sm:text-xs"
        >
          <Icon className="size-3.5 text-primary" strokeWidth={1.85} aria-hidden />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}
