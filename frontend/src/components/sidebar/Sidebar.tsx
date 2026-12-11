"use client";

import { useEffect, useState, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Plus, Search, Trash2, X } from "lucide-react";
import { cn } from "cn";
import { useChatStore } from "@/store/useChatStore";
import { useAuthStore } from "@/store/useAuthStore";
import { logoutRequest } from "@/lib/api/auth";
import ThemeToggle from "@/components/common/ThemeToggle";
import { SyntraMark } from "@/components/ui/syntra-primitives";

interface SidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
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
  const router = useRouter();

  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (user) {
      void loadConversations();
    }
  }, [user, loadConversations]);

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

  const filteredConversations = conversations.filter((c) =>
    c.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const initial = (user?.full_name?.trim()[0] ?? user?.email?.[0] ?? "?").toUpperCase();

  const sidebarBody = (
    <aside className="flex h-dvh w-[264px] shrink-0 flex-col border-r border-border bg-card text-foreground">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2.5">
        <Link
          href="/chat"
          onClick={() => {
            clearActiveConversation();
            onCloseMobile?.();
          }}
          className="group flex items-center gap-2 text-foreground"
        >
          <SyntraMark className="size-6 transition-transform duration-500 ease-out group-hover:rotate-45" />
          <span className="text-[18px] font-medium tracking-[-0.03em]">MaDMinD</span>
        </Link>

        {onCloseMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:hidden"
          >
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>

      {/* New chat + Search */}
      <div className="space-y-1.5 px-3 pb-2">
        <Link
          href="/chat"
          onClick={() => {
            clearActiveConversation();
            onCloseMobile?.();
          }}
          className="flex items-center gap-2 rounded-lg border border-border/80 bg-elevated px-3 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary/60 hover:bg-muted"
        >
          <Plus className="size-4 text-primary" strokeWidth={2} aria-hidden />
          <span>New chat</span>
        </Link>

        <div className="flex items-center gap-2 rounded-lg border border-transparent bg-muted/60 px-2.5 py-1.5 transition-colors focus-within:border-primary/60 focus-within:bg-elevated">
          <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <input
            type="search"
            placeholder="Search chats..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search chats"
            className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
        </div>
      </div>

      {/* Recents label */}
      <div className="px-4 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
        Recents
      </div>

      {/* Conversation list */}
      <nav aria-label="Conversations" className="chat-scroll flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
        {filteredConversations.length === 0 ? (
          <p className="px-2.5 py-2 text-xs text-muted-foreground">
            {searchQuery ? "No matching chats" : "No conversations yet"}
          </p>
        ) : (
          filteredConversations.map((c) => {
            const active = c.id === activeConversationId;
            return (
              <Link
                key={c.id}
                href={`/q/${c.id}`}
                onClick={() => onCloseMobile?.()}
                className={cn(
                  "group relative flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors",
                  active
                    ? "bg-muted font-medium text-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "h-4 w-0.5 shrink-0 rounded-full transition-colors",
                    active ? "bg-primary" : "bg-transparent"
                  )}
                />
                <span className="flex-1 truncate text-[13.5px]">{c.title}</span>
                <button
                  type="button"
                  onClick={(e) => void handleDelete(e, c.id)}
                  aria-label={`Delete ${c.title}`}
                  title="Delete chat"
                  className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-accent hover:text-destructive focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              </Link>
            );
          })
        )}
      </nav>

      {/* Footer */}
      <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
            {initial}
          </span>
          <span className="truncate text-xs font-medium text-foreground">
            {user?.full_name || user?.email}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => void handleLogout()}
            aria-label="Log out"
            title="Log out"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <LogOut className="size-4" strokeWidth={1.8} aria-hidden />
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden md:block">{sidebarBody}</div>
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            aria-hidden
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
          />
          <div className="relative z-10">{sidebarBody}</div>
        </div>
      ) : null}
    </>
  );
}
