"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronUp,
  ListChecks,
  Loader2,
  LogOut,
  MessageSquare,
  Moon,
  Pencil,
  Pin,
  Search,
  SquarePen,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "cn";
import type { ConversationListItem } from "@/lib/api/chat";
import { useChatStore } from "@/store/useChatStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useThemeStore } from "@/store/useThemeStore";
import { logoutRequest } from "@/lib/api/auth";
import { SyntraMark, useIsMounted } from "@/components/ui/syntra-primitives";

interface SidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

type HistoryBucket = "Last 24 hours" | "Previous 7 days" | "Previous 30 days" | "Older";

const BUCKET_ORDER: HistoryBucket[] = [
  "Last 24 hours",
  "Previous 7 days",
  "Previous 30 days",
  "Older",
];

const MS_PER_24_HOURS = 24 * 3_600_000;
const MS_PER_7_DAYS = 7 * MS_PER_24_HOURS;
const MS_PER_30_DAYS = 30 * MS_PER_24_HOURS;

function groupConversationsByRecency(items: ConversationListItem[], nowMs: number) {
  const groups: Record<HistoryBucket, ConversationListItem[]> = {
    "Last 24 hours": [],
    "Previous 7 days": [],
    "Previous 30 days": [],
    Older: [],
  };

  for (const item of items) {
    const updated = new Date(item.updated_at).getTime();
    if (Number.isNaN(updated) || updated >= nowMs - MS_PER_24_HOURS) {
      groups["Last 24 hours"].push(item);
    } else if (updated >= nowMs - MS_PER_7_DAYS) {
      groups["Previous 7 days"].push(item);
    } else if (updated >= nowMs - MS_PER_30_DAYS) {
      groups["Previous 30 days"].push(item);
    } else {
      groups.Older.push(item);
    }
  }

  return BUCKET_ORDER.map((label) => ({ label, items: groups[label] })).filter(
    (g) => g.items.length > 0
  );
}

function formatChatTimestamp(updatedAt: string, nowMs: number): string {
  const date = new Date(updatedAt);
  const ts = date.getTime();
  if (Number.isNaN(ts)) return "";

  if (ts >= nowMs - MS_PER_24_HOURS) {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }

  const sameYear = date.getFullYear() === new Date(nowMs).getFullYear();
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "2-digit" }),
  });
}

