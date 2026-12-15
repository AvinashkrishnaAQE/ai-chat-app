import { create } from "zustand";
import { chatApi, ConversationListItem, Message, ModelInfo } from "@/lib/api/chat";

let activeStreamController: AbortController | null = null;

export const DEFAULT_MODEL_ID = "openai/gpt-6-luna";

function sortConversations(items: ConversationListItem[]): ConversationListItem[] {
  return [...items].sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) {
      return a.is_pinned ? -1 : 1;
    }
    if (a.is_pinned && b.is_pinned) {
      const aPinned = a.pinned_at ? new Date(a.pinned_at).getTime() : 0;
      const bPinned = b.pinned_at ? new Date(b.pinned_at).getTime() : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
    }
    return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
  });
}

interface ChatState {
  conversations: ConversationListItem[];
  activeConversationId: string | null;
  messagesByConversation: Record<string, Message[]>;
  streamingContent: string;
  isStreaming: boolean;
  connectionError: string | null;
  loadingConversations: boolean;
  loadingMessages: boolean;
  startingConversation: boolean;
  availableModels: ModelInfo[];
  selectedModel: string;
  modelsRequested: boolean;
  draftInput: string;

  loadModels: () => Promise<void>;
  setSelectedModel: (modelId: string) => void;
  setDraftInput: (value: string) => void;
  loadConversations: () => Promise<void>;
  clearActiveConversation: () => void;
  resetChatState: () => void;
  startNewConversation: (firstMessage?: string) => Promise<string | null>;
  selectConversation: (id: string) => Promise<void>;
  sendMessage: (content: string, options?: { skipOptimisticUserMsg?: boolean }) => Promise<void>;
  renameConversation: (id: string, title: string) => Promise<void>;
  pinConversation: (id: string, is_pinned: boolean) => Promise<void>;
  deleteConversation: (id: string) => Promise<void>;
  deleteConversations: (ids: string[]) => Promise<void>;
}

