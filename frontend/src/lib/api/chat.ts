import { apiRequest } from "./client";

export interface ModelInfo {
  id: string;
  label: string;
}

export interface ConversationListItem {
  id: string;
  title: string;
  model: string | null;
  updated_at: string;
  is_pinned: boolean;
  pinned_at: string | null;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  model: string | null;
  created_at: string;
}

export interface StreamCallbacks {
  onToken: (chunk: string) => void;
  onDone: (payload: { assistant_message: Message; conversation_title: string }) => void;
  onError: (detail: string) => void;
}

export interface BulkDeleteResult {
  deleted_ids: string[];
  deleted_count: number;
}

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "Request failed." }));
    throw new Error(err.detail);
  }
  return res.json();
}

export const chatApi = {
  listModels: () => apiRequest("/chats/models").then((r) => handle<ModelInfo[]>(r)),

  listConversations: () => apiRequest("/chats").then((r) => handle<ConversationListItem[]>(r)),

  createConversation: (model?: string) =>
    apiRequest("/chats", {
      method: "POST",
      body: JSON.stringify(model ? { model } : {}),
    }).then((r) => handle<ConversationListItem>(r)),

  getConversation: (id: string) =>
    apiRequest(`/chats/${id}`).then((r) =>
      handle<{
        id: string;
        title: string;
        model: string | null;
        is_pinned: boolean;
        pinned_at: string | null;
        messages: Message[];
      }>(r)
    ),

  deleteConversation: async (id: string): Promise<void> => {
    const res = await apiRequest(`/chats/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: "Failed to delete chat." }));
      throw new Error(err.detail || "Failed to delete chat.");
    }
  },

  renameConversation: (id: string, title: string) =>
    apiRequest(`/chats/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ title }),
    }).then((r) => handle<ConversationListItem>(r)),

  pinConversation: (id: string, is_pinned: boolean) =>
    apiRequest(`/chats/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ is_pinned }),
    }).then((r) => handle<ConversationListItem>(r)),

  deleteConversations: (ids: string[]) =>
    apiRequest("/chats/bulk-delete", {
      method: "POST",
      body: JSON.stringify({ ids }),
    }).then((r) => handle<BulkDeleteResult>(r)),

  sendMessageStream: async (
    conversationId: string,
    content: string,
    model: string,
    callbacks: StreamCallbacks,
    signal?: AbortSignal
  ): Promise<void> => {
    let completed = false;
    try {
      const res = await apiRequest(`/chats/${conversationId}/messages`, {
        method: "POST",
        headers: { Accept: "text/event-stream" },
        body: JSON.stringify({ content, model }),
        signal,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: "Request failed." }));
        callbacks.onError(err.detail || "Request failed.");
        return;
      }

      if (!res.body) {
        callbacks.onError("Streaming is not supported in this browser.");
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      const processBlock = (rawBlock: string) => {
        const block = rawBlock.replace(/\r/g, "");
        if (!block.trim()) return;

        let eventType = "message";
        const dataLines: string[] = [];
        for (const line of block.split("\n")) {
          if (line.startsWith("event:")) {
            eventType = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            dataLines.push(line.slice(5).trimStart());
          }
        }
        if (dataLines.length === 0) return;

        const payload = JSON.parse(dataLines.join("\n"));
        if (eventType === "token") {
          callbacks.onToken(payload.content);
        } else if (eventType === "done") {
          completed = true;
          callbacks.onDone(payload);
        } else if (eventType === "error") {
          completed = true;
          callbacks.onError(payload.detail || "Something went wrong.");
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (value) {
          buffer += decoder.decode(value, { stream: !done });
          let boundary = buffer.search(/\r?\n\r?\n/);
          while (boundary !== -1) {
            const rawBlock = buffer.slice(0, boundary);
            const sepMatch = buffer.slice(boundary).match(/^\r?\n\r?\n/);
            const sepLen = sepMatch ? sepMatch[0].length : 2;
            buffer = buffer.slice(boundary + sepLen);
            processBlock(rawBlock);
            boundary = buffer.search(/\r?\n\r?\n/);
          }
        }
        if (done) break;
      }

      buffer += decoder.decode();
      if (buffer.trim()) {
        processBlock(buffer);
      }

      if (!completed && !signal?.aborted) {
        callbacks.onError("Stream ended unexpectedly.");
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (!completed) {
        callbacks.onError(err instanceof Error ? err.message : "Failed to send message.");
      }
    }
  },
};