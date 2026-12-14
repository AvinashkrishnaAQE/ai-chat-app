"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronUp,
  LogOut,
  MessageSquare,
  Moon,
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

type HistoryBucket = "Today" | "Last 7 days" | "Previous 30 days" | "Older";

const BUCKET_ORDER: HistoryBucket[] = [
  "Today",
  "Last 7 days",
  "Previous 30 days",
  "Older",
];

function groupConversationsByRecency(items: ConversationListItem[]) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const msPerDay = 86_400_000;

  const groups: Record<HistoryBucket, ConversationListItem[]> = {
    Today: [],
    "Last 7 days": [],
    "Previous 30 days": [],
    Older: [],
  };

  for (const item of items) {
    const updated = new Date(item.updated_at).getTime();
    if (Number.isNaN(updated) || updated >= startOfToday) {
      groups.Today.push(item);
    } else if (updated >= startOfToday - 7 * msPerDay) {
      groups["Last 7 days"].push(item);
    } else if (updated >= startOfToday - 30 * msPerDay) {
      groups["Previous 30 days"].push(item);
    } else {
      groups.Older.push(item);
    }
  }

  return BUCKET_ORDER.map((label) => ({ label, items: groups[label] })).filter(
    (g) => g.items.length > 0
  );
}

export default function Sidebar({ mobileOpen = false, onCloseMobile }: SidebarProps) {
  const conversations = useChatStore((s) => s.conversations);
  const activeConversationId = useChatStore((s) => s.activeConversationId);
  const clearActiveConversation = useChatStore((s) => s.clearActiveConversation);
  const resetChatState = useChatStore((s) => s.resetChatState);
  const deleteConversation = useChatStore((s) => s.deleteConversation);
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

  const searchInputRef = useRef<HTMLInputElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (user) {
      void loadConversations();
    }
  }, [user, loadConversations]);

  useEffect(() => {
    const handleKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape") {
        setProfileMenuOpen(false);
        if (mobileOpen) onCloseMobile?.();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen, onCloseMobile]);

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

  const handleDelete = async (e: MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    const wasActive = id === activeConversationId;
    await deleteConversation(id);
    if (wasActive) {
      router.push("/chat");
    }
  };

  const groupedHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? conversations.filter((c) => c.title.toLowerCase().includes(q))
      : conversations;
    return groupConversationsByRecency(filtered);
  }, [conversations, searchQuery]);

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
      </div>

      {/* Chronologically Grouped Conversation History */}
      <nav
        aria-label="Conversations"
        className="chat-scroll flex-1 space-y-4 overflow-y-auto px-2.5 pt-1 pb-3"
      >
        {groupedHistory.length === 0 ? (
          <p className="px-2.5 py-3 text-xs text-muted-foreground">
            {searchQuery ? "No matching chats" : "No conversations yet"}
          </p>
        ) : (
          groupedHistory.map((group) => (
            <div key={group.label} className="space-y-0.5">
              <div className="px-2.5 pb-1 text-[11px] font-medium text-muted-foreground/85">
                {group.label}
              </div>
              {group.items.map((c) => {
                const active = c.id === activeConversationId;
                return (
                  <Link
                    key={c.id}
                    href={`/q/${c.id}`}
                    onClick={() => onCloseMobile?.()}
                    className={cn(
                      "group relative flex min-h-11 items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-sm transition-colors md:min-h-9",
                      active
                        ? "bg-muted font-medium text-foreground"
                        : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                    )}
                  >
                    <MessageSquare
                      className={cn(
                        "size-3.5 shrink-0 transition-colors",
                        active ? "text-primary" : "text-muted-foreground/70 group-hover:text-foreground"
                      )}
                      strokeWidth={1.75}
                      aria-hidden
                    />
                    <span className="flex-1 truncate text-[13.5px] md:text-[13px]">{c.title}</span>
                    <button
                      type="button"
                      onClick={(e) => void handleDelete(e, c.id)}
                      aria-label={`Delete ${c.title}`}
                      title="Delete chat"
                      className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground opacity-100 transition-opacity hover:bg-accent hover:text-destructive focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:size-7 md:opacity-0 md:group-hover:opacity-100 pointer-coarse:opacity-100"
                    >
                      <Trash2 className="size-4 md:size-3.5" aria-hidden />
                    </button>
                  </Link>
                );
              })}
            </div>
          ))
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
    </>
  );
}
