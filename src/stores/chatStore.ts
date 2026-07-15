import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  Message,
  Conversation,
  Agent,
  Attachment,
  KnowledgeBase,
  SearchResult,
} from "@/components/chat/types";

interface OfficeContext {
  totalAgents: number;
  activeAgents: number;
  totalTasks: number;
  pendingTasks: number;
  completedTasks: number;
  knowledgeBases: number;
  hasData: boolean;
}

interface ChatState {
  agents: Agent[];
  selectedAgent: Agent | null;
  messages: Message[];
  input: string;
  isLoading: boolean;
  isGenerating: boolean;
  copiedId: string | null;
  messageFeedback: Record<string, "positive" | "negative">;

  conversations: Conversation[];
  currentConversationId: string | null;
  showHistory: boolean;
  conversationSearchQuery: string;

  attachments: Attachment[];
  isDragging: boolean;

  showSearchPanel: boolean;
  searchQuery: string;
  isSearching: boolean;
  searchResults: SearchResult[];

  showKnowledgePanel: boolean;
  knowledgeBases: KnowledgeBase[];
  selectedKnowledgeBase: KnowledgeBase | null;
  knowledgeSearchQuery: string;
  knowledgeResults: any[];
  isSearchingKnowledge: boolean;

  sidebarCollapsed: boolean;
  showQuickCommands: boolean;
  tokenUsage: { total: number; limit: number };
  isFullscreen: boolean;
  isVoiceRecording: boolean;
  isLoadingMessages: boolean;

  officeContext: OfficeContext | null;
  activeModelInfo: { name: string; provider: string } | null;
  showContextPanel: boolean;
  autoInvokeResult: { intent: string; skill: string; message: string } | null;
  collaborationMode: 'auto' | 'normal' | 'collaboration';

  abortController: AbortController | null;

  taskUpdateTrigger: number;
  lastTaskUpdateTime: number | null;

  setAgents: (agents: Agent[]) => void;
  setSelectedAgent: (agent: Agent | null) => void;
  setMessages: (messages: Message[] | ((prev: Message[]) => Message[])) => void;
  addMessage: (message: Message) => void;
  updateMessage: (id: string, updates: Partial<Message>) => void;
  setInput: (input: string) => void;
  setIsLoading: (loading: boolean) => void;
  setIsGenerating: (generating: boolean) => void;
  setCopiedId: (id: string | null) => void;
  setMessageFeedback: (feedback: Record<string, "positive" | "negative">) => void;

  setConversations: (
    convs: Conversation[] | ((prev: Conversation[]) => Conversation[])
  ) => void;
  setCurrentConversationId: (id: string | null) => void;
  setShowHistory: (show: boolean) => void;
  setConversationSearchQuery: (query: string) => void;

  setAttachments: (
    attachments: Attachment[] | ((prev: Attachment[]) => Attachment[])
  ) => void;
  setIsDragging: (dragging: boolean) => void;

  setShowSearchPanel: (show: boolean) => void;
  setSearchQuery: (query: string) => void;
  setIsSearching: (searching: boolean) => void;
  setSearchResults: (results: SearchResult[]) => void;

  setShowKnowledgePanel: (show: boolean) => void;
  setKnowledgeBases: (kbs: KnowledgeBase[]) => void;
  setSelectedKnowledgeBase: (kb: KnowledgeBase | null) => void;
  setKnowledgeSearchQuery: (query: string) => void;
  setKnowledgeResults: (results: any[]) => void;
  setIsSearchingKnowledge: (searching: boolean) => void;

  setSidebarCollapsed: (collapsed: boolean) => void;
  setShowQuickCommands: (show: boolean) => void;
  setTokenUsage: (usage: { total: number; limit: number }) => void;
  setIsFullscreen: (fullscreen: boolean) => void;
  setIsVoiceRecording: (recording: boolean) => void;
  setIsLoadingMessages: (loading: boolean) => void;

  setOfficeContext: (ctx: OfficeContext | null) => void;
  setActiveModelInfo: (info: { name: string; provider: string } | null) => void;
  setShowContextPanel: (show: boolean) => void;
  setAutoInvokeResult: (
    result: { intent: string; skill: string; message: string } | null
  ) => void;
  setCollaborationMode: (mode: 'auto' | 'normal' | 'collaboration') => void;

  setAbortController: (controller: AbortController | null) => void;
  triggerTaskUpdate: () => void;
  setLastTaskUpdateTime: (time: number | null) => void;
  stopGeneration: () => void;

  resetChat: (agent?: Agent) => void;
}

