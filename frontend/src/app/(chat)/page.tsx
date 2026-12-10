"use client";

import { useEffect } from "react";
import ChatWindow from "@/components/chat/ChatWindow";
import { useChatStore } from "@/store/useChatStore";

export default function HomePage() {
  const clearActiveConversation = useChatStore((s) => s.clearActiveConversation);

  useEffect(() => {
    clearActiveConversation();
  }, [clearActiveConversation]);

  return <ChatWindow />;
}
