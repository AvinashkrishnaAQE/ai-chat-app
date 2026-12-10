import ChatSessionView from "@/components/chat/ChatSessionView";

export default async function ChatSessionPage({
  params,
}: {
  params: Promise<{ chatId: string }>;
}) {
  const { chatId } = await params;
  return <ChatSessionView chatId={chatId} />;
}