const generateTitle = (message: string): string => {
  const cleaned = message
    .replace(
      /[？?！!。.，,、；;：:""''""''（）()\[\]【】{}《》<>]/g,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();

  const stopWords = [
    "请",
    "帮我",
    "我想",
    "请问",
    "能不能",
    "可以",
    "如何",
    "怎么",
    "什么",
    "为什么",
    "是不是",
    "有没有",
    "一下",
    "一个",
    "这个",
    "那个",
    "的话",
    "关于",
    "对于",
    "现在",
    "目前",
    "刚才",
    "刚刚",
    "你好",
    "您好",
    "谢谢",
    "感谢",
  ];
  let title = cleaned;
  for (const sw of stopWords) {
    if (title.startsWith(sw)) {
      title = title.slice(sw.length).trim();
    }
  }

  const maxLen = 20;
  if (title.length <= maxLen) return title || cleaned.slice(0, maxLen);

  const clauses = title.split(/[，,、；;！!？?]/);
  if (
    clauses.length > 1 &&
    clauses[0].length <= maxLen &&
    clauses[0].length >= 4
  ) {
    return clauses[0].trim();
  }

  return title.slice(0, maxLen);
};

export const useChatStore = create<ChatState>()(
  persist(
    (set, get) => ({
      agents: [],
      selectedAgent: null,
      messages: [],
      input: "",
      isLoading: false,
      isGenerating: false,
      copiedId: null,
      messageFeedback: {},

      conversations: [],
      currentConversationId: null,
      showHistory: true,
      conversationSearchQuery: "",

      attachments: [],
      isDragging: false,

      showSearchPanel: false,
      searchQuery: "",
      isSearching: false,
      searchResults: [],

      showKnowledgePanel: false,
      knowledgeBases: [],
      selectedKnowledgeBase: null,
      knowledgeSearchQuery: "",
      knowledgeResults: [],
      isSearchingKnowledge: false,

      sidebarCollapsed: false,
      showQuickCommands: false,
      tokenUsage: { total: 0, limit: 100000 },
      isFullscreen: false,
      isVoiceRecording: false,
      isLoadingMessages: false,

      officeContext: null,
      activeModelInfo: null,
      showContextPanel: false,
      autoInvokeResult: null,
      collaborationMode: 'auto',

      abortController: null,

      taskUpdateTrigger: 0,
      lastTaskUpdateTime: null,

      setAgents: (agents) => set({ agents }),
      setSelectedAgent: (selectedAgent) => set({ selectedAgent }),
      setMessages: (messages) =>
        set({
          messages:
            typeof messages === "function"
              ? messages(get().messages)
              : messages,
        }),
      addMessage: (message) =>
        set({ messages: [...get().messages, message] }),
      updateMessage: (id, updates) =>
        set({
          messages: get().messages.map((m) =>
            m.id === id ? { ...m, ...updates } : m
          ),
        }),
      setInput: (input) => set({ input }),
      setIsLoading: (isLoading) => set({ isLoading }),
      setIsGenerating: (isGenerating) => set({ isGenerating }),
      setCopiedId: (copiedId) => set({ copiedId }),
      setMessageFeedback: (messageFeedback) => set({ messageFeedback }),

      setConversations: (conversations) =>
        set({
          conversations:
            typeof conversations === "function"
              ? conversations(get().conversations)
              : conversations,
        }),
      setCurrentConversationId: (currentConversationId) =>
        set({ currentConversationId }),
      setShowHistory: (showHistory) => set({ showHistory }),
      setConversationSearchQuery: (conversationSearchQuery) =>
        set({ conversationSearchQuery }),

      setAttachments: (attachments) =>
        set({
          attachments:
            typeof attachments === "function"
              ? attachments(get().attachments)
              : attachments,
        }),
      setIsDragging: (isDragging) => set({ isDragging }),

      setShowSearchPanel: (showSearchPanel) => set({ showSearchPanel }),
      setSearchQuery: (searchQuery) => set({ searchQuery }),
      setIsSearching: (isSearching) => set({ isSearching }),
      setSearchResults: (searchResults) => set({ searchResults }),

      setShowKnowledgePanel: (showKnowledgePanel) =>
        set({ showKnowledgePanel }),
      setKnowledgeBases: (knowledgeBases) => set({ knowledgeBases }),
      setSelectedKnowledgeBase: (selectedKnowledgeBase) =>
        set({ selectedKnowledgeBase }),
      setKnowledgeSearchQuery: (knowledgeSearchQuery) =>
        set({ knowledgeSearchQuery }),
      setKnowledgeResults: (knowledgeResults) => set({ knowledgeResults }),
      setIsSearchingKnowledge: (isSearchingKnowledge) =>
        set({ isSearchingKnowledge }),

      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      setShowQuickCommands: (showQuickCommands) => set({ showQuickCommands }),
      setTokenUsage: (tokenUsage) => set({ tokenUsage }),
      setIsFullscreen: (isFullscreen) => set({ isFullscreen }),
      setIsVoiceRecording: (isVoiceRecording) => set({ isVoiceRecording }),
      setIsLoadingMessages: (isLoadingMessages) => set({ isLoadingMessages }),

      setOfficeContext: (officeContext) => set({ officeContext }),
      setActiveModelInfo: (activeModelInfo) => set({ activeModelInfo }),
      setShowContextPanel: (showContextPanel) => set({ showContextPanel }),
      setAutoInvokeResult: (autoInvokeResult) => set({ autoInvokeResult }),
      setCollaborationMode: (collaborationMode) => set({ collaborationMode }),

      setAbortController: (abortController) => set({ abortController }),
      triggerTaskUpdate: () => {
        set({ taskUpdateTrigger: Date.now(), lastTaskUpdateTime: Date.now() });
      },
      setLastTaskUpdateTime: (time) => set({ lastTaskUpdateTime: time }),
      stopGeneration: () => {
        const { abortController } = get();
        if (abortController) {
          abortController.abort();
          set({ abortController: null });
        }
        set({ isLoading: false, isGenerating: false });
      },

      resetChat: (agent) => {
        const currentAgent = agent || get().selectedAgent;
        if (!currentAgent) return;

        const officeContext = get().officeContext;
        const contextNote = officeContext
          ? `\n- **${officeContext.activeAgents}** 位智能体在线\n- **${officeContext.pendingTasks}** 个进行中任务\n- **${officeContext.knowledgeBases}** 个知识库可用`
          : "";

        set({
          messages: [
            {
              id: `welcome_new_${Date.now()}`,
              role: "assistant",
              content: `👋 您好！我是 **${currentAgent.name}**，您的${currentAgent.role}。\n\n我可以帮您完成以下工作：\n- 创建和管理任务\n- 创建自定义智能体\n- 查看团队工作状态\n- 协调多智能体协作${contextNote}\n\n有什么我可以帮您的吗？`,
              timestamp: new Date("2024-01-01T00:00:00.000Z"),
            },
          ],
          currentConversationId: null,
          attachments: [],
          isLoading: false,
          isGenerating: false,
        });
      },
    }),
    {
      name: "zaep-chat-store",
      partialize: (state) => ({
        conversations: state.conversations,
        currentConversationId: state.currentConversationId,
        tokenUsage: state.tokenUsage,
        sidebarCollapsed: state.sidebarCollapsed,
      }),
    }
  )
);

export const saveConversation = async (
  firstMessage: string,
  lastResponse: string,
  agent: Agent,
  messages: Message[],
  currentConversationId: string | null,
  setCurrentConversationId: (id: string) => void,
  setConversations: (
    updater: (prev: Conversation[]) => Conversation[]
  ) => void
) => {
  try {
    const title = generateTitle(firstMessage);
    const messagesPayload = messages.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      timestamp:
        m.timestamp instanceof Date
          ? m.timestamp.toISOString()
          : new Date(m.timestamp).toISOString(),
      toolResults: m.toolResults,
      attachments: m.attachments,
    }));

    let res;
    if (currentConversationId) {
      res = await fetch(`/api/conversations/${currentConversationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          lastMessage: lastResponse.slice(0, 100),
          messages: messagesPayload,
        }),
      });
    } else {
      res = await fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          agentId: agent.id,
          agentName: agent.name,
          lastMessage: lastResponse.slice(0, 100),
          messages: messagesPayload,
        }),
      });
    }

    if (res.ok) {
      const data = await res.json();
      if (data.success && data.conversation) {
        const newConvId =
          data.conversation.id ||
          `conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const formattedConversation = {
          ...data.conversation,
          id: newConvId,
          timestamp: new Date(data.conversation.timestamp),
        };
        setCurrentConversationId(newConvId);

        if (currentConversationId) {
          setConversations((prev) => {
            const filtered = prev.filter(
              (conv) => conv.id !== currentConversationId
            );
            if (filtered.some((conv) => conv.id === newConvId)) {
              return filtered;
            }
            return [formattedConversation, ...filtered.slice(0, 19)];
          });
        } else {
          setConversations((prev) => {
            if (prev.some((conv) => conv.id === newConvId)) {
              return prev;
            }
            return [formattedConversation, ...prev.slice(0, 19)];
          });
        }
      }
    }
  } catch (e) {
    console.error("保存对话失败:", e);
  }
};

export { generateTitle };
