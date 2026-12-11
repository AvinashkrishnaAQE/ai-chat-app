"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark, oneLight } from "react-syntax-highlighter/dist/esm/styles/prism";
import { Check, Copy, ThumbsDown, ThumbsUp } from "lucide-react";
import type { Message as ChatMessage } from "@/lib/api/chat";
import { useThemeStore } from "@/store/useThemeStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useIsMounted } from "@/components/ui/syntra-primitives";
import {
  Message,
  MessageAction,
  MessageActions,
  MessageAvatar,
  MessageBody,
  MessageContent,
  MessageCopyButton,
  MessageTimestamp,
  MessageTyping,
} from "@/components/ui/message-thread";

function getUserInitials(fullName?: string | null, email?: string | null): string {
  const name = fullName?.trim();
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  if (email) {
    const local = email.split("@")[0] ?? "";
    const parts = local.split(/[._-]+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return local.slice(0, 2).toUpperCase() || "U";
  }
  return "U";
}

function formatMessageTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function CodeBlock({
  language,
  code,
  isDark,
}: {
  language: string;
  code: string;
  isDark: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable
    }
  };

  return (
    <div className="my-3 max-w-full overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/60 px-3 py-1.5 text-[11px] font-medium text-muted-foreground">
        <span className="truncate font-mono uppercase tracking-wider">{language}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-6 sm:px-2 sm:py-0.5"
        >
          {copied ? (
            <>
              <Check className="size-3 text-primary" aria-hidden />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="size-3" aria-hidden />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <div className="chat-scroll max-w-full overflow-x-auto">
        <SyntaxHighlighter
          style={isDark ? oneDark : oneLight}
          language={language}
          PreTag="div"
          customStyle={{
            margin: 0,
            borderRadius: 0,
            padding: "0.75rem 0.875rem",
            fontSize: "0.8125rem",
            lineHeight: 1.6,
            background: "transparent",
          }}
        >
          {code}
        </SyntaxHighlighter>
      </div>
    </div>
  );
}

interface MessageBubbleProps {
  message: ChatMessage;
  isStreaming?: boolean;
}

export default function MessageBubble({
  message,
  isStreaming = false,
}: MessageBubbleProps) {
  const mounted = useIsMounted();
  const storeMode = useThemeStore((s) => s.mode);
  const mode = mounted ? storeMode : "dark";
  const isDark = mode === "dark";

  const user = useAuthStore((s) => s.user);
  const [feedback, setFeedback] = useState<"up" | "down" | null>(null);

  const isUser = message.role === "user";
  const timeLabel = formatMessageTime(message.created_at);
  const userInitials = getUserInitials(user?.full_name, user?.email);

  const markdownClasses =
    "chat-markdown text-[14.5px] leading-[1.65] [overflow-wrap:anywhere] [&_p+p]:mt-3 [&_ul]:my-2.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li+li]:mt-1 [&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-primary/60 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_h1]:mt-4 [&_h1]:mb-2 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:mt-3.5 [&_h2]:mb-1.5 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1 [&_h3]:text-sm [&_h3]:font-semibold [&_a]:break-words [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-3 [&_hr]:my-4 [&_hr]:border-border [&_table]:w-full [&_table]:border-collapse [&_table]:text-xs [&_th]:border-b [&_th]:border-border [&_th]:bg-muted/60 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_td]:border-t [&_td]:border-border [&_td]:px-2.5 [&_td]:py-1.5";

  const sharedTableComponent = {
    table({ children }: { children?: React.ReactNode }) {
      return (
        <div className="chat-scroll my-3 max-w-full overflow-x-auto rounded-lg border border-border">
          <table>{children}</table>
        </div>
      );
    },
  };

  if (isUser) {
    return (
      <Message role="user" className="chat-swap-in">
        <MessageAvatar>{userInitials}</MessageAvatar>
        <MessageBody>
          <MessageContent>
            <div className={markdownClasses}>
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={sharedTableComponent}>
                {message.content}
              </ReactMarkdown>
            </div>
          </MessageContent>
          <div className="flex min-h-9 items-center gap-1 sm:min-h-7">
            <MessageActions>
              <MessageCopyButton value={message.content} />
            </MessageActions>
            {timeLabel ? (
              <MessageTimestamp dateTime={message.created_at}>
                {timeLabel}
              </MessageTimestamp>
            ) : null}
          </div>
        </MessageBody>
      </Message>
    );
  }

  const waitingForFirstToken = isStreaming && message.content.length === 0;

  return (
    <Message
      role="assistant"
      className="chat-swap-in"
      data-streaming={isStreaming && !waitingForFirstToken ? "true" : undefined}
    >
      <MessageAvatar />
      <MessageBody>
        {waitingForFirstToken ? (
          <MessageTyping />
        ) : (
          <MessageContent aria-busy={isStreaming || undefined}>
            <div className={markdownClasses}>
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  ...sharedTableComponent,
                  code({ className, children, ...props }) {
                    const match = /language-(\w+)/.exec(className || "");
                    if (match) {
                      return (
                        <CodeBlock
                          language={match[1]}
                          code={String(children).replace(/\n$/, "")}
                          isDark={isDark}
                        />
                      );
                    }
                    return (
                      <code
                        className="rounded border border-border/60 bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground"
                        {...props}
                      >
                        {children}
                      </code>
                    );
                  },
                }}
              >
                {message.content}
              </ReactMarkdown>
            </div>
          </MessageContent>
        )}

        {!isStreaming ? (
          <div className="flex min-h-9 items-center gap-1.5 sm:min-h-7">
            {timeLabel ? (
              <MessageTimestamp dateTime={message.created_at} className="px-0">
                {timeLabel}
              </MessageTimestamp>
            ) : null}
            <MessageActions>
              <MessageCopyButton value={message.content} />
              <MessageAction
                label="Good response"
                pressed={feedback === "up"}
                onClick={() => setFeedback((f) => (f === "up" ? null : "up"))}
              >
                <ThumbsUp aria-hidden />
              </MessageAction>
              <MessageAction
                label="Bad response"
                pressed={feedback === "down"}
                onClick={() => setFeedback((f) => (f === "down" ? null : "down"))}
              >
                <ThumbsDown aria-hidden />
              </MessageAction>
            </MessageActions>
          </div>
        ) : null}
      </MessageBody>
    </Message>
  );
}
