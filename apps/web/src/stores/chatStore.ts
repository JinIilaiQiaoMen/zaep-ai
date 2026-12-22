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
  /** 按智能体隔离的会话快照（内存态，切换智能体时保存/恢复） */
  agentSessions: Record<string, { messages: Message[]; currentConversationId: string | null }>;
  input: string;

  isLoading: boolean;
  isGenerating: boolean;
  copiedId: string | null;
  messageFeedback: Record<string, "positive" | "negative">;

  conversations: Conversation[];
  currentConversationId: string | null;
  /** 当前会话缓存归属的账号；用于登录/切换账号时判断是否需要清空本地缓存 */
  activeUserId: string | null;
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
  /**
   * 同步当前登录账号。账号变化时清空会话相关缓存，避免上一个账号的对话串到当前账号下；
   * 同一账号重复登录不做清空，本地缓存可直接复用并随后由服务端结果校正。
   */
  setActiveUserId: (userId: string | null) => void;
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
  /** 切换智能体：保存当前会话快照，恢复目标智能体自己的历史 */
  switchAgent: (agent: Agent) => void;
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

const buildWelcomeMessage = (
  agent: Agent,
  officeContext: OfficeContext | null
): Message => {
  const contextNote = officeContext
    ? `\n- **${officeContext.activeAgents}** 位智能体在线\n- **${officeContext.pendingTasks}** 个进行中任务\n- **${officeContext.knowledgeBases}** 个知识库可用`
    : "";
  return {
    id: `welcome_new_${Date.now()}`,
    role: "assistant",
    content: `👋 您好！我是 **${agent.name}**，您的${agent.role}。\n\n我可以帮您完成以下工作：\n- 创建和管理任务\n- 创建自定义智能体\n- 查看团队工作状态\n- 协调多智能体协作${contextNote}\n\n有什么我可以帮您的吗？`,
    timestamp: new Date("2024-01-01T00:00:00.000Z"),
  };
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

      agentSessions: {},

      conversations: [],
      currentConversationId: null,
      activeUserId: null,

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
      setActiveUserId: (userId) => {
        const prevUserId = get().activeUserId;
        if (prevUserId === userId) return;
        // 仅当「已存在其他账号」或「登出」时才丢弃缓存；
        // 首次从 null 绑定到具体账号时无需清空，避免清掉刚拉取的数据。
        if (prevUserId) {
          set({
            activeUserId: userId,
            conversations: [],
            currentConversationId: null,
            messages: [],
            agentSessions: {},
            isLoadingMessages: false,
            input: "",
            attachments: [],
          });
          return;
        }
        set({ activeUserId: userId });
      },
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

        const nextSessions = { ...get().agentSessions };
        delete nextSessions[currentAgent.id];

        set({
          messages: [buildWelcomeMessage(currentAgent, get().officeContext)],
          currentConversationId: null,
          attachments: [],
          isLoading: false,
          isGenerating: false,
          agentSessions: nextSessions,
        });
      },

      switchAgent: (agent) => {
        const { selectedAgent, messages, currentConversationId, agentSessions } = get();
        if (selectedAgent && selectedAgent.id === agent.id) return;

        // 先保存当前智能体的会话快照，再恢复目标智能体的历史
        const nextSessions = { ...agentSessions };
        if (selectedAgent) {
          nextSessions[selectedAgent.id] = { messages, currentConversationId };
        }
        const saved = nextSessions[agent.id];

        set({
          selectedAgent: agent,
          agentSessions: nextSessions,
          messages:
            saved && saved.messages.length > 0
              ? saved.messages
              : [buildWelcomeMessage(agent, get().officeContext)],
          currentConversationId: saved ? saved.currentConversationId : null,
          attachments: [],
          input: "",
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
        activeUserId: state.activeUserId,
        tokenUsage: state.tokenUsage,
        sidebarCollapsed: state.sidebarCollapsed,
      }),
    }
  )
);

export interface SaveConversationResult {
  ok: boolean;
  error?: string;
  conversationId?: string;
}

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
): Promise<SaveConversationResult> => {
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

    const createConversation = () =>
      fetch("/api/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title,
          agentId: agent.id,
          agentName: agent.name,
          lastMessage: lastResponse.slice(0, 100),
          messages: messagesPayload,
        }),
      });

    let res: Response;
    if (currentConversationId) {
      res = await fetch(`/api/conversations/${currentConversationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title,
          lastMessage: lastResponse.slice(0, 100),
          messages: messagesPayload,
        }),
      });

      // 目标会话已不存在，或不属于当前账号（例如切换过账号）→ 回退为新建，
      // 否则本轮消息会静默丢失。
      if (res.status === 404 || res.status === 401) {
        res = await createConversation();
      }
    } else {
      res = await createConversation();
    }

    if (!res.ok) {
      const message = res.status === 401 ? "登录状态已失效，本次对话未保存" : `保存失败（HTTP ${res.status}）`;
      console.error("[saveConversation]", message);
      return { ok: false, error: message };
    }

    const data = await res.json();
    if (!data.success || !data.conversation) {
      return { ok: false, error: data.error || "保存失败" };
    }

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

    return { ok: true, conversationId: newConvId };
  } catch (e) {
    console.error("保存对话失败:", e);
    return { ok: false, error: e instanceof Error ? e.message : "网络异常，本次对话未保存" };
  }
};

export { generateTitle };
