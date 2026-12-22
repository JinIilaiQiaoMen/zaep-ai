"use client";

import { useRef, useEffect, useCallback, Suspense, useState } from "react";
import { toast } from "sonner";
import { usePageTitle } from "@/components/layout";
import { Loader2, Upload } from "lucide-react";
import { VirtualMessageList } from "@/components/chat/VirtualMessageList";
import { ChatToolbar } from "@/components/chat/ChatToolbar";
import { ChatInput } from "@/components/chat/ChatInput";
import { ContextPanel } from "@/components/chat/ContextPanel";
import FileUploadArea from "@/components/chat/FileUploadArea";
import QuickCommandPanel from "@/components/chat/QuickCommandPanel";
import ConversationSidebar from "@/components/chat/ConversationSidebar";
import { CreateTaskDialog } from "@/components/chat/CreateTaskDialog";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { cn } from "@/lib/utils";
import { fetchWithAuth } from "@/lib/api-client";
import { defaultAgents, type Message, type Agent, type Attachment, type KnowledgeResult, type CollaborationData } from "@/components/chat/types";
import { useChatStore, saveConversation } from "@/stores/chatStore";

function ChatContent() {
  const {
    agents,
    selectedAgent,
    messages,
    input,
    isLoading,
    isGenerating,
    messageFeedback,
    conversations,
    currentConversationId,
    conversationSearchQuery,
    attachments,
    isDragging,
    showSearchPanel,
    searchQuery,
    isSearching,
    searchResults,
    showKnowledgePanel,
    knowledgeBases,
    selectedKnowledgeBase,
    knowledgeSearchQuery,
    knowledgeResults,
    isSearchingKnowledge,
    sidebarCollapsed,
    showQuickCommands,
    tokenUsage,
    isFullscreen,
    isVoiceRecording,
    isLoadingMessages,
    officeContext,
    activeModelInfo,
    showContextPanel,
    autoInvokeResult,
    collaborationMode,
    setAgents,
    setSelectedAgent,
    setMessages,
    updateMessage,
    setInput,
    setIsLoading,
    setIsGenerating,
    setMessageFeedback,
    setConversations,
    setCurrentConversationId,
    setShowHistory,
    setConversationSearchQuery,
    setAttachments,
    setIsDragging,
    setShowSearchPanel,
    setSearchQuery,
    setIsSearching,
    setSearchResults,
    setShowKnowledgePanel,
    setKnowledgeBases,
    setSelectedKnowledgeBase,
    setKnowledgeSearchQuery,
    setKnowledgeResults,
    setIsSearchingKnowledge,
    setSidebarCollapsed,
    setShowQuickCommands,
    setIsFullscreen,
    setIsVoiceRecording,
    setIsLoadingMessages,
    setOfficeContext,
    setActiveModelInfo,
    setShowContextPanel,
    setAutoInvokeResult,
    setCollaborationMode,
    setAbortController,
  stopGeneration,
  resetChat,
  switchAgent,
  triggerTaskUpdate,
} = useChatStore();

  const isLoadingConversationsRef = useRef(false);
  const agentsRequestVersion = useRef(0);
  const conversationsRequestVersion = useRef(0);
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);

  interface SpeechRecognitionLike {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onstart?: () => void;
    onresult?: (event: { resultIndex: number; results: Array<{ [key: number]: { transcript: string } }> }) => void;
    onend?: () => void;
    onerror?: (event: { error: string }) => void;
    start: () => void;
    stop: () => void;
  }
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const idCounterRef = useRef(0);

  const generateUniqueId = (prefix: string) => {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 11);
    const id = `${prefix}_${timestamp}_${random}_${idCounterRef.current++}`;
    if (idCounterRef.current > 999999) {
      idCounterRef.current = 0;
    }
    return id;
  };

  useEffect(() => {
    if (selectedAgent && messages.length === 0 && !currentConversationId) {
      const contextNote = officeContext
        ? `\n- **${officeContext.activeAgents}** 位智能体在线\n- **${officeContext.pendingTasks}** 个进行中任务\n- **${officeContext.knowledgeBases}** 个知识库可用`
        : "";
      setMessages([{
        id: `welcome_${selectedAgent.id}`,
        role: "assistant",
        content: `👋 您好！我是 **${selectedAgent.name}**，您的${selectedAgent.role}。\n\n我可以帮您完成以下工作：\n- 创建和管理任务\n- 创建自定义智能体\n- 查看团队工作状态\n- 协调多智能体协作${contextNote}\n\n有什么我可以帮您的吗？`,
        timestamp: new Date("2024-01-01T00:00:00.000Z"),
      }]);
    }
  }, [selectedAgent, messages.length, currentConversationId, officeContext, setMessages]);

  const isAbortError = (e: any): boolean => {
    if (!e) return false;
    if (e.name === "AbortError") return true;
    if (e.code === 20) return true;
    if (e instanceof DOMException && e.name === "AbortError") return true;
    if (typeof e === "object") {
      if (e.type === "abort") return true;
      if (e.aborted === true) return true;
      const signal = e.signal || e?.cause?.signal;
      if (signal instanceof AbortSignal && signal.aborted) {
        return true;
      }
      const errorCause = e.cause || e;
      if (errorCause.name === "AbortError" || errorCause.code === 20) {
        return true;
      }
    }
    return false;
  };

  const loadAgents = useCallback(async () => {
    const currentVersion = ++agentsRequestVersion.current;

    try {
      const res = await fetch("/api/agents");
      if (currentVersion !== agentsRequestVersion.current) return;
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.agents?.length > 0) {
          const formatted = data.agents.map((a: { id: string; name: string; role?: string; status: string; department?: string }) => ({
            id: a.id,
            name: a.name,
            role: a.role || "智能体",
            status: a.status === "active" ? "online" : "offline",
            department: a.department,
          }));
          setAgents(formatted);
          setSelectedAgent(formatted[0]);
          return;
        }
      }
    } catch (e: any) {
      console.error("加载智能体失败:", e);
    }
    if (currentVersion === agentsRequestVersion.current) {
      setAgents(defaultAgents);
      setSelectedAgent(defaultAgents[0]);
    }
  }, [setAgents, setSelectedAgent]);

  const loadConversations = useCallback(async () => {
    if (isLoadingConversationsRef.current) return;
    isLoadingConversationsRef.current = true;
    const currentVersion = ++conversationsRequestVersion.current;

    try {
      const res = await fetch("/api/conversations", { credentials: "include" });
      if (currentVersion !== conversationsRequestVersion.current) return;

      // 未登录：保留本地缓存，登录完成后再由上层触发同步
      if (res.status === 401) {
        return;
      }

      // 服务端异常：绝不能把空结果当作真实数据覆盖本地缓存，
      // 否则表现为「重新登录后对话数据消失」。
      if (!res.ok) {
        console.warn("[chat] 加载对话列表失败，保留本地缓存", res.status);
        return;
      }

      const data = await res.json();
      if (data.success && Array.isArray(data.conversations)) {
        const convMap = new Map<string, { id: string; title: string; agentId: string; agentName: string; lastMessage: string; timestamp: string; messageCount: number }>();
        (data.conversations || []).forEach((conv: { id: string; title: string; agentId: string; agentName: string; lastMessage: string; timestamp: string; messageCount: number }) => {
          if (conv && conv.id) {
            convMap.set(conv.id, conv);
          }
        });
        const uniqueConversations = Array.from(convMap.values());
        setConversations(uniqueConversations.map((conv: { id: string; title: string; agentId: string; agentName: string; lastMessage: string; timestamp: string; messageCount: number }) => ({
          ...conv,
          timestamp: new Date(conv.timestamp)
        })));
      }
    } catch (e: any) {
      console.error("加载对话历史失败:", e);
    } finally {
      isLoadingConversationsRef.current = false;
    }
  }, [setConversations]);

  const loadActiveModel = useCallback(async () => {
    try {
      const res = await fetchWithAuth("/api/ai-hub/active-model");
      if (!res.ok) return;
      const data = await res.json();
      if (data.success) {
        setActiveModelInfo(
          data.activeModel
            ? {
                name: data.activeModel.name,
                provider: data.activeModel.providerName || data.activeModel.provider,
              }
            : null
        );
      }
    } catch (e: any) {
      console.error("加载生效模型失败:", e);
    }
  }, [setActiveModelInfo]);

  useEffect(() => {
    loadAgents();
    loadConversations();
    loadActiveModel();

    // 模型可能在「模型管理」页被切换；本页已打开时不会重新挂载，
    // 因此回到本页/标签页重新可见时主动同步一次生效模型。
    const syncActiveModel = () => {
      if (document.visibilityState === "visible") loadActiveModel();
    };
    window.addEventListener("focus", loadActiveModel);
    document.addEventListener("visibilitychange", syncActiveModel);

    return () => {
      agentsRequestVersion.current++;
      conversationsRequestVersion.current++;
      window.removeEventListener("focus", loadActiveModel);
      document.removeEventListener("visibilitychange", syncActiveModel);
    };
  }, [loadAgents, loadConversations, loadActiveModel]);

  const handleFileSelect = (files: FileList | null) => {
    if (!files) return;
    const newAttachments: Attachment[] = Array.from(files).map(file => ({
      id: `file_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: file.name,
      type: file.type,
      size: file.size,
      url: URL.createObjectURL(file),
    }));
    setAttachments(prev => [...prev, ...newAttachments]);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFileSelect(e.dataTransfer.files);
  };

  const removeAttachment = (id: string) => {
    setAttachments(prev => {
      const removed = prev.find(a => a.id === id);
      if (removed?.url) {
        URL.revokeObjectURL(removed.url);
      }
      return prev.filter(a => a.id !== id);
    });
  };

  const handleWebSearch = async () => {
    if (!searchQuery.trim()) return;
    setIsSearching(true);
    try {
      const response = await fetch("/api/web-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: searchQuery, count: 5, needSummary: true }),
      });
      if (response.ok) {
        const result = await response.json();
        setSearchResults(result.data?.webItems || []);
      } else {
        setSearchResults([]);
      }
    } catch (error) {
      console.error("Search error:", error);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleAddSearchResult = (result: { title: string; siteName: string; snippet: string; url: string }) => {
    const searchContent = `\n[搜索结果: ${result.title}]\n来源: ${result.siteName}\n${result.snippet}\n链接: ${result.url}\n`;
    setInput(input + searchContent);
    setShowSearchPanel(false);
    setSearchQuery("");
    setSearchResults([]);
  };

  const loadKnowledgeBases = async (agentId?: string) => {
    try {
      const url = agentId
        ? `/api/knowledge-bases?agentId=${encodeURIComponent(agentId)}`
        : "/api/knowledge-bases";
      const response = await fetch(url);
      const data = await response.json();
      if (data.success) {
        setKnowledgeBases(data.data || []);
      }
    } catch (error) {
      console.error("加载知识库失败:", error);
    }
  };

  // 切换智能体时，只加载该智能体绑定的知识库（来源：agents.knowledgeBaseId）
  useEffect(() => {
    const agentId = selectedAgent?.id;
    if (!agentId) {
      setSelectedKnowledgeBase(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/knowledge-bases?agentId=${encodeURIComponent(agentId)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        const list = data.data || [];
        setKnowledgeBases(list);
        setSelectedKnowledgeBase(list.length > 0 ? list[0] : null);
      } catch (e) {
        console.error("加载智能体绑定知识库失败:", e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedAgent?.id, setKnowledgeBases, setSelectedKnowledgeBase]);

  const handleKnowledgeSearch = async () => {
    if (!knowledgeSearchQuery.trim() || !selectedKnowledgeBase) return;
    setIsSearchingKnowledge(true);
    try {
      const response = await fetch(`/api/knowledge-bases/${selectedKnowledgeBase.id}/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: knowledgeSearchQuery }),
      });
      const data = await response.json();
      if (data.success) {
        setKnowledgeResults(data.results || []);
      }
    } catch (error) {
      console.error("知识库搜索失败:", error);
    } finally {
      setIsSearchingKnowledge(false);
    }
  };

  const handleAddKnowledgeResult = (result: KnowledgeResult) => {
    const content = `\n[知识库: ${selectedKnowledgeBase?.name}]\n${result.content || JSON.stringify(result)}\n`;
    setInput(input + content);
    setShowKnowledgePanel(false);
    setKnowledgeSearchQuery("");
    setKnowledgeResults([]);
  };

  const determineCollaborationMode = async (content: string): Promise<'normal' | 'collaboration'> => {
    const state = useChatStore.getState();
    const currentMode = state.collaborationMode;

    if (currentMode === 'normal') {
      return 'normal';
    }
    if (currentMode === 'collaboration') {
      return 'collaboration';
    }

    const keywords = ['协作', '团队', '全套', '完整方案', '多智能体', '多agent', '多Agent'];
    if (keywords.some(kw => content.includes(kw))) {
      return 'collaboration';
    }

    try {
      const res = await fetch('/api/collaboration?action=route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: content }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.mode && data.mode === 'complex') {
          return 'collaboration';
        }
      }
    } catch (e) {
      console.error('路由判断失败，使用普通对话:', e);
    }

    return 'normal';
  };

  const executeCollaboration = async (
    aiMsgId: string,
    content: string,
    mode: 'normal' | 'collaboration',
    abortController: AbortController
  ) => {
    const state = useChatStore.getState();
    const sessionId = generateUniqueId("collab");

    const collaborationMode = mode === 'collaboration' ? 'complex' : 'simple';
    const collaboration: CollaborationData = {
      sessionId,
      mode: collaborationMode,
      status: 'analyzing',
      progress: 0,
      tasks: [],
      team: [],
      events: [],
    };

    updateMessage(aiMsgId, { collaboration });

    try {
      const currentMessages = state.messages.filter(msg =>
        msg.role === "user" || msg.role === "assistant"
      ).map(msg => ({
        role: msg.role,
        content: msg.content,
        timestamp: msg.timestamp
      }));

      const response = await fetch("/api/collaboration/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: content.trim(),
          mode: 'complex',
          sessionId,
          history: currentMessages,
          agentInfo: {
            id: state.selectedAgent!.id,
            name: state.selectedAgent!.name,
            role: state.selectedAgent!.role,
          },
          conversationId: state.currentConversationId,
          attachments: state.attachments.map(a => ({ name: a.name, type: a.type })),
        }),
        signal: abortController.signal,
      });

      if (!response.ok) throw new Error(`请求失败: ${response.status}`);

      const reader = response.body?.getReader();
      if (!reader) throw new Error("无法读取响应");

      const decoder = new TextDecoder();
      let fullContent = "";
      let lastUpdateTime = 0;
      let currentTasks: Array<{id: string, title: string, status: string, role: string, progress: number}> = [];
      let currentTeam: Array<{id: string, name: string, role: string, status: string}> = [];
      let currentEvents: Array<{type: string, data: any, timestamp: number}> = [];
      let currentStatus: string = 'analyzing';
      let currentProgress = 0;

      const updateCollaboration = (updates: Partial<typeof collaboration> & { content?: string }) => {
        const now = Date.now();
        if (now - lastUpdateTime > 50 || updates.status === 'completed' || updates.status === 'error') {
          const msg = useChatStore.getState().messages.find(m => m.id === aiMsgId);
          const currentCollab = msg?.collaboration || collaboration;
          updateMessage(aiMsgId, {
            content: updates.content !== undefined ? updates.content : fullContent,
            collaboration: {
              ...currentCollab,
              ...updates,
            },
          });
          lastUpdateTime = now;
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6);
            if (data === "[DONE]") continue;
            try {
              const parsed = JSON.parse(data);

              switch (parsed.type) {
                case 'mode_info':
                  if (parsed.mode) {
                    updateCollaboration({ mode: parsed.mode });
                  }
                  break;

                case 'thinking':
                case 'agent_start':
                case 'phase_start':
                  if (parsed.status) {
                    currentStatus = parsed.status;
                  }
                  if (parsed.event) {
                    currentEvents = [...currentEvents, {
                      type: parsed.type,
                      data: parsed.event || parsed,
                      timestamp: Date.now(),
                    }];
                  }
                  updateCollaboration({
                    status: currentStatus as any,
                    events: currentEvents,
                  });
                  break;

                case 'decomposition_complete':
                  if (parsed.tasks) {
                    currentTasks = parsed.tasks;
                    updateCollaboration({ tasks: currentTasks });
                  }
                  if (parsed.subtasks) {
                    currentTasks = parsed.subtasks;
                    updateCollaboration({ tasks: currentTasks });
                  }
                  triggerTaskUpdate();
                  break;

                case 'team_formed':
                  if (parsed.team) {
                    currentTeam = parsed.team;
                    updateCollaboration({ team: currentTeam });
                  }
                  break;

                case 'subtask_start':
                case 'subtask_progress':
                case 'subtask_complete':
                  if (parsed.taskId) {
                    currentTasks = currentTasks.map(t =>
                      t.id === parsed.taskId
                        ? { ...t, ...parsed.task, status: parsed.task?.status || t.status, progress: parsed.task?.progress ?? t.progress }
                        : t
                    );
                    if (parsed.progress !== undefined) {
                      currentProgress = parsed.progress;
                    }
                    updateCollaboration({
                      tasks: currentTasks,
                      progress: currentProgress,
                    });
                  }
                  break;

                case 'answer':
                case 'result':
                  if (parsed.content) {
                    fullContent += parsed.content;
                    updateCollaboration({ content: fullContent });
                  }
                  break;

                case 'collaboration_complete':
                  currentStatus = 'completed';
                  currentProgress = 100;
                  updateCollaboration({
                    status: 'completed',
                    progress: 100,
                  });
                  triggerTaskUpdate();
                  break;

                case 'error':
                  currentStatus = 'error';
                  if (parsed.error) {
                    fullContent += `\n\n❌ ${parsed.error}`;
                  }
                  updateCollaboration({
                    status: 'error',
                    content: fullContent,
                  });
                  if (parsed.error) {
                    toast.error(`发生错误: ${parsed.error}`);
                  }
                  break;

                case 'conversation_id':
                  setCurrentConversationId(parsed.conversationId);
                  break;
              }
            } catch {
            }
          }
        }
      }

      const finalMsg = useChatStore.getState().messages.find(m => m.id === aiMsgId);
      updateMessage(aiMsgId, {
        content: fullContent,
        collaboration: finalMsg?.collaboration
          ? { ...finalMsg.collaboration, status: 'completed', progress: 100 }
          : undefined,
      });

      return fullContent;
    } catch (error) {
      if (isAbortError(error)) {
        console.log("生成已取消");
        // 用户主动停止时保留已生成的部分内容，否则这一轮对话会整体丢失。
        // 协作流式内容实时写入 collaboration.content，正文则写入 message.content。
        const msg = useChatStore.getState().messages.find(m => m.id === aiMsgId);
        const streamed = (msg?.collaboration as unknown as { content?: string } | undefined)?.content;
        return msg?.content || streamed || "";
      }
      throw error;
    }
  };

  const sendMessage = useCallback(async (content: string) => {
    const state = useChatStore.getState();
    if (!content.trim() || state.isLoading || !state.selectedAgent) return;

    const userMsgId = generateUniqueId("user");
    const aiMsgId = generateUniqueId("ai");

    const userMsg: Message = {
      id: userMsgId,
      role: "user",
      content: content.trim(),
      timestamp: new Date(),
      attachments: state.attachments.length > 0 ? [...state.attachments] : undefined,
    };

    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);
    setIsGenerating(true);
    setAttachments([]);

    const abortController = new AbortController();
    setAbortController(abortController);

    try {
      const mode = await determineCollaborationMode(content);

      const aiMsg: Message = {
        id: aiMsgId,
        role: "assistant",
        content: "",
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, aiMsg]);

      let fullContent = "";

      if (mode === 'collaboration') {
        fullContent = await executeCollaboration(aiMsgId, content, mode, abortController);
      } else {
        const currentMessages = state.messages.filter(msg =>
          msg.role === "user" || msg.role === "assistant"
        ).map(msg => ({
          role: msg.role,
          content: msg.content,
          timestamp: msg.timestamp
        }));

        const response = await fetch("/api/agent/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: content.trim(),
            history: currentMessages,
            agentInfo: {
              id: state.selectedAgent.id,
              name: state.selectedAgent.name,
              role: state.selectedAgent.role,
            },
            conversationId: state.currentConversationId,
            attachments: state.attachments.map(a => ({ name: a.name, type: a.type })),
          }),
          signal: abortController.signal,
        });

        if (!response.ok) throw new Error(`请求失败: ${response.status}`);

        const reader = response.body?.getReader();
        if (!reader) throw new Error("无法读取响应");

        const decoder = new TextDecoder();
        let lastUpdateTime = 0;
        // SSE 按 \n 分帧，但网络分片可能把一行 JSON 切成两半；
        // 必须保留最后一段不完整数据到下一轮，否则细分片模型（云端流式）会丢字
        let sseBuffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          sseBuffer += decoder.decode(value, { stream: true });
          const lines = sseBuffer.split("\n");
          sseBuffer = lines.pop() || "";

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6);
              if (data === "[DONE]") continue;
              try {
                const parsed = JSON.parse(data);
                if (parsed.type === "content" && parsed.content) {
                  fullContent += parsed.content;
                  const now = Date.now();
                  if (now - lastUpdateTime > 50) {
                    updateMessage(aiMsgId, { content: fullContent });
                    lastUpdateTime = now;
                  }
                }
                if (parsed.type === "thinking" && parsed.thinking) {
                  updateMessage(aiMsgId, {
                    thinking: (useChatStore.getState().messages.find(m => m.id === aiMsgId)?.thinking || "") + parsed.thinking
                  });
                }
                if (parsed.type === "context" && parsed.context) {
                  setOfficeContext(parsed.context);
                  if (parsed.model) setActiveModelInfo(parsed.model);
                }
                if (parsed.type === "auto_invoke" && parsed.message) {
                  setAutoInvokeResult({ intent: parsed.intent, skill: parsed.skill, message: parsed.message });
                }
                if (parsed.type === "tool_results" && parsed.results) {
                  updateMessage(aiMsgId, { toolResults: parsed.results });
                  const webSearchResult = parsed.results.find(
                    (r: any) => r.type === "web_search" && r.results
                  );
                  if (webSearchResult && webSearchResult.results) {
                    setSearchResults(Array.isArray(webSearchResult.results) ? webSearchResult.results : []);
                    setSearchQuery(webSearchResult.query || "");
                    setShowSearchPanel(true);
                  }
                  const hasTaskCreation = parsed.results.some(
                    (r: any) => (r.toolName === "create_task" || r.type === "scheduled_task" || r.isWorkflow) && r.success
                  );
                  if (hasTaskCreation) {
                    triggerTaskUpdate();
                  }
                }
                if (parsed.type === "conversation_id") {
                  setCurrentConversationId(parsed.conversationId);
                }
                if (parsed.type === "error") {
                  fullContent += `\n\n❌ ${parsed.error}`;
                  updateMessage(aiMsgId, { content: fullContent });
                  toast.error(`发生错误: ${parsed.error}`);
                }
              } catch {
              }
            }
          }
        }

        updateMessage(aiMsgId, { content: fullContent });

        // 处理末尾残留的半行数据，避免最后一个增量丢失
        if (sseBuffer.trim().startsWith("data:")) {
          try {
            const parsed = JSON.parse(sseBuffer.slice(5).trim());
            if (parsed.type === "content" && parsed.content) {
              fullContent += parsed.content;
              updateMessage(aiMsgId, { content: fullContent });
            }
          } catch {
          }
        }
      }

      if (fullContent) {
        const latestState = useChatStore.getState();
        saveConversation(
          content.trim(),
          fullContent,
          latestState.selectedAgent!,
          latestState.messages,
          latestState.currentConversationId,
          (id) => latestState.setCurrentConversationId(id),
          (updater) => latestState.setConversations(updater)
        ).then((result) => {
          if (!result.ok) {
            toast.error(result.error || "本次对话未能保存到账号，请检查网络后重试");
          }
        }).catch(console.error);
      }
    } catch (error) {
      if (isAbortError(error)) {
        console.log("生成已取消");
        // 用户主动停止：把已生成的部分落库，避免刷新或重新登录后这轮对话消失
        const latestState = useChatStore.getState();
        const partial =
          latestState.messages.find(m => m.id === aiMsgId)?.content || "";
        if (partial.trim() && latestState.selectedAgent) {
          void saveConversation(
            content.trim(),
            partial,
            latestState.selectedAgent,
            latestState.messages,
            latestState.currentConversationId,
            (id) => latestState.setCurrentConversationId(id),
            (updater) => latestState.setConversations(updater)
          );
        }
        return;
      }
      console.error("发送消息失败:", error);
      updateMessage(aiMsgId, {
        content: "抱歉，消息发送失败，请检查网络后重试。"
      });
      toast.error("消息发送失败，请检查网络连接后重试");
    } finally {
      setIsLoading(false);
      setIsGenerating(false);
      setAbortController(null);
    }
  }, [setMessages, setInput, setIsLoading, setIsGenerating, setAttachments, setAbortController, updateMessage, setOfficeContext, setActiveModelInfo, setAutoInvokeResult, setCurrentConversationId, setSearchQuery, setSearchResults, setShowSearchPanel, triggerTaskUpdate]);

  const loadConversation = async (convId: string) => {
    setIsLoadingMessages(true);
    try {
      const res = await fetch(`/api/conversations/${convId}`, { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.conversation) {
          const msgMap = new Map<string, { id?: string; role: string; content: string; timestamp: string; toolResults?: unknown[]; attachments?: unknown[] }>();
          (data.conversation.messages || []).forEach((m: { id?: string; role: string; content: string; timestamp: string; toolResults?: unknown[]; attachments?: unknown[] }, i: number) => {
            if (m && m.id) {
              msgMap.set(m.id, m);
            } else {
              msgMap.set(`msg_${i}_${Date.now()}`, m);
            }
          });

          const msgs: Message[] = Array.from(msgMap.values()).map((m: { id?: string; role: string; content: string; timestamp: string; toolResults?: unknown[]; attachments?: unknown[] }, i: number) => ({
            id: m.id || `msg_${i}`,
            role: m.role as "user" | "assistant",
            content: m.content,
            timestamp: new Date(m.timestamp),
            toolResults: m.toolResults as Message["toolResults"],
            attachments: m.attachments as Message["attachments"],
          }));

          if (msgs.length === 0) {
            msgs.push({
              id: `welcome_loaded_${Date.now()}`,
              role: "assistant",
              content: "这是之前保存的对话记录。继续之前的讨论？",
              timestamp: new Date("2024-01-01T00:00:00.000Z"),
            });
          }
          setMessages(msgs);
          setCurrentConversationId(convId);
          if (typeof window !== 'undefined' && window.innerWidth < 1024) {
            setShowHistory(false);
          }
        }
      } else {
        toast.error("加载对话失败，请重试");
      }
    } catch (e) {
      console.error("加载对话失败:", e);
      toast.error("加载对话失败，请检查网络连接");
    } finally {
      setIsLoadingMessages(false);
    }
  };

  const deleteConversation = async (convId: string) => {
    try {
      if (!confirm("确定要删除这个对话吗？此操作不可撤销。")) {
        return;
      }

      const res = await fetch(`/api/conversations/${convId}`, { method: "DELETE", credentials: "include" });
      if (res.ok) {
        setConversations(prev => prev.filter(c => c.id !== convId));
        if (currentConversationId === convId) {
          resetChat();
        }
        toast.success("对话删除成功");
      } else {
        toast.error("删除对话失败，请重试");
      }
    } catch (e) {
      console.error("删除对话失败:", e);
      toast.error("删除对话失败，请检查网络连接");
    }
  };

  const handleRenameConversation = async (convId: string, newTitle: string) => {
    try {
      const res = await fetch(`/api/conversations/${convId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newTitle.trim() }),
      });

      if (res.ok) {
        setConversations(prev => prev.map(conv =>
          conv.id === convId ? { ...conv, title: newTitle.trim() } : conv
        ));
        toast.success("对话重命名成功");
      } else {
        toast.error("重命名对话失败，请重试");
      }
    } catch (e) {
      console.error("重命名对话失败:", e);
      toast.error("重命名对话失败，请检查网络连接");
    }
  };

  const handleAgentChange = (agent: Agent) => {
    if (selectedAgent && agent.id === selectedAgent.id) return;
    // 保留/恢复各智能体自己的对话上下文，避免串台
    switchAgent(agent);
  };

  const handleSend = () => {
    if (input.trim() && !isLoading && selectedAgent) {
      sendMessage(input);
    }
  };

  const handleOpenCreateTask = () => {
    const state = useChatStore.getState();
    const lastUserMsg = [...state.messages].reverse().find(m => m.role === "user");
    setIsCreateTaskOpen(true);
  };

  const handleCopy = async (content: string) => {
    await navigator.clipboard.writeText(content);
    toast.success("内容已复制");
  };

  const handleFeedback = async (messageId: string, rating: "positive" | "negative") => {
    const newRating = messageFeedback[messageId] === rating ? undefined : rating;
    if (newRating) {
      setMessageFeedback({ ...messageFeedback, [messageId]: newRating });
    } else {
      const next = { ...messageFeedback };
      delete next[messageId];
      setMessageFeedback(next);
    }

    try {
      await fetch("/api/conversations/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: currentConversationId,
          messageId,
          rating: newRating || "neutral",
        }),
      });
    } catch (error) {
      console.error("[Chat] Feedback submission failed:", error);
      toast.error("反馈提交失败，请重试");
    }
  };

  const handleRegenerate = (messageId: string) => {
    const msgIndex = messages.findIndex(m => m.id === messageId);
    if (msgIndex <= 0) return;
    
    const prevUserMsg = messages[msgIndex - 1];
    if (prevUserMsg?.role !== "user") return;
    
    setMessages(prev => prev.slice(0, msgIndex - 1));
    sendMessage(prevUserMsg.content);
  };

  const handleVoiceInput = () => {
    if (!selectedAgent) return;

    if (isVoiceRecording) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        setIsVoiceRecording(false);
      }
      return;
    }

    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognitionConstructor = (window as unknown as { SpeechRecognition?: { new(): SpeechRecognitionLike }; webkitSpeechRecognition?: { new(): SpeechRecognitionLike } }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: { new(): SpeechRecognitionLike } }).webkitSpeechRecognition;
      const newRecognition = new SpeechRecognitionConstructor!();
      newRecognition.lang = 'zh-CN';
      newRecognition.continuous = false;
      newRecognition.interimResults = true;

      newRecognition.onstart = () => {
        setIsVoiceRecording(true);
      };

      newRecognition.onresult = (event: { resultIndex: number; results: Array<{ [key: number]: { transcript: string } }> }) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setInput(transcript);
      };

      newRecognition.onend = () => {
        setIsVoiceRecording(false);
      };

      newRecognition.onerror = (event: { error: string }) => {
        console.error('语音识别错误:', event.error);
        setIsVoiceRecording(false);
      };

      newRecognition.start();
      recognitionRef.current = newRecognition;
    } else {
      alert('您的浏览器不支持语音识别功能');
    }
  };

  const filteredConversations = conversations.filter(
    conv => selectedAgent ? conv.agentId === selectedAgent.id : false
  );

  if (!selectedAgent) {
    return (
      <div className="flex items-center justify-center h-screen bg-background">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-3 text-primary" />
          <p className="text-muted-foreground">正在加载智能助手...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={cn(
      "flex h-screen bg-background",
      isFullscreen && "fixed inset-0 z-50"
    )}>
      <ConversationSidebar
        agents={agents}
        selectedAgent={selectedAgent}
        conversations={filteredConversations}
        currentConversationId={currentConversationId}
        conversationSearchQuery={conversationSearchQuery}
        onAgentChange={handleAgentChange}
        onNewChat={resetChat}
        onConversationSelect={loadConversation}
        onConversationDelete={deleteConversation}
        onConversationRename={handleRenameConversation}
        onSearchChange={setConversationSearchQuery}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        tokenUsage={tokenUsage}
      />

      <main className="flex-1 flex flex-col min-w-0">
        <ChatToolbar
          selectedAgent={selectedAgent}
          officeContext={officeContext || undefined}
          activeModelInfo={activeModelInfo || undefined}
          isFullscreen={isFullscreen}
          showSearchPanel={showSearchPanel}
          showKnowledgePanel={showKnowledgePanel}
          searchQuery={searchQuery}
          isSearching={isSearching}
          searchResults={searchResults}
          knowledgeBases={knowledgeBases}
          selectedKnowledgeBase={selectedKnowledgeBase}
          knowledgeSearchQuery={knowledgeSearchQuery}
          isSearchingKnowledge={isSearchingKnowledge}
          knowledgeResults={knowledgeResults}
          collaborationMode={collaborationMode}
          onToggleFullscreen={() => setIsFullscreen(!isFullscreen)}
          onSearchChange={setSearchQuery}
          onWebSearch={handleWebSearch}
          onAddSearchResult={handleAddSearchResult}
          onKnowledgeBaseSelect={setSelectedKnowledgeBase}
          onKnowledgeSearchChange={setKnowledgeSearchQuery}
          onKnowledgeSearch={handleKnowledgeSearch}
          onAddKnowledgeResult={handleAddKnowledgeResult}
          onCloseSearchPanel={() => {
            setShowSearchPanel(false);
            setSearchQuery("");
            setSearchResults([]);
          }}
          onCloseKnowledgePanel={() => {
            setShowKnowledgePanel(false);
            setKnowledgeSearchQuery("");
            setKnowledgeResults([]);
          }}
          onCollaborationModeChange={setCollaborationMode}
          onCreateTask={handleOpenCreateTask}
        />

        {showContextPanel && officeContext && (
          <ContextPanel
            officeContext={officeContext}
            modelInfo={activeModelInfo}
            onClose={() => setShowContextPanel(false)}
          />
        )}

        <div
          className="flex-1 overflow-hidden flex flex-col relative gradient-soft"
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          <VirtualMessageList
            messages={messages}
            selectedAgent={selectedAgent}
            isLoadingMessages={isLoadingMessages}
            isGenerating={isGenerating}
            officeContext={officeContext || undefined}
            autoInvokeResult={autoInvokeResult || undefined}
            onCopy={handleCopy}
            onRegenerate={handleRegenerate}
            onFeedback={handleFeedback}
            onQuickCommand={sendMessage}
          />

          {isDragging && (
            <div className="absolute inset-0 bg-primary/5 border-2 border-dashed border-primary/40 rounded-lg flex items-center justify-center z-10 backdrop-blur-sm">
              <div className="text-center">
                <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <Upload className="h-8 w-8 text-primary" />
                </div>
                <p className="text-base font-medium text-foreground">拖放文件到此处上传</p>
                <p className="text-sm text-muted-foreground mt-1">支持 PDF、Word、图片等文件</p>
              </div>
            </div>
          )}
        </div>

        <div className="border-t bg-background/80 backdrop-blur-xl px-4 pt-2 pb-1">
          <div className="max-w-4xl mx-auto">
            <FileUploadArea
              onFilesChange={(uploadedFiles) => {
                const newAttachments: Attachment[] = uploadedFiles.map(f => ({
                  id: f.id,
                  name: f.name,
                  type: f.type,
                  size: f.size,
                  url: URL.createObjectURL(f.file),
                }));
                setAttachments(newAttachments);
              }}
            />
          </div>
        </div>

        <div className="relative">
          {showQuickCommands && (
            <QuickCommandPanel
              onSelect={(command) => {
                setInput(command.prefix + " ");
                setShowQuickCommands(false);
              }}
              onClose={() => setShowQuickCommands(false)}
              filter={input}
            />
          )}
          <ChatInput
            value={input}
            onChange={(value) => {
              setInput(value);
              if (value.startsWith("/") && !value.includes(" ") && value.length <= 20) {
                setShowQuickCommands(true);
              } else {
                setShowQuickCommands(false);
              }
            }}
            onSend={handleSend}
            onStop={stopGeneration}
            onFileSelect={handleFileSelect}
            onKnowledgeBase={() => {
              loadKnowledgeBases(selectedAgent.id);
              setShowKnowledgePanel(!showKnowledgePanel);
              setShowSearchPanel(false);
            }}
            onVoiceInput={handleVoiceInput}
            attachments={attachments}
            onRemoveAttachment={removeAttachment}
            isLoading={isLoading}
            isVoiceRecording={isVoiceRecording}
            showKnowledgeBase={showKnowledgePanel}
            placeholder={`向 ${selectedAgent.name} 提问...`}
          />
        </div>
      </main>

      <CreateTaskDialog
        open={isCreateTaskOpen}
        onOpenChange={setIsCreateTaskOpen}
        selectedAgent={selectedAgent}
        agents={agents}
        initialMessage={input || messages.filter(m => m.role === "user").slice(-1)[0]?.content || ""}
      />
    </div>
  );
}

function ChatPageContent() {
  usePageTitle("对话中心");

  const handleError = (error: Error) => {
    console.error("[ChatPage] ErrorBoundary 捕获错误:", error);
    toast.error("对话页面出现异常，请刷新重试");
  };

  return (
    <Suspense fallback={
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    }>
      <ErrorBoundary onError={handleError}>
        <ChatContent />
      </ErrorBoundary>
    </Suspense>
  );
}

export default ChatPageContent;