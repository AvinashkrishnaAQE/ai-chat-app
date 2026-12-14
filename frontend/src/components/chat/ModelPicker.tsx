"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "cn";
import { DEFAULT_MODEL_ID, useChatStore } from "@/store/useChatStore";

interface ModelPickerProps {
  className?: string;
  align?: "left" | "right";
  direction?: "up" | "down";
}

/**
 * Interactive model selector backed by the live `/chats/models` catalog.
 */
export default function ModelPicker({
  className,
  align = "left",
  direction = "up",
}: ModelPickerProps) {
  const availableModels = useChatStore((s) => s.availableModels);
  const selectedModel = useChatStore((s) => s.selectedModel);
  const setSelectedModel = useChatStore((s) => s.setSelectedModel);
  const loadModels = useChatStore((s) => s.loadModels);

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void loadModels();
  }, [loadModels]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const currentLabel =
    availableModels.find((m) => m.id === selectedModel)?.label ??
    availableModels[0]?.label ??
    DEFAULT_MODEL_ID;

  const canChoose = availableModels.length > 1;

  return (
    <div ref={rootRef} className={cn("relative inline-flex", className)}>
      <button
        type="button"
        onClick={() => canChoose && setOpen((v) => !v)}
        aria-haspopup={canChoose ? "listbox" : undefined}
        aria-expanded={canChoose ? open : undefined}
        aria-label={`Selected model: ${currentLabel}`}
        className={cn(
          "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-xs font-medium text-muted-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-8",
          canChoose
            ? "cursor-pointer hover:border-primary/45 hover:bg-elevated hover:text-foreground"
            : "cursor-default select-none"
        )}
      >
        <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" />
        <span className="max-w-[140px] truncate sm:max-w-[180px]">{currentLabel}</span>
        {canChoose ? (
          <ChevronDown
            className={cn("size-3.5 shrink-0 transition-transform duration-150", open && "rotate-180")}
            aria-hidden
          />
        ) : null}
      </button>

      {open && canChoose ? (
        <ul
          role="listbox"
          aria-label="Available models"
          className={cn(
            "absolute z-50 min-w-[210px] rounded-2xl border border-border bg-card/95 p-1.5 shadow-[0_18px_40px_-14px_rgba(0,0,0,0.45)] backdrop-blur-xl",
            direction === "up" ? "bottom-full mb-2" : "top-full mt-2",
            align === "right" ? "right-0" : "left-0"
          )}
        >
          {availableModels.map((model) => {
            const selected = model.id === selectedModel;
            return (
              <li key={model.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    setSelectedModel(model.id);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors sm:min-h-8",
                    selected
                      ? "bg-primary/14 font-medium text-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <span className="truncate">{model.label}</span>
                  {selected ? <Check className="size-3.5 shrink-0 text-primary" aria-hidden /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
