"use client";

import Link from "next/link";
import { AlertCircle, Loader2, Menu, Plus } from "lucide-react";
import { useChatStore } from "@/store/useChatStore";
import { useSidebarDrawer } from "@/components/sidebar/SidebarContext";
import { SyntraMark } from "@/components/ui/syntra-primitives";
import MessageList from "./MessageList";
import Composer from "./Composer";
import QuickPrompts from "./QuickPrompts";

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

  const { open: openSidebar } = useSidebarDrawer();

  if (!activeConversationId) {
    return (
      <div className="flex h-dvh flex-1 flex-col bg-background text-foreground">
        <header className="flex items-center justify-between border-b border-border/60 px-4 py-2.5 md:hidden">
          <button
            type="button"
            onClick={openSidebar}
            aria-label="Open sidebar"
            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-foreground"
          >
            <Menu className="size-4" aria-hidden />
          </button>
          <span className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
            New chat
          </span>
          <span className="size-8" />
        </header>

        <main className="flex flex-1 flex-col items-center justify-center px-4 pb-8">
          <div className="mb-6 flex flex-col items-center gap-3 text-center">
            <SyntraMark className="size-9" />
            <h1 className="text-2xl font-medium tracking-[-0.03em] text-foreground sm:text-3xl">
              What can I help with?
            </h1>
          </div>

          <div className="w-full max-w-3xl">
            {connectionError ? (
              <div
                role="alert"
                className="mb-4 flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm text-foreground"
              >
                <AlertCircle className="size-4 shrink-0 text-primary" aria-hidden />
                <span>{connectionError}</span>
              </div>
            ) : null}
            <Composer variant="landing" placeholder="How can I help you today?" />
          </div>

          <QuickPrompts />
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

  return (
    <div className="flex h-dvh min-w-0 flex-1 flex-col bg-background text-foreground">
      {/* Thread header bar matching Hirael MessageThread */}
      <header className="flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={openSidebar}
            aria-label="Open sidebar"
            className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-border bg-elevated text-foreground md:hidden"
          >
            <Menu className="size-3.5" aria-hidden />
          </button>

          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-xs tracking-wide uppercase">
            <span className="truncate font-medium text-foreground">
              {headerTitle}
            </span>
            <span className="truncate text-muted-foreground">
              {activeModelLabel}
            </span>
          </div>
        </div>

        <Link
          href="/chat"
          onClick={() => clearActiveConversation()}
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-border bg-elevated px-2.5 text-xs font-medium text-foreground transition-colors hover:border-primary/60 hover:bg-muted"
        >
          <Plus className="size-3.5 text-primary" aria-hidden />
          <span>New chat</span>
        </Link>
      </header>

      {connectionError ? (
        <div
          role="alert"
          className="flex items-center gap-2 border-b border-primary/30 bg-primary/10 px-4 py-2.5 text-xs text-foreground"
        >
          <AlertCircle className="size-4 shrink-0 text-primary" aria-hidden />
          <span>{connectionError}</span>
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

      <div className="border-t border-border bg-background/95 px-4 py-3 sm:px-6">
        <Composer />
      </div>
    </div>
  );
}
