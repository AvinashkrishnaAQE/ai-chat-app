"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import ChatWindow from "@/components/chat/ChatWindow";
import { useChatStore } from "@/store/useChatStore";

export default function ChatPage() {
  const pathname = usePathname();
  const clearActiveConversation = useChatStore((s) => s.clearActiveConversation);
  const selectConversation = useChatStore((s) => s.selectConversation);

  useEffect(() => {
    if (pathname === "/chat") {
      clearActiveConversation();
      return;
    }

    const match = /^\/q\/([^/]+)$/.exec(pathname);
    if (match) {
      const chatId = match[1];
      if (useChatStore.getState().activeConversationId !== chatId) {
        selectConversation(chatId);
      }
    }
  }, [pathname, clearActiveConversation, selectConversation]);

  return <ChatWindow />;
}
