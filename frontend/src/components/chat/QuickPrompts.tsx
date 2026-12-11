"use client";

import { Code2, GraduationCap, Lightbulb, PenLine } from "lucide-react";
import { useChatStore } from "@/store/useChatStore";

const PROMPTS = [
  { label: "Write", Icon: PenLine, text: "Help me write " },
  { label: "Learn", Icon: GraduationCap, text: "Explain " },
  { label: "Code", Icon: Code2, text: "Help me write code that " },
  { label: "Ideas", Icon: Lightbulb, text: "Give me ideas for " },
] as const;

export default function QuickPrompts() {
  const setDraftInput = useChatStore((s) => s.setDraftInput);

  return (
    <div className="mt-5 flex max-w-full flex-wrap items-center justify-center gap-2">
      {PROMPTS.map(({ label, Icon, text }) => (
        <button
          key={label}
          type="button"
          onClick={() => setDraftInput(text)}
          className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-[13px] font-medium text-foreground transition-colors hover:border-primary/60 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-9 sm:px-3.5 sm:py-1.5 sm:text-xs"
        >
          <Icon className="size-3.5 text-primary" strokeWidth={1.8} aria-hidden />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}
