"use client";

import * as React from "react";
import { ArrowDown, Check, Copy } from "lucide-react";
import { cn } from "cn";
import { SyntraMark } from "@/components/ui/syntra-primitives";

export type MessageRole = "user" | "assistant" | "system";

interface MessageThreadContextValue {
  atBottom: boolean;
  scrollToBottom: () => void;
}

const MessageThreadContext = React.createContext<MessageThreadContextValue | null>(null);

export const useMessageThread = () => {
  const context = React.useContext(MessageThreadContext);
  if (!context) {
    throw new Error("MessageThread parts must be rendered inside <MessageThread>.");
  }
  return context;
};

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface MessageThreadProps extends React.ComponentProps<"div"> {
  /** Keep the newest message in view while content streams in. */
  follow?: boolean;
  /** How close to the bottom (px) still counts as "at the bottom". */
  threshold?: number;
  /** Optional class applied to the centered inner content column. */
  contentClassName?: string;
}

export const MessageThread = ({
  follow = true,
  threshold = 48,
  className,
  contentClassName,
  children,
  ...props
}: MessageThreadProps) => {
  const viewportRef = React.useRef<HTMLDivElement>(null);
  const contentRef = React.useRef<HTMLDivElement>(null);
  const pinnedRef = React.useRef(true);
  const autoScrollingRef = React.useRef(false);
  const [atBottom, setAtBottom] = React.useState(true);

  const scrollToBottom = React.useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    pinnedRef.current = true;
    autoScrollingRef.current = true;
    setAtBottom(true);
    el.scrollTo({
      top: el.scrollHeight,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }, []);

  const onScroll = React.useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const pinned = el.scrollHeight - el.scrollTop - el.clientHeight < threshold;
    if (autoScrollingRef.current) {
      if (!pinned) return;
      autoScrollingRef.current = false;
    }
    pinnedRef.current = pinned;
    setAtBottom(pinned);
  }, [threshold]);

  React.useLayoutEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content || !follow) return;

    viewport.scrollTop = viewport.scrollHeight;
    const observer = new ResizeObserver(() => {
      if (pinnedRef.current) {
        viewport.scrollTop = viewport.scrollHeight;
      }
    });
    observer.observe(content);

    return () => observer.disconnect();
  }, [follow]);

  const context = React.useMemo(
    () => ({ atBottom, scrollToBottom }),
    [atBottom, scrollToBottom]
  );

  return (
    <MessageThreadContext.Provider value={context}>
      <div
        ref={viewportRef}
        data-slot="message-thread"
        role="log"
        aria-live="polite"
        onScroll={onScroll}
        className={cn(
          "chat-scroll relative flex flex-1 flex-col overflow-y-auto overscroll-contain",
          className
        )}
        {...props}
      >
        <div
          ref={contentRef}
          data-slot="message-thread-content"
          className={cn(
            "mx-auto flex w-full max-w-3xl flex-col gap-5 px-3 py-4 sm:gap-6 sm:px-6 sm:py-6",
            contentClassName
          )}
        >
          {children}
        </div>
      </div>
    </MessageThreadContext.Provider>
  );
};

interface MessageThreadScrollButtonProps
  extends Omit<React.ComponentProps<"button">, "onClick" | "type"> {
  children?: React.ReactNode;
}

export const MessageThreadScrollButton = ({
  className,
  children = "Jump to latest",
  ...props
}: MessageThreadScrollButtonProps) => {
  const { atBottom, scrollToBottom } = useMessageThread();
  if (atBottom) return null;

  return (
    <div
      data-slot="message-thread-scroll-button"
      className="sticky bottom-4 z-10 -mt-6 flex h-0 justify-center overflow-visible"
    >
      <button
        type="button"
        onClick={scrollToBottom}
        className={cn(
          "inline-flex min-h-10 -translate-y-full cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card/95 px-3.5 text-xs font-medium text-foreground shadow-sm backdrop-blur-sm transition-colors hover:border-primary/50 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-8 sm:px-3",
          className
        )}
        {...props}
      >
        <ArrowDown className="size-3.5 text-primary" aria-hidden />
        {children}
      </button>
    </div>
  );
};

const MessageRoleContext = React.createContext<MessageRole>("assistant");

interface MessageProps extends React.ComponentProps<"div"> {
  role?: MessageRole;
}

export const Message = ({
  role = "assistant",
  className,
  ...props
}: MessageProps) => {
  return (
    <MessageRoleContext.Provider value={role}>
      <div
        data-slot="message"
        data-role={role}
        className={cn(
          "group/message flex w-full items-start gap-2 sm:gap-3",
          role === "user" && "flex-row-reverse",
          role === "system" && "justify-center",
          className
        )}
        {...props}
      />
    </MessageRoleContext.Provider>
  );
};

