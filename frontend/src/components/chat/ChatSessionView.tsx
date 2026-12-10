"use client";

import { useEffect } from "react";
import ChatWindow from "./ChatWindow";
import { useChatStore } from "@/store/useChatStore";

export default function ChatSessionView({ chatId }: { chatId: string }) {
  const selectConversation = useChatStore((s) => s.selectConversation);

  useEffect(() => {
    if (useChatStore.getState().activeConversationId !== chatId) {
      selectConversation(chatId);
    }
  }, [chatId, selectConversation]);

  return <ChatWindow />;
}
