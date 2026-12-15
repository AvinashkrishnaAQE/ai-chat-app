"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, Check, ChevronDown, Loader2, Menu, Pencil, Pin, Plus, Sparkles, X } from "lucide-react";
import { cn } from "cn";
import { useChatStore } from "@/store/useChatStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useSidebarDrawer } from "@/components/sidebar/SidebarContext";
import { SyntraMark, useIsMounted } from "@/components/ui/syntra-primitives";
import ThemeToggle from "@/components/common/ThemeToggle";
import MessageList from "./MessageList";
import Composer from "./Composer";
import ModelPicker from "./ModelPicker";
import QuickPrompts from "./QuickPrompts";

function getGreetingPrefix(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function getFirstName(fullName?: string | null, email?: string | null): string {
  const name = fullName?.trim();
  if (name) {
    return name.split(/\s+/)[0] || name;
  }
  const local = email?.split("@")[0]?.trim();
  if (local) {
    const firstPart = local.split(/[._-]/)[0];
    return firstPart ? firstPart.charAt(0).toUpperCase() + firstPart.slice(1) : local;
  }
  return "there";
}

function ChatHorizonBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Subtle central orange-amber aura behind the welcome hero */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 68% 48% at 50% 42%, rgb(255 122 47 / 0.10) 0%, rgb(255 122 47 / 0.025) 48%, transparent 78%)",
        }}
      />

      {/* Flowing horizon waves near the bottom in MaDMinD black & orange */}
      <svg
        viewBox="0 0 1440 420"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 h-[38%] w-full opacity-95 dark:opacity-100"
      >
        <defs>
          <linearGradient id="md-wave-glow" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FF7A2F" stopOpacity="0.06" />
            <stop offset="35%" stopColor="#FF7A2F" stopOpacity="0.22" />
            <stop offset="65%" stopColor="#FFA05C" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#FF7A2F" stopOpacity="0.05" />
          </linearGradient>
          <linearGradient id="md-wave-deep" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FF7A2F" stopOpacity="0.16" />
            <stop offset="55%" stopColor="#FF7A2F" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#131210" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0 245 C 280 155, 520 295, 810 215 C 1070 142, 1260 225, 1440 175 L 1440 420 L 0 420 Z"
          fill="url(#md-wave-deep)"
        />
        <path
          d="M0 285 C 320 210, 610 330, 930 250 C 1140 198, 1300 265, 1440 232 L 1440 420 L 0 420 Z"
          fill="url(#md-wave-glow)"
        />
        <path
          d="M0 245 C 280 155, 520 295, 810 215 C 1070 142, 1260 225, 1440 175"
          fill="none"
          stroke="#FF7A2F"
          strokeOpacity="0.22"
          strokeWidth="1.4"
        />
        <path
          d="M0 285 C 320 210, 610 330, 930 250 C 1140 198, 1300 265, 1440 232"
          fill="none"
          stroke="#FFA974"
          strokeOpacity="0.18"
          strokeWidth="1"
        />
      </svg>

      {/* Soft bottom vignette */}
      <div
        className="absolute inset-x-0 bottom-0 h-28"
        style={{
          background:
            "linear-gradient(to top, var(--background) 8%, transparent 100%)",
        }}
      />
    </div>
  );
}