export const MessageBody = ({
  className,
  ...props
}: React.ComponentProps<"div">) => {
  const role = React.useContext(MessageRoleContext);

  return (
    <div
      data-slot="message-body"
      className={cn(
        "flex min-w-0 flex-col gap-1.5",
        role === "user" && "max-w-[88%] items-end sm:max-w-[78%]",
        role === "assistant" && "min-w-0 flex-1 items-start",
        role === "system" && "items-center",
        className
      )}
      {...props}
    />
  );
};

export const MessageAvatar = ({
  className,
  children,
  ...props
}: React.ComponentProps<"span">) => {
  const role = React.useContext(MessageRoleContext);

  return (
    <span
      data-slot="message-avatar"
      aria-hidden
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-medium tracking-tight select-none",
        role === "assistant"
          ? "border border-border bg-card text-foreground"
          : "border border-border/70 bg-muted text-foreground",
        className
      )}
      {...props}
    >
      {children ?? (role === "assistant" ? <SyntraMark className="size-4" /> : null)}
    </span>
  );
};

export const MessageContent = ({
  className,
  ...props
}: React.ComponentProps<"div">) => {
  const role = React.useContext(MessageRoleContext);

  return (
    <div
      data-slot="message-content"
      className={cn(
        "min-w-0 max-w-full text-sm leading-relaxed break-words [overflow-wrap:anywhere] text-foreground",
        role === "user" &&
          "rounded-2xl rounded-ee-sm border border-border/70 bg-muted px-3.5 py-2.5 sm:px-4",
        role === "assistant" && "w-full bg-transparent py-0.5",
        role === "system" &&
          "rounded-full border border-border bg-card px-3 py-1 text-xs uppercase text-muted-foreground",
        className
      )}
      {...props}
    />
  );
};

interface MessageActionsProps extends React.ComponentProps<"div"> {
  alwaysVisible?: boolean;
}

export const MessageActions = ({
  alwaysVisible = false,
  className,
  ...props
}: MessageActionsProps) => {
  return (
    <div
      data-slot="message-actions"
      role="toolbar"
      aria-label="Message actions"
      className={cn(
        "flex min-h-9 items-center gap-1 transition-opacity duration-150 motion-reduce:transition-none sm:min-h-7 sm:gap-0.5",
        !alwaysVisible &&
          "pointer-events-none opacity-0 group-hover/message:pointer-events-auto group-hover/message:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100 has-[[aria-pressed=true]]:pointer-events-auto has-[[aria-pressed=true]]:opacity-100 has-[[data-state=copied]]:pointer-events-auto has-[[data-state=copied]]:opacity-100 pointer-coarse:pointer-events-auto pointer-coarse:opacity-100",
        className
      )}
      {...props}
    />
  );
};

interface MessageActionProps
  extends Omit<React.ComponentProps<"button">, "type"> {
  label: string;
  pressed?: boolean;
}

export const MessageAction = ({
  label,
  pressed = false,
  className,
  children,
  ...props
}: MessageActionProps) => {
  return (
    <button
      type="button"
      data-slot="message-action"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={cn(
        "inline-flex size-9 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:size-7 [&_svg]:size-4 sm:[&_svg]:size-3.5",
        pressed && "bg-muted text-primary hover:bg-muted hover:text-primary",
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
};

export const MessageCopyButton = ({
  value,
  label = "Copy message",
  className,
}: {
  value: string;
  label?: string;
  className?: string;
}) => {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in non-secure contexts
    }
  };

  return (
    <MessageAction
      label={copied ? "Copied" : label}
      data-state={copied ? "copied" : "idle"}
      onClick={handleCopy}
      className={cn(copied && "text-primary", className)}
    >
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
    </MessageAction>
  );
};

export const MessageTimestamp = ({
  className,
  ...props
}: React.ComponentProps<"time">) => {
  return (
    <time
      data-slot="message-timestamp"
      className={cn(
        "px-1 text-[11px] text-muted-foreground tabular-nums",
        className
      )}
      {...props}
    />
  );
};

export const MessageTyping = ({
  label = "Assistant is typing",
  className,
  ...props
}: React.ComponentProps<"div"> & { label?: string }) => {
  return (
    <div
      data-slot="message-typing"
      role="status"
      aria-label={label}
      className={cn("inline-flex items-center gap-1.5 py-2.5", className)}
      {...props}
    >
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          aria-hidden
          className="chat-typing-dot size-1.5 rounded-full bg-primary/85"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </div>
  );
};
