"use client";

import { useEffect } from "react";
import { DEFAULT_MODEL_ID, useChatStore } from "@/store/useChatStore";

export default function ModelPicker() {
  const availableModels = useChatStore((s) => s.availableModels);
  const selectedModel = useChatStore((s) => s.selectedModel);
  const loadModels = useChatStore((s) => s.loadModels);

  useEffect(() => {
    loadModels();
  }, [loadModels]);

  const currentLabel =
    availableModels.find((m) => m.id === selectedModel)?.label ??
    availableModels[0]?.label ??
    DEFAULT_MODEL_ID;

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground select-none">
      <span aria-hidden className="size-1.5 rounded-full bg-primary" />
      <span>{currentLabel}</span>
    </span>
  );
}