function HeaderTitleEditor({
  conversationId,
  title,
  canRename,
  onRename,
  onError,
}: {
  conversationId: string;
  title: string;
  canRename: boolean;
  onRename: (id: string, nextTitle: string) => Promise<void>;
  onError: (message: string | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const startEdit = () => {
    if (!canRename) return;
    onError(null);
    setDraft(title);
    setEditing(true);
  };

  const cancelEdit = () => {
    if (saving) return;
    setEditing(false);
    setDraft(title);
    onError(null);
  };

  const submitEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (trimmed === title) {
      setEditing(false);
      return;
    }

    setSaving(true);
    onError(null);
    try {
      await onRename(conversationId, trimmed);
      setEditing(false);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to rename chat.");
    } finally {
      setSaving(false);
    }
  };

  if (editing) {
    return (
      <form
        onSubmit={(e) => void submitEdit(e)}
        className="flex min-w-0 flex-1 items-center gap-1 rounded-lg border border-primary/50 bg-elevated px-2 py-1 sm:max-w-sm"
      >
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              cancelEdit();
            }
          }}
          maxLength={255}
          disabled={saving}
          aria-label="Edit conversation title"
          className="min-w-0 flex-1 bg-transparent text-xs font-medium text-foreground focus:outline-none"
        />
        <button
          type="submit"
          disabled={!draft.trim() || saving}
          aria-label="Save conversation title"
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-primary hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
        >
          {saving ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
          ) : (
            <Check className="size-3.5" aria-hidden />
          )}
        </button>
        <button
          type="button"
          onClick={cancelEdit}
          disabled={saving}
          aria-label="Cancel renaming conversation"
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-45"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </form>
    );
  }

  return (
    <div className="group flex min-w-0 items-center gap-1.5">
      <span
        onDoubleClick={startEdit}
        className="truncate font-medium tracking-wide text-foreground uppercase"
      >
        {title}
      </span>
      {canRename ? (
        <button
          type="button"
          onClick={startEdit}
          aria-label="Rename chat"
          title="Rename chat"
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground opacity-100 transition-opacity hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:opacity-0 md:group-hover:opacity-100 pointer-coarse:opacity-100"
        >
          <Pencil className="size-3" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

export default function ChatWindow() {
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const conversations = useChatStore((s) => s.conversations);
  const messagesByConversation = useChatStore((s) => s.messagesByConversation);
  const loadingMessages = useChatStore((s) => s.loadingMessages);
  const streamingContent = useChatStore((s) => s.streamingContent);
  const isStreaming = useChatStore((s) => s.isStreaming);
  const connectionError = useChatStore((s) => s.connectionError);
  const selectedModel = useChatStore((s) => s.selectedModel);
  const availableModels = useChatStore((s) => s.availableModels);
  const clearActiveConversation = useChatStore((s) => s.clearActiveConversation);
  const renameConversation = useChatStore((s) => s.renameConversation);
  const pinConversation = useChatStore((s) => s.pinConversation);
  const [headerRenameError, setHeaderRenameError] = useState<string | null>(null);
  const [togglingPin, setTogglingPin] = useState(false);

  const mounted = useIsMounted();
  const user = useAuthStore((s) => s.user);
  const { open: openSidebar } = useSidebarDrawer();

  const userInitial = (user?.full_name?.trim()[0] ?? user?.email?.[0] ?? "M").toUpperCase();

  if (!activeConversationId) {
    const greeting = mounted ? getGreetingPrefix() : "Welcome";
    const firstName = getFirstName(user?.full_name, user?.email);

    return (
      <div className="relative isolate flex h-dvh min-w-0 flex-1 flex-col overflow-hidden bg-background text-foreground">
        <ChatHorizonBackdrop />

        {/* Top Bar */}
        <header className="relative z-10 flex items-center justify-between gap-3 px-3 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] sm:px-6 sm:py-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openSidebar}
              aria-label="Open sidebar"
              className="inline-flex size-10 cursor-pointer items-center justify-center rounded-xl border border-border bg-card/80 text-foreground backdrop-blur-md transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:hidden"
            >
              <Menu className="size-4.5" aria-hidden />
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <ModelPicker align="right" direction="down" />
            <div className="inline-flex rounded-full border border-border/70 bg-card/70 p-0.5 backdrop-blur-md">
              <ThemeToggle />
            </div>
            <span
              title={user?.full_name || user?.email || "Account"}
              className="hidden size-9 items-center justify-center rounded-full border border-primary/30 bg-primary/15 text-xs font-semibold text-primary sm:inline-flex"
            >
              {userInitial}
            </span>
          </div>
        </header>

        {/* Central Welcome Hero + Pill Composer */}
        <main className="chat-scroll relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-6 sm:px-6">
          <div className="mb-6 flex max-w-2xl flex-col items-center text-center sm:mb-8">
            <span
              aria-hidden
              className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl border border-primary/25 bg-primary/12 shadow-[0_12px_32px_-10px_rgb(255_122_47/0.55)]"
            >
              <SyntraMark className="size-6.5" />
            </span>

            <h1 className="text-[clamp(1.75rem,1.25rem+2.2vw,2.75rem)] leading-[1.12] font-medium tracking-[-0.035em] text-foreground">
              {greeting},{" "}
              <span className="font-semibold text-primary">{firstName}!</span>
            </h1>

            <p className="mt-2.5 max-w-[34rem] text-[14.5px] leading-relaxed text-muted-foreground sm:text-[15.5px]">
              Ask anything, explore ideas, or get things done with MaDMinD.
            </p>
          </div>

          <div className="w-full max-w-[700px]">
            {connectionError ? (
              <div
                role="alert"
                className="mb-4 flex items-center gap-2 rounded-2xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm text-foreground backdrop-blur-md"
              >
                <AlertCircle className="size-4 shrink-0 text-primary" aria-hidden />
                <span>{connectionError}</span>
              </div>
            ) : null}
            <Composer variant="landing" placeholder="Ask anything..." />
          </div>

          <QuickPrompts />
        </main>

        {/* Bottom Attribution */}
        <footer className="relative z-10 flex flex-col items-center gap-1 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <ChevronDown className="size-3.5 text-muted-foreground/60" aria-hidden />
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground/90">
            <Sparkles className="size-3 text-primary" aria-hidden />
            <span>Powered by MaDMinD AI</span>
          </p>
        </footer>
      </div>
    );
  }

  const messages = messagesByConversation[activeConversationId];
  const activeConversation = conversations.find((c) => c.id === activeConversationId);
  const activeModelId = activeConversation?.model ?? selectedModel;
  const activeModelLabel =
    availableModels.find((m) => m.id === activeModelId)?.label ?? activeModelId;
  const headerTitle = activeConversation?.title ?? "New conversation";
  const canRenameActive = Boolean(
    activeConversation && !activeConversationId.startsWith("pending-")
  );

  const handleHeaderPinToggle = async () => {
    if (!activeConversation || !canRenameActive || togglingPin) return;
    setTogglingPin(true);
    setHeaderRenameError(null);
    try {
      await pinConversation(activeConversation.id, !activeConversation.is_pinned);
    } catch (err) {
      setHeaderRenameError(
        err instanceof Error ? err.message : "Failed to update pin state."
      );
    } finally {
      setTogglingPin(false);
    }
  };

  return (
    <div className="relative isolate flex h-dvh min-w-0 flex-1 flex-col bg-background text-foreground">
      {/* Subtle top ambient glow in active thread */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-48"
        style={{
          background:
            "radial-gradient(ellipse 60% 100% at 50% 0%, rgb(255 122 47 / 0.06) 0%, transparent 100%)",
        }}
      />

      {/* Thread header bar */}
      <header className="flex items-center justify-between gap-2.5 border-b border-border/80 bg-card/80 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-md sm:gap-3 sm:px-5 sm:py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={openSidebar}
            aria-label="Open sidebar"
            className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border bg-elevated text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:hidden"
          >
            <Menu className="size-4" aria-hidden />
          </button>

          <div className="flex min-w-0 flex-1 items-center gap-x-2 text-xs">
            <HeaderTitleEditor
              key={activeConversationId}
              conversationId={activeConversationId}
              title={headerTitle}
              canRename={canRenameActive}
              onRename={renameConversation}
              onError={setHeaderRenameError}
            />
            <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-border/80 bg-muted/50 px-2.5 py-0.5 text-[11px] font-medium normal-case text-muted-foreground sm:inline-flex">
              <span aria-hidden className="size-1.5 rounded-full bg-primary" />
              {activeModelLabel}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {canRenameActive && activeConversation ? (
            <button
              type="button"
              onClick={() => void handleHeaderPinToggle()}
              disabled={togglingPin}
              aria-label={activeConversation.is_pinned ? "Unpin chat" : "Pin chat"}
              title={activeConversation.is_pinned ? "Unpin chat" : "Pin chat"}
              className={cn(
                "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50 sm:min-h-8",
                activeConversation.is_pinned
                  ? "border-primary/40 bg-primary/12 text-primary hover:bg-primary/18"
                  : "border-border bg-elevated text-muted-foreground hover:border-primary/50 hover:bg-muted hover:text-foreground"
              )}
            >
              <Pin
                className={cn("size-3.5", activeConversation.is_pinned && "fill-current")}
                aria-hidden
              />
              <span className="hidden sm:inline">
                {activeConversation.is_pinned ? "Pinned" : "Pin"}
              </span>
            </button>
          ) : null}

          <Link
            href="/chat"
            onClick={() => clearActiveConversation()}
            aria-label="Start new chat"
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-border bg-elevated px-2.5 text-xs font-medium text-foreground transition-colors hover:border-primary/60 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-8 sm:px-3"
          >
            <Plus className="size-3.5 text-primary" aria-hidden />
            <span className="hidden min-[360px]:inline">New Chat</span>
          </Link>
        </div>
      </header>

      {connectionError || headerRenameError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 border-b border-primary/30 bg-primary/10 px-4 py-2.5 text-xs text-foreground"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0 text-primary" aria-hidden />
            <span>{headerRenameError ?? connectionError}</span>
          </span>
          {headerRenameError ? (
            <button
              type="button"
              onClick={() => setHeaderRenameError(null)}
              aria-label="Dismiss rename error"
              className="cursor-pointer rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}

      {loadingMessages && !messages ? (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="size-6 animate-spin text-primary" aria-label="Loading messages" />
        </div>
      ) : (
        <MessageList
          messages={messages ?? []}
          streamingContent={isStreaming ? streamingContent : undefined}
        />
      )}

      <div className="border-t border-border/80 bg-background/95 px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-6 sm:py-3">
        <Composer />
      </div>
    </div>
  );
}
