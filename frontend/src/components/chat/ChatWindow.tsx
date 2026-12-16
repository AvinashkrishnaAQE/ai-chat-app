"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, Check, Loader2, Menu, Pencil, Pin, Plus, X } from "lucide-react";
import { cn } from "cn";
import { useChatStore } from "@/store/useChatStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useSidebarDrawer } from "@/components/sidebar/SidebarContext";
import ThemeToggle from "@/components/common/ThemeToggle";
import MessageList from "./MessageList";
import Composer from "./Composer";
import ModelPicker from "./ModelPicker";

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
        className="truncate text-[13.5px] font-medium text-foreground"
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

  const user = useAuthStore((s) => s.user);
  const { open: openSidebar } = useSidebarDrawer();

  const userInitial = (user?.full_name?.trim()[0] ?? user?.email?.[0] ?? "M").toUpperCase();

  if (!activeConversationId) {
    return (
      <div className="relative flex h-dvh min-w-0 flex-1 flex-col overflow-hidden bg-background text-foreground">
        {/* Minimal top bar matching ChatGPT */}
        <header className="flex items-center justify-between gap-3 px-3 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] sm:px-5 sm:py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openSidebar}
              aria-label="Open sidebar"
              className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:hidden"
            >
              <Menu className="size-4.5" aria-hidden />
            </button>
            <ModelPicker align="left" direction="down" />
          </div>

          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <span
              title={user?.full_name || user?.email || "Account"}
              className="hidden size-8 items-center justify-center rounded-full border border-border bg-muted text-xs font-medium text-foreground sm:inline-flex"
            >
              {userInitial}
            </span>
          </div>
        </header>

        {/* Centered calm headline + pill composer */}
        <main className="chat-scroll flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 pb-16 sm:px-6">
          <div className="w-full max-w-[720px]">
            <h1 className="mb-7 text-center text-[26px] leading-tight font-medium tracking-[-0.02em] text-foreground sm:text-[28px]">
              Ready when you are.
            </h1>

            {connectionError ? (
              <div
                role="alert"
                className="mb-4 flex items-center gap-2 rounded-2xl border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              >
                <AlertCircle className="size-4 shrink-0" aria-hidden />
                <span>{connectionError}</span>
              </div>
            ) : null}

            <Composer variant="landing" placeholder="Ask anything" />
          </div>
        </main>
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
    <div className="relative flex h-dvh min-w-0 flex-1 flex-col bg-background text-foreground">
      {/* Minimal thread header bar */}
      <header className="flex items-center justify-between gap-2.5 border-b border-border/70 bg-background/95 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-md sm:gap-3 sm:px-5 sm:py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={openSidebar}
            aria-label="Open sidebar"
            className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:hidden"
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
            <span className="hidden shrink-0 items-center rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground sm:inline-flex">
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
                "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50 sm:min-h-8",
                activeConversation.is_pinned
                  ? "border-border bg-muted text-foreground hover:bg-accent"
                  : "border-transparent text-muted-foreground hover:border-border hover:bg-muted hover:text-foreground"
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
            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-elevated px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-8 sm:px-3"
          >
            <Plus className="size-3.5" aria-hidden />
            <span className="hidden min-[360px]:inline">New chat</span>
          </Link>
        </div>
      </header>

      {connectionError || headerRenameError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 border-b border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs text-destructive"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0" aria-hidden />
            <span>{headerRenameError ?? connectionError}</span>
          </span>
          {headerRenameError ? (
            <button
              type="button"
              onClick={() => setHeaderRenameError(null)}
              aria-label="Dismiss rename error"
              className="cursor-pointer rounded p-0.5 text-destructive/80 hover:bg-destructive/15 hover:text-destructive"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}

      {loadingMessages && !messages ? (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Loading messages" />
        </div>
      ) : (
        <MessageList
          messages={messages ?? []}
          streamingContent={isStreaming ? streamingContent : undefined}
        />
      )}

      <div className="bg-background px-3 pt-1 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
        <Composer placeholder="Ask anything" />
      </div>
    </div>
  );
}