export default function Sidebar({ mobileOpen = false, onCloseMobile }: SidebarProps) {
  const conversations = useChatStore((s) => s.conversations);
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const clearActiveConversation = useChatStore((s) => s.clearActiveConversation);
  const resetChatState = useChatStore((s) => s.resetChatState);
  const renameConversation = useChatStore((s) => s.renameConversation);
  const pinConversation = useChatStore((s) => s.pinConversation);
  const deleteConversation = useChatStore((s) => s.deleteConversation);
  const deleteConversations = useChatStore((s) => s.deleteConversations);
  const loadConversations = useChatStore((s) => s.loadConversations);

  const user = useAuthStore((s) => s.user);
  const clearAuth = useAuthStore((s) => s.clearAuth);

  const mounted = useIsMounted();
  const storeMode = useThemeStore((s) => s.mode);
  const toggleMode = useThemeStore((s) => s.toggleMode);
  const mode = mounted ? storeMode : "dark";

  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [pendingDelete, setPendingDelete] = useState<
    | { type: "single"; chat: ConversationListItem }
    | { type: "bulk"; ids: string[] }
    | null
  >(null);
  const [deletingPending, setDeletingPending] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (user) {
      void loadConversations();
    }
  }, [user, loadConversations]);

  useEffect(() => {
    if (editingId) {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }
  }, [editingId]);

  useEffect(() => {
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape") {
        setProfileMenuOpen(false);
        if (pendingDelete && !deletingPending) {
          setPendingDelete(null);
          return;
        }
        if (editingId) {
          setEditingId(null);
          setEditingTitle("");
          return;
        }
        if (selectionMode) {
          setSelectionMode(false);
          setSelectedIds(new Set());
          return;
        }
        if (mobileOpen) onCloseMobile?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen, onCloseMobile, editingId, pendingDelete, deletingPending, selectionMode]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", handlePointerDown);
    return () => window.removeEventListener("pointerdown", handlePointerDown);
  }, [profileMenuOpen]);

  const handleLogout = async () => {
    try {
      await logoutRequest();
    } finally {
      resetChatState();
      clearAuth();
      router.replace("/login");
    }
  };

  const handleRequestDelete = (e: MouseEvent, conv: ConversationListItem) => {
    e.preventDefault();
    e.stopPropagation();
    setActionError(null);
    setPendingDelete({ type: "single", chat: conv });
  };

  const handleTogglePin = async (e: MouseEvent, conv: ConversationListItem) => {
    e.preventDefault();
    e.stopPropagation();
    setActionError(null);
    try {
      await pinConversation(conv.id, !conv.is_pinned);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to update pin state.");
    }
  };

  const handleStartEdit = (e: MouseEvent, conv: ConversationListItem) => {
    e.preventDefault();
    e.stopPropagation();
    setActionError(null);
    setEditingId(conv.id);
    setEditingTitle(conv.title);
  };

  const handleCancelEdit = () => {
    if (savingEdit) return;
    setEditingId(null);
    setEditingTitle("");
  };

  const handleSaveEdit = async (e: FormEvent, id: string) => {
    e.preventDefault();
    const trimmed = editingTitle.trim();
    if (!trimmed || savingEdit) return;

    const current = conversations.find((c) => c.id === id);
    if (current && trimmed === current.title) {
      setEditingId(null);
      setEditingTitle("");
      return;
    }

    setSavingEdit(true);
    setActionError(null);
    try {
      await renameConversation(id, trimmed);
      setEditingId(null);
      setEditingTitle("");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to rename chat.");
    } finally {
      setSavingEdit(false);
    }
  };

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return q
      ? conversations.filter((c) => c.title.toLowerCase().includes(q))
      : conversations;
  }, [conversations, searchQuery]);

  const pinnedConversations = useMemo(
    () => filteredConversations.filter((c) => c.is_pinned),
    [filteredConversations]
  );

  const groupedHistory = useMemo(
    () =>
      groupConversationsByRecency(
        filteredConversations.filter((c) => !c.is_pinned),
        nowMs
      ),
    [filteredConversations, nowMs]
  );

  const existingIds = useMemo(
    () => new Set(conversations.map((c) => c.id)),
    [conversations]
  );

  const activeSelectedIds = useMemo(() => {
    const next = new Set<string>();
    for (const id of selectedIds) {
      if (existingIds.has(id)) next.add(id);
    }
    return next;
  }, [selectedIds, existingIds]);

  const allFilteredSelected =
    filteredConversations.length > 0 &&
    filteredConversations.every((c) => activeSelectedIds.has(c.id));

  const enterSelectionMode = () => {
    setActionError(null);
    setEditingId(null);
    setEditingTitle("");
    setPendingDelete(null);
    setSelectedIds(new Set());
    setSelectionMode(true);
  };

  const exitSelectionMode = () => {
    if (deletingPending) return;
    setSelectionMode(false);
    setPendingDelete(null);
    setSelectedIds(new Set());
  };

  const toggleSelectConversation = (id: string) => {
    setActionError(null);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    setActionError(null);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const c of filteredConversations) {
          next.delete(c.id);
        }
      } else {
        for (const c of filteredConversations) {
          next.add(c.id);
        }
      }
      return next;
    });
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete || deletingPending) return;

    setDeletingPending(true);
    setActionError(null);
    try {
      if (pendingDelete.type === "single") {
        const targetId = pendingDelete.chat.id;
        const wasActive = targetId === activeConversationId;
        await deleteConversation(targetId);
        setPendingDelete(null);
        if (wasActive) {
          router.push("/chat");
        }
      } else {
        const idsToDelete = pendingDelete.ids;
        const includesActive = Boolean(
          activeConversationId && idsToDelete.includes(activeConversationId)
        );
        await deleteConversations(idsToDelete);
        setPendingDelete(null);
        setSelectionMode(false);
        setSelectedIds(new Set());
        if (includesActive) {
          router.push("/chat");
        }
      }
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to delete conversation."
      );
      setPendingDelete(null);
    } finally {
      setDeletingPending(false);
    }
  };

  const renderConversationRow = (c: ConversationListItem) => {
    const active = c.id === activeConversationId;
    const isEditing = editingId === c.id;
    const isSelected = activeSelectedIds.has(c.id);
    const timeLabel = mounted ? formatChatTimestamp(c.updated_at, nowMs) : "";

    if (selectionMode) {
      return (
        <button
          key={c.id}
          type="button"
          onClick={() => toggleSelectConversation(c.id)}
          aria-pressed={isSelected}
          className={cn(
            "flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-9",
            isSelected
              ? "bg-primary/12 font-medium text-foreground"
              : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
          )}
        >
          <span
            aria-hidden
            className={cn(
              "flex size-4 shrink-0 items-center justify-center rounded border transition-colors",
              isSelected
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-elevated"
            )}
          >
            {isSelected ? <Check className="size-3" strokeWidth={2.5} /> : null}
          </span>
          <span className="flex-1 truncate text-[13.5px] md:text-[13px]">{c.title}</span>
          {timeLabel ? (
            <span className="shrink-0 text-[11px] text-muted-foreground/75 tabular-nums">
              {timeLabel}
            </span>
          ) : null}
          {c.is_pinned ? (
            <Pin className="size-3 shrink-0 fill-current text-primary" aria-hidden />
          ) : null}
        </button>
      );
    }

    if (isEditing) {
      return (
        <form
          key={c.id}
          onSubmit={(e) => void handleSaveEdit(e, c.id)}
          className="flex min-h-11 items-center gap-1 rounded-xl border border-primary/50 bg-elevated px-2 py-1 md:min-h-9"
        >
          <input
            ref={editInputRef}
            type="text"
            value={editingTitle}
            onChange={(e) => setEditingTitle(e.target.value)}
            maxLength={255}
            disabled={savingEdit}
            aria-label="Edit chat title"
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-foreground focus:outline-none md:text-[13px]"
          />
          <button
            type="submit"
            disabled={!editingTitle.trim() || savingEdit}
            aria-label="Save title"
            title="Save"
            className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-primary transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-45"
          >
            {savingEdit ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <Check className="size-3.5" aria-hidden />
            )}
          </button>
          <button
            type="button"
            onClick={handleCancelEdit}
            disabled={savingEdit}
            aria-label="Cancel editing title"
            title="Cancel"
            className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-45"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        </form>
      );
    }

    return (
      <div
        key={c.id}
        className={cn(
          "group relative flex min-h-11 items-center gap-1 rounded-xl pr-1.5 text-sm transition-colors md:min-h-9",
          active
            ? "bg-muted font-medium text-foreground"
            : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
        )}
      >
        <Link
          href={`/q/${c.id}`}
          onClick={() => onCloseMobile?.()}
          onDoubleClick={(e) => handleStartEdit(e, c)}
          className="flex min-w-0 flex-1 items-center gap-2 py-1.5 pl-2.5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {c.is_pinned ? (
            <Pin
              className="size-3.5 shrink-0 fill-current text-primary"
              aria-hidden
            />
          ) : (
            <MessageSquare
              className={cn(
                "size-3.5 shrink-0 transition-colors",
                active ? "text-primary" : "text-muted-foreground/70 group-hover:text-foreground"
              )}
              strokeWidth={1.75}
              aria-hidden
            />
          )}
          <div className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] md:text-[13px]">{c.title}</span>
            {timeLabel ? (
              <span className="block text-[10px] text-muted-foreground/75 tabular-nums md:hidden">
                {timeLabel}
              </span>
            ) : null}
          </div>
        </Link>

        {timeLabel ? (
          <span className="hidden shrink-0 pr-1 text-[11px] text-muted-foreground/75 tabular-nums md:inline-block md:group-focus-within:hidden md:group-hover:hidden pointer-coarse:hidden">
            {timeLabel}
          </span>
        ) : null}

        <div className="flex shrink-0 items-center md:hidden md:group-focus-within:flex md:group-hover:flex pointer-coarse:flex">
          <button
            type="button"
            onClick={(e) => void handleTogglePin(e, c)}
            aria-label={c.is_pinned ? `Unpin ${c.title}` : `Pin ${c.title}`}
            title={c.is_pinned ? "Unpin chat" : "Pin chat"}
            className={cn(
              "inline-flex size-8 cursor-pointer items-center justify-center rounded-lg transition-all hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:size-6.5",
              c.is_pinned
                ? "text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Pin
              className={cn("size-3.5 md:size-3", c.is_pinned && "fill-current")}
              aria-hidden
            />
          </button>
          <button
            type="button"
            onClick={(e) => handleStartEdit(e, c)}
            aria-label={`Rename ${c.title}`}
            title="Rename chat"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:size-6.5"
          >
            <Pencil className="size-3.5 md:size-3" aria-hidden />
          </button>
          <button
            type="button"
            onClick={(e) => handleRequestDelete(e, c)}
            aria-label={`Delete ${c.title}`}
            title="Delete chat"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:size-6.5"
          >
            <Trash2 className="size-3.5 md:size-3" aria-hidden />
          </button>
        </div>
      </div>
    );
  };

  const displayName =
    user?.full_name?.trim() || user?.email?.split("@")[0] || "Workspace User";
  const initial = (user?.full_name?.trim()[0] ?? user?.email?.[0] ?? "M").toUpperCase();
  const isNewChatActive = !activeConversationId;

  const sidebarBody = (
    <aside className="flex h-dvh w-[min(85vw,272px)] shrink-0 flex-col border-r border-border/80 bg-card pt-[env(safe-area-inset-top)] text-foreground md:w-[256px]">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <Link
          href="/chat"
          onClick={() => {
            clearActiveConversation();
            onCloseMobile?.();
          }}
          className="group flex min-h-10 items-center gap-2.5 text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-0"
        >
          <SyntraMark className="size-7 transition-transform duration-500 ease-out group-hover:rotate-45" />
          <span className="text-[19px] font-semibold tracking-[-0.03em]">MaDMinD</span>
        </Link>

        {onCloseMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:hidden"
          >
            <X className="size-4.5" aria-hidden />
          </button>
        ) : null}
      </div>

      {/* Primary New Chat + Search */}
      <div className="space-y-2 px-3 pb-3">
        <Link
          href="/chat"
          onClick={() => {
            clearActiveConversation();
            onCloseMobile?.();
          }}
          className={cn(
            "flex min-h-11 items-center gap-2.5 rounded-xl border px-3 py-2 text-[13.5px] font-medium transition-all focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-10",
            isNewChatActive
              ? "border-primary/30 bg-primary/12 text-foreground shadow-[inset_0_1px_0_rgb(255_122_47/0.14)]"
              : "border-border/80 bg-elevated/80 text-foreground hover:border-primary/40 hover:bg-muted"
          )}
        >
          <SquarePen className="size-4 shrink-0 text-primary" strokeWidth={1.9} aria-hidden />
          <span>New Chat</span>
        </Link>

        <div className="flex min-h-10 items-center gap-2 rounded-xl border border-border/60 bg-muted/45 px-2.5 py-1.5 transition-colors focus-within:border-primary/50 focus-within:bg-elevated md:min-h-9">
          <Search className="size-4 shrink-0 text-muted-foreground md:size-3.5" aria-hidden />
          <input
            ref={searchInputRef}
            type="search"
            placeholder="Search chats..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search chats"
            className="w-full min-w-0 bg-transparent text-[16px] text-foreground placeholder:text-muted-foreground/80 focus:outline-none md:text-xs"
          />
          <kbd className="hidden shrink-0 rounded border border-border/80 bg-card/80 px-1.5 py-0.5 font-sans text-[10px] font-medium text-muted-foreground md:inline-block">
            Ctrl+K
          </kbd>
        </div>

        {conversations.length > 0 ? (
          selectionMode ? (
            <div className="space-y-2 rounded-xl border border-border/80 bg-elevated/90 p-2">
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={toggleSelectAllFiltered}
                  disabled={filteredConversations.length === 0 || deletingPending}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {allFilteredSelected ? "Deselect all" : "Select all"}
                </button>
                <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                  {activeSelectedIds.size} selected
                </span>
                <button
                  type="button"
                  onClick={exitSelectionMode}
                  disabled={deletingPending}
                  className="inline-flex cursor-pointer items-center rounded-lg px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                >
                  Done
                </button>
              </div>

              {activeSelectedIds.size > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setPendingDelete({ type: "bulk", ids: Array.from(activeSelectedIds) })
                  }
                  disabled={deletingPending}
                  className="flex min-h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive transition-colors hover:bg-destructive hover:text-white focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  <span>Delete selected ({activeSelectedIds.size})</span>
                </button>
              ) : null}
            </div>
          ) : (
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-medium text-muted-foreground/85">
                Conversations
              </span>
              <button
                type="button"
                onClick={enterSelectionMode}
                aria-label="Select multiple chats to delete"
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <ListChecks className="size-3.5" aria-hidden />
                <span>Select</span>
              </button>
            </div>
          )
        ) : null}

        {actionError ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-xl border border-destructive/35 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive"
          >
            <span className="min-w-0 truncate">{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              aria-label="Dismiss error"
              className="shrink-0 cursor-pointer rounded p-0.5 hover:bg-destructive/15"
            >
              <X className="size-3" aria-hidden />
            </button>
          </div>
        ) : null}
      </div>

      {/* Pinned + Chronologically Grouped Conversation History */}
      <nav
        aria-label="Conversations"
        className="chat-scroll flex-1 space-y-4 overflow-y-auto px-2.5 pt-1 pb-3"
      >
        {pinnedConversations.length === 0 && groupedHistory.length === 0 ? (
          <p className="px-2.5 py-3 text-xs text-muted-foreground">
            {searchQuery ? "No matching chats" : "No conversations yet"}
          </p>
        ) : (
          <>
            {pinnedConversations.length > 0 ? (
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 px-2.5 pb-1 text-[11px] font-medium text-primary/90">
                  <Pin className="size-3 fill-current" aria-hidden />
                  <span>Pinned</span>
                </div>
                {pinnedConversations.map(renderConversationRow)}
              </div>
            ) : null}

            {groupedHistory.map((group) => (
              <div key={group.label} className="space-y-0.5">
                <div className="px-2.5 pb-1 text-[11px] font-medium text-muted-foreground/85">
                  {group.label}
                </div>
                {group.items.map(renderConversationRow)}
              </div>
            ))}
          </>
        )}
      </nav>

      {/* Bottom Utility Actions & User Profile Card */}
      <div className="border-t border-border/80 px-2.5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="mb-2 space-y-0.5">
          <button
            type="button"
            onClick={toggleMode}
            className="flex min-h-10 w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-9"
          >
            <span className="flex items-center gap-2.5">
              {mode === "dark" ? (
                <Sun className="size-4 text-primary" strokeWidth={1.8} aria-hidden />
              ) : (
                <Moon className="size-4" strokeWidth={1.8} aria-hidden />
              )}
              <span>Appearance</span>
            </span>
            <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              {mode === "dark" ? "Dark" : "Light"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-9"
          >
            <LogOut className="size-4" strokeWidth={1.8} aria-hidden />
            <span>Log out</span>
          </button>
        </div>

        {/* User Profile Card */}
        <div ref={profileRef} className="relative">
          {profileMenuOpen ? (
            <div
              role="menu"
              aria-label="Account menu"
              className="absolute right-0 bottom-full left-0 z-30 mb-2 rounded-2xl border border-border bg-card/95 p-1.5 shadow-[0_16px_40px_-14px_rgba(0,0,0,0.5)] backdrop-blur-xl"
            >
              <div className="border-b border-border/70 px-2.5 py-2">
                <p className="truncate text-xs font-medium text-foreground">{displayName}</p>
                <p className="truncate text-[11px] text-muted-foreground">{user?.email}</p>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  toggleMode();
                  setProfileMenuOpen(false);
                }}
                className="mt-1 flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs text-foreground transition-colors hover:bg-muted"
              >
                {mode === "dark" ? (
                  <Sun className="size-3.5 text-primary" aria-hidden />
                ) : (
                  <Moon className="size-3.5" aria-hidden />
                )}
                <span>Switch to {mode === "dark" ? "light" : "dark"} theme</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleLogout()}
                className="flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs text-destructive transition-colors hover:bg-destructive/10"
              >
                <LogOut className="size-3.5" aria-hidden />
                <span>Log out</span>
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setProfileMenuOpen((v) => !v)}
            aria-expanded={profileMenuOpen}
            aria-haspopup="menu"
            className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-border/80 bg-elevated/65 px-2.5 py-2 text-left transition-colors hover:border-primary/40 hover:bg-elevated focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground shadow-[0_4px_12px_-4px_rgb(255_122_47/0.6)]">
                {initial}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[12.5px] font-medium text-foreground">{displayName}</p>
                <p className="truncate text-[11px] text-muted-foreground">{user?.email}</p>
              </div>
            </div>
            <ChevronUp
              className={cn(
                "size-4 shrink-0 text-muted-foreground transition-transform duration-150",
                !profileMenuOpen && "rotate-180"
              )}
              aria-hidden
            />
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden md:block">{sidebarBody}</div>
      {mobileOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Navigation sidebar"
          className="fixed inset-0 z-40 flex md:hidden"
        >
          <div
            aria-hidden
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
          />
          <div className="relative z-10">{sidebarBody}</div>
        </div>
      ) : null}
      {pendingDelete ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-chat-dialog-title"
          aria-describedby="delete-chat-dialog-desc"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div
            aria-hidden
            onClick={() => {
              if (!deletingPending) setPendingDelete(null);
            }}
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
          />
          <div className="relative z-10 w-full max-w-sm rounded-2xl border border-border bg-card p-5 shadow-[0_24px_64px_-16px_rgba(0,0,0,0.65)]">
            <div className="flex items-start gap-3">
              <span
                aria-hidden
                className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-destructive/25 bg-destructive/12 text-destructive"
              >
                <Trash2 className="size-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2
                  id="delete-chat-dialog-title"
                  className="text-[15px] font-semibold text-foreground"
                >
                  {pendingDelete.type === "single"
                    ? "Delete chat"
                    : `Delete ${pendingDelete.ids.length} ${
                        pendingDelete.ids.length === 1 ? "chat" : "chats"
                      }`}
                </h2>
                <p
                  id="delete-chat-dialog-desc"
                  className="mt-1 text-xs leading-relaxed text-muted-foreground"
                >
                  {pendingDelete.type === "single"
                    ? "Are you sure you want to delete the chat?"
                    : `Are you sure you want to delete these ${pendingDelete.ids.length} chats?`}
                </p>
                {pendingDelete.type === "single" ? (
                  <p className="mt-2 truncate rounded-lg border border-border/70 bg-muted/45 px-2.5 py-1.5 text-xs font-medium text-foreground">
                    {pendingDelete.chat.title}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                disabled={deletingPending}
                className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-xl border border-border bg-elevated px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deletingPending}
                className="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-destructive px-3.5 text-xs font-medium text-white transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
              >
                {deletingPending ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : null}
                <span>
                  {deletingPending
                    ? "Deleting..."
                    : pendingDelete.type === "single"
                      ? "Delete"
                      : `Delete ${pendingDelete.ids.length}`}
                </span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