export const useChatStore = create<ChatState>((set, get) => ({
  conversations: [],
  activeConversationId: null,
  messagesByConversation: {},
  streamingContent: "",
  isStreaming: false,
  connectionError: null,
  loadingConversations: false,
  loadingMessages: false,
  startingConversation: false,
  availableModels: [{ id: DEFAULT_MODEL_ID, label: DEFAULT_MODEL_ID }],
  selectedModel: DEFAULT_MODEL_ID,
  modelsRequested: false,
  draftInput: "",

  loadModels: async () => {
    if (get().modelsRequested) return;
    set({ modelsRequested: true });
    try {
      const models = await chatApi.listModels();
      if (models.length > 0) {
        const current = get().selectedModel;
        const validCurrent = models.some((m) => m.id === current) ? current : models[0].id;
        set({ availableModels: models, selectedModel: validCurrent });
      }
    } catch {
      // Keep the default model visible if fetching the catalog fails
    }
  },

  setSelectedModel: (modelId: string) => set({ selectedModel: modelId }),
  setDraftInput: (value: string) => set({ draftInput: value }),

  loadConversations: async () => {
    set({ loadingConversations: true });
    try {
      const conversations = await chatApi.listConversations();
      set({ conversations });
    } finally {
      set({ loadingConversations: false });
    }
  },

  clearActiveConversation: () => {
    activeStreamController?.abort();
    activeStreamController = null;
    set({
      activeConversationId: null,
      streamingContent: "",
      isStreaming: false,
      loadingMessages: false,
      connectionError: null,
    });
  },

  resetChatState: () => {
    activeStreamController?.abort();
    activeStreamController = null;
    set({
      conversations: [],
      activeConversationId: null,
      messagesByConversation: {},
      streamingContent: "",
      isStreaming: false,
      loadingConversations: false,
      loadingMessages: false,
      startingConversation: false,
      connectionError: null,
      draftInput: "",
    });
  },

  startNewConversation: async (firstMessage?: string) => {
    if (get().startingConversation) return null;
    activeStreamController?.abort();
    activeStreamController = null;

    const selectedModel = get().selectedModel || DEFAULT_MODEL_ID;
    const pendingKey = firstMessage ? `pending-${crypto.randomUUID()}` : null;

    if (pendingKey && firstMessage) {
      const optimisticUserMsg: Message = {
        id: crypto.randomUUID(),
        role: "user",
        content: firstMessage,
        model: null,
        created_at: new Date().toISOString(),
      };
      set((state) => ({
        startingConversation: true,
        activeConversationId: pendingKey,
        messagesByConversation: {
          ...state.messagesByConversation,
          [pendingKey]: [optimisticUserMsg],
        },
        streamingContent: "",
        isStreaming: true,
        connectionError: null,
        draftInput: "",
      }));
    } else {
      set({ startingConversation: true, connectionError: null });
    }

    let conversation: ConversationListItem;
    try {
      conversation = await chatApi.createConversation(selectedModel);
    } catch (err) {
      set((state) => {
        const rest = { ...state.messagesByConversation };
        if (pendingKey) {
          delete rest[pendingKey];
        }
        const stillOnPending = pendingKey && state.activeConversationId === pendingKey;
        return {
          startingConversation: false,
          messagesByConversation: rest,
          activeConversationId: stillOnPending ? null : state.activeConversationId,
          isStreaming: stillOnPending ? false : state.isStreaming,
          streamingContent: stillOnPending ? "" : state.streamingContent,
          draftInput: stillOnPending && firstMessage ? firstMessage : state.draftInput,
          connectionError: err instanceof Error ? err.message : "Failed to create conversation.",
        };
      });
      return null;
    }

    if (pendingKey && get().activeConversationId !== pendingKey) {
      set((state) => {
        const rest = { ...state.messagesByConversation };
        delete rest[pendingKey];
        return {
          startingConversation: false,
          conversations: sortConversations([conversation, ...state.conversations]),
          messagesByConversation: { ...rest, [conversation.id]: [] },
        };
      });
      return null;
    }

    set((state) => {
      const rest = { ...state.messagesByConversation };
      const pendingMessages = pendingKey ? (rest[pendingKey] ?? []) : [];
      if (pendingKey) {
        delete rest[pendingKey];
      }
      return {
        conversations: sortConversations([conversation, ...state.conversations]),
        messagesByConversation: { ...rest, [conversation.id]: pendingMessages },
        selectedModel:
          state.availableModels.some((m) => m.id === conversation.model) && conversation.model
            ? conversation.model
            : state.selectedModel,
        activeConversationId: conversation.id,
        streamingContent: "",
        isStreaming: Boolean(firstMessage),
        startingConversation: false,
        draftInput: firstMessage ? "" : state.draftInput,
      };
    });

    if (firstMessage) {
      if (typeof window !== "undefined") {
        window.history.pushState(null, "", `/q/${conversation.id}`);
      }
      await get().sendMessage(firstMessage, { skipOptimisticUserMsg: true });
    }

    return conversation.id;
  },

  selectConversation: async (id: string) => {
    activeStreamController?.abort();
    activeStreamController = null;
    set({
      activeConversationId: id,
      streamingContent: "",
      isStreaming: false,
      connectionError: null,
    });

    if (!get().messagesByConversation[id]) {
      set({ loadingMessages: true });
      try {
        const detail = await chatApi.getConversation(id);
        set((state) => {
          const validDetailModel =
            detail.model && state.availableModels.some((m) => m.id === detail.model)
              ? detail.model
              : null;
          return {
            messagesByConversation: { ...state.messagesByConversation, [id]: detail.messages },
            selectedModel:
              state.activeConversationId === id ? (validDetailModel ?? state.selectedModel) : state.selectedModel,
          };
        });
      } catch (err) {
        if (get().activeConversationId === id) {
          set({
            connectionError: err instanceof Error ? err.message : "Failed to load conversation.",
          });
        }
      } finally {
        if (get().activeConversationId === id) {
          set({ loadingMessages: false });
        }
      }
    }
  },

  sendMessage: async (content: string, options?: { skipOptimisticUserMsg?: boolean }) => {
    const { activeConversationId, selectedModel } = get();
    if (!activeConversationId) return;

    activeStreamController?.abort();
    const controller = new AbortController();
    activeStreamController = controller;

    const conversationId = activeConversationId;

    set((state) => {
      const existing = state.messagesByConversation[conversationId] ?? [];
      const nextMessages = options?.skipOptimisticUserMsg
        ? existing
        : [
            ...existing,
            {
              id: crypto.randomUUID(),
              role: "user" as const,
              content,
              model: null,
              created_at: new Date().toISOString(),
            },
          ];
      return {
        messagesByConversation: {
          ...state.messagesByConversation,
          [conversationId]: nextMessages,
        },
        isStreaming: true,
        streamingContent: "",
        connectionError: null,
        draftInput: "",
      };
    });

    await chatApi.sendMessageStream(
      conversationId,
      content,
      selectedModel || DEFAULT_MODEL_ID,
      {
        onToken: (chunk) => {
          if (get().activeConversationId !== conversationId) return;
          set((state) => ({ streamingContent: state.streamingContent + chunk }));
        },
        onDone: ({ assistant_message, conversation_title }) => {
          set((state) => {
            const existing = state.messagesByConversation[conversationId] ?? [];
            return {
              messagesByConversation: {
                ...state.messagesByConversation,
                [conversationId]: [...existing, assistant_message],
              },
              streamingContent:
                state.activeConversationId === conversationId ? "" : state.streamingContent,
              isStreaming:
                state.activeConversationId === conversationId ? false : state.isStreaming,
              conversations: sortConversations(
                state.conversations.map((c) =>
                  c.id === conversationId
                    ? {
                        ...c,
                        title: conversation_title,
                        model: assistant_message.model ?? c.model,
                        updated_at: assistant_message.created_at,
                      }
                    : c
                )
              ),
            };
          });
        },
        onError: (detail) => {
          if (get().activeConversationId !== conversationId) return;
          set({ connectionError: detail, isStreaming: false, streamingContent: "" });
        },
      },
      controller.signal
    );

    if (activeStreamController === controller) {
      activeStreamController = null;
    }
  },

  renameConversation: async (id: string, title: string) => {
    const trimmed = title.trim();
    if (!trimmed) return;
    const updated = await chatApi.renameConversation(id, trimmed);
    set((state) => ({
      conversations: state.conversations.map((c) =>
        c.id === id ? { ...c, title: updated.title } : c
      ),
    }));
  },

  pinConversation: async (id: string, is_pinned: boolean) => {
    const updated = await chatApi.pinConversation(id, is_pinned);
    set((state) => ({
      conversations: sortConversations(
        state.conversations.map((c) =>
          c.id === id
            ? { ...c, is_pinned: updated.is_pinned, pinned_at: updated.pinned_at }
            : c
        )
      ),
    }));
  },

  deleteConversation: async (id: string) => {
    await chatApi.deleteConversation(id);
    if (get().activeConversationId === id) {
      activeStreamController?.abort();
      activeStreamController = null;
    }
    set((state) => {
      const rest = { ...state.messagesByConversation };
      delete rest[id];
      return {
        conversations: state.conversations.filter((c) => c.id !== id),
        messagesByConversation: rest,
        activeConversationId: state.activeConversationId === id ? null : state.activeConversationId,
      };
    });
  },

  deleteConversations: async (ids: string[]) => {
    if (ids.length === 0) return;
    const result = await chatApi.deleteConversations(ids);
    const deletedSet = new Set(result.deleted_ids.length > 0 ? result.deleted_ids : ids);
    const activeId = get().activeConversationId;
    if (activeId && deletedSet.has(activeId)) {
      activeStreamController?.abort();
      activeStreamController = null;
    }
    set((state) => {
      const nextMessages = { ...state.messagesByConversation };
      for (const deletedId of deletedSet) {
        delete nextMessages[deletedId];
      }
      return {
        conversations: state.conversations.filter((c) => !deletedSet.has(c.id)),
        messagesByConversation: nextMessages,
        activeConversationId:
          state.activeConversationId && deletedSet.has(state.activeConversationId)
            ? null
            : state.activeConversationId,
      };
    });
  },
}));