"use client";

import { Moon, Sun } from "lucide-react";
import { useThemeStore } from "@/store/useThemeStore";
import { useIsMounted } from "@/components/ui/syntra-primitives";

export default function ThemeToggle() {
  const mounted = useIsMounted();
  const storeMode = useThemeStore((s) => s.mode);
  const toggleMode = useThemeStore((s) => s.toggleMode);
  const mode = mounted ? storeMode : "dark";

  return (
    <button
      type="button"
      onClick={toggleMode}
      aria-label={mode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      title={mode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:size-8"
    >
      {mode === "dark" ? (
        <Sun className="size-4 text-primary" strokeWidth={1.8} aria-hidden />
      ) : (
        <Moon className="size-4" strokeWidth={1.8} aria-hidden />
      )}
    </button>
  );
}
