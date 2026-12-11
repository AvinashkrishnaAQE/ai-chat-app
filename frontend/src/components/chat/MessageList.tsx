"use client";

import MessageBubble from "./MessageBubble";
import type { Message } from "@/lib/api/chat";
import {
  Message as ThreadMessage,
  MessageBody,
  MessageContent,
  MessageThread,
  MessageThreadScrollButton,
} from "@/components/ui/message-thread";

interface Props {
  messages: Message[];
  streamingContent?: string;
}

export default function MessageList({ messages, streamingContent }: Props) {
  return (
    <MessageThread follow>
      {messages.length > 0 ? (
        <ThreadMessage role="system">
          <MessageBody>
            <MessageContent>Conversation with MaDMinD</MessageContent>
          </MessageBody>
        </ThreadMessage>
      ) : null}

      {messages.map((m) => (
        <MessageBubble key={m.id} message={m} />
      ))}

      {streamingContent !== undefined ? (
        <MessageBubble
          isStreaming
          message={{
            id: "streaming",
            role: "assistant",
            content: streamingContent,
            model: null,
            created_at: new Date().toISOString(),
          }}
        />
      ) : null}

      <MessageThreadScrollButton />
    </MessageThread>
  );
}
