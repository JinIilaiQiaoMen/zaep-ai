"use client";

import { useState, useRef, useEffect, useCallback, Suspense } from "react";
import { toast } from "sonner";
import { useRouter, useSearchParams } from "next/navigation";
import { usePageTitle } from "@/components/layout";
import { Loader2 } from "lucide-react";
import { ChatSidebar } from "@/components/chat/ChatSidebar";
import { MessageBubble } from "@/components/chat/MessageBubble";
import { ChatInput } from "@/components/chat/ChatInput";
import { ContextPanel } from "@/components/chat/ContextPanel";
import ToolCallCard from "@/components/chat/ToolCallCard";
import StreamingMessage from "@/components/chat/StreamingMessage";
import CitationCard, { processCitationMarkers } from "@/components/chat/CitationCard";
import ConversationSidebar from "@/components/chat/ConversationSidebar";
import QuickCommandPanel from "@/components/chat/QuickCommandPanel";
import FileUploadArea from "@/components/chat/FileUploadArea";
import { QuickCommands } from "@/components/chat/QuickCommands";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defaultAgents, type Message, type Conversation, type Agent, type Attachment, type KnowledgeBase, type SearchResult, type Citation } from "@/components/chat/types";
import {
  Maximize2,
  Minimize2,
  Database,
  SparklesIcon,
  ChevronUp,
  Globe,
  BookOpen,
  Search,
  X,
  Upload,
  MessageSquare,
  Brain,
} from "lucide-react";
import { cn } from "@/lib/utils";

function ChatContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [messageFeedback, setMessageFeedback] = useState<Record<string, "positive" | "negative">>({});
  const [isGenerating, setIsGenerating] = useState(false);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(true);
  const [conversationSearchQuery, setConversationSearchQuery] = useState("");

  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const [showSearchPanel, setShowSearchPanel] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);

  const [showKnowledgePanel, setShowKnowledgePanel] = useState(false);
  const [knowledgeBases, setKnowledgeBases] = useState<KnowledgeBase[]>([]);
  const [selectedKnowledgeBase, setSelectedKnowledgeBase] = useState<KnowledgeBase | null>(null);
  const [knowledgeSearchQuery, setKnowledgeSearchQuery] = useState("");
  const [knowledgeResults, setKnowledgeResults] = useState<any[]>([]);
  const [isSearchingKnowledge, setIsSearchingKnowledge] = useState(false);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showQuickCommands, setShowQuickCommands] = useState(false);
  const [tokenUsage, setTokenUsage] = useState<{ total: number; limit: number }>({ total: 0, limit: 100000 });

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isVoiceRecording, setIsVoiceRecording] = useState(false);
  const [recognition, setRecognition] = useState<any>(null);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);

  const [officeContext, setOfficeContext] = useState<{
    totalAgents: number;
    activeAgents: number;
    totalTasks: number;
    pendingTasks: number;
    completedTasks: number;
    knowledgeBases: number;
    hasData: boolean;
  } | null>(null);
  const [activeModelInfo, setActiveModelInfo] = useState<{ name: string; provider: string } | null>(null);
  const [showContextPanel, setShowContextPanel] = useState(false);
  const [autoInvokeResult, setAutoInvokeResult] = useState<{ intent: string; skill: string; message: string } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isLoadingConversationsRef = useRef(false);
  const userScrolledRef = useRef(false);

  const scrollToBottom = useCallback(() => {
    if (!userScrolledRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(scrollToBottom, 50);
    return () => clearTimeout(timer);
  }, [messages, scrollToBottom]);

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
  }, [selectedAgent, messages.length, currentConversationId, officeContext]);

  const loadAgents = useCallback(async () => {
    try {
      const res = await fetch("/api/agents");
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.agents?.length > 0) {
          const formatted = data.agents.map((a: any) => ({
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
    } catch (e) {
      console.error("加载智能体失败:", e);
    }
    // API 失败时回退到默认智能体
    setAgents(defaultAgents);
    setSelectedAgent(defaultAgents[0]);
  }, []);

  const loadConversations = useCallback(async () => {
    if (isLoadingConversationsRef.current) return;
    isLoadingConversationsRef.current = true;
    try {
      const res = await fetch("/api/conversations");
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          const convMap = new Map<string, any>();
          (data.conversations || []).forEach((conv: any) => {
            if (conv && conv.id) {
              convMap.set(conv.id, conv);
            }
          });
          const uniqueConversations = Array.from(convMap.values());
          setConversations(uniqueConversations.map((conv: any) => ({
            ...conv,
            timestamp: new Date(conv.timestamp)
          })));
        }
      }
    } catch (e) {
      console.error("加载对话历史失败:", e);
    } finally {
      isLoadingConversationsRef.current = false;
    }
  }, []);

  useEffect(() => {
    const loadFromLocalStorage = () => {
      try {
        const savedConversations = localStorage.getItem('conversations');
        if (savedConversations) {
          const parsed = JSON.parse(savedConversations);
          if (Array.isArray(parsed)) {
            const convMap = new Map<string, any>();
            parsed.forEach(conv => {
              if (conv && conv.id) {
                convMap.set(conv.id, conv);
              }
            });
            const uniqueConversations = Array.from(convMap.values());
            setConversations(uniqueConversations.map(conv => ({
              ...conv,
              timestamp: new Date(conv.timestamp)
            })));
          } else {
            localStorage.removeItem('conversations');
          }
        }
        const savedCurrentConversationId = localStorage.getItem('currentConversationId');
        if (savedCurrentConversationId) {
          setCurrentConversationId(savedCurrentConversationId);
          loadConversation(savedCurrentConversationId);
        }
      } catch (error) {
        console.error('从本地存储加载失败，清除损坏的数据:', error);
        localStorage.removeItem('conversations');
        localStorage.removeItem('currentConversationId');
      }
    };

    loadAgents();
    loadConversations();
    loadFromLocalStorage();
  }, [loadAgents, loadConversations]);

  useEffect(() => {
    try {
      localStorage.setItem('conversations', JSON.stringify(conversations));
    } catch (error) {
      console.error('保存对话历史到本地存储失败:', error);
    }
  }, [conversations]);

  useEffect(() => {
    try {
      if (currentConversationId) {
        localStorage.setItem('currentConversationId', currentConversationId);
      } else {
        localStorage.removeItem('currentConversationId');
      }
    } catch (error) {
      console.error('保存当前对话ID到本地存储失败:', error);
    }
  }, [currentConversationId]);

  useEffect(() => {
    try {
      localStorage.setItem('messages', JSON.stringify(messages));
    } catch (error) {
      console.error('保存消息到本地存储失败:', error);
    }
  }, [messages]);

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

  const handleAddSearchResult = (result: SearchResult) => {
    const searchContent = `\n[搜索结果: ${result.title}]\n来源: ${result.siteName}\n${result.snippet}\n链接: ${result.url}\n`;
    setInput(input + searchContent);
    setShowSearchPanel(false);
    setSearchQuery("");
    setSearchResults([]);
  };

  const loadKnowledgeBases = async () => {
    try {
      const response = await fetch("/api/knowledge-bases");
      const data = await response.json();
      if (data.success) {
        setKnowledgeBases(data.data || []);
      }
    } catch (error) {
      console.error("加载知识库失败:", error);
    }
  };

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

  const handleAddKnowledgeResult = (result: any) => {
    const content = `\n[知识库: ${selectedKnowledgeBase?.name}]\n${result.content || result.text || JSON.stringify(result)}\n`;
    setInput(input + content);
    setShowKnowledgePanel(false);
    setKnowledgeSearchQuery("");
    setKnowledgeResults([]);
  };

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

  const sendMessage = useCallback(async (content: string) => {
    if (!content.trim() || isLoading) return;

    const userMsgId = generateUniqueId("user");
    const aiMsgId = generateUniqueId("ai");

    const userMsg: Message = {
      id: userMsgId,
      role: "user",
      content: content.trim(),
      timestamp: new Date(),
      attachments: attachments.length > 0 ? [...attachments] : undefined,
    };

    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);
    setIsGenerating(true);
    setAttachments([]);

    const aiMsg: Message = {
      id: aiMsgId,
      role: "assistant",
      content: "",
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, aiMsg]);

    try {
      const currentMessages = messages.filter(msg =>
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
            id: selectedAgent.id,
            name: selectedAgent.name,
            role: selectedAgent.role,
          },
          conversationId: currentConversationId,
          attachments: attachments.map(a => ({ name: a.name, type: a.type })),
        }),
      });

      if (!response.ok) throw new Error(`请求失败: ${response.status}`);

      const reader = response.body?.getReader();
      if (!reader) throw new Error("无法读取响应");

      const decoder = new TextDecoder();
      let fullContent = "";
      let lastUpdateTime = 0;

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
              if (parsed.type === "content" && parsed.content) {
                fullContent += parsed.content;
                const now = Date.now();
                if (now - lastUpdateTime > 50) {
                  setMessages(prev => prev.map(m =>
                    m.id === aiMsgId ? { ...m, content: fullContent } : m
                  ));
                  lastUpdateTime = now;
                }
              }
              if (parsed.type === "thinking" && parsed.thinking) {
                setMessages(prev => prev.map(m =>
                  m.id === aiMsgId ? { ...m, thinking: (m.thinking || "") + parsed.thinking } : m
                ));
              }
              if (parsed.type === "context" && parsed.context) {
                setOfficeContext(parsed.context);
                if (parsed.model) setActiveModelInfo(parsed.model);
              }
              if (parsed.type === "auto_invoke" && parsed.message) {
                setAutoInvokeResult({ intent: parsed.intent, skill: parsed.skill, message: parsed.message });
              }
              if (parsed.type === "tool_results" && parsed.results) {
                setMessages(prev => prev.map(m =>
                  m.id === aiMsgId ? { ...m, toolResults: parsed.results } : m
                ));
              }
              if (parsed.type === "conversation_id") {
                setCurrentConversationId(parsed.conversationId);
              }
              if (parsed.type === "error") {
                fullContent += `\n\n❌ ${parsed.error}`;
                setMessages(prev => prev.map(m =>
                  m.id === aiMsgId ? { ...m, content: fullContent } : m
                ));
                toast.error(`发生错误: ${parsed.error}`);
              }
            } catch {
              // ignore parse errors
            }
          }
        }
      }

      setMessages(prev => prev.map(m =>
        m.id === aiMsgId ? { ...m, content: fullContent } : m
      ));

      if (fullContent) {
        saveConversation(content.trim(), fullContent, selectedAgent).catch(console.error);
      }
    } catch (error) {
      console.error("发送消息失败:", error);
      setMessages(prev => prev.map(m =>
        m.id === aiMsgId
          ? { ...m, content: "抱歉，消息发送失败，请检查网络后重试。" }
          : m
      ));
      toast.error("消息发送失败，请检查网络连接后重试");
    } finally {
      setIsLoading(false);
      setIsGenerating(false);
    }
  }, [isLoading, selectedAgent, currentConversationId, attachments, messages]);

  const generateTitle = (message: string): string => {
    const cleaned = message
      .replace(/[？?！!。.，,、；;：:""''""''（）()\[\]【】{}《》<>]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const stopWords = ["请","帮我","我想","请问","能不能","可以","如何","怎么","什么","为什么","是不是","有没有","一下","一个","这个","那个","的话","关于","对于","现在","目前","刚才","刚刚","你好","您好","谢谢","感谢"];
    let title = cleaned;
    for (const sw of stopWords) {
      if (title.startsWith(sw)) {
        title = title.slice(sw.length).trim();
      }
    }

    const maxLen = 20;
    if (title.length <= maxLen) return title || cleaned.slice(0, maxLen);

    const clauses = title.split(/[，,、；;！!？?]/);
    if (clauses.length > 1 && clauses[0].length <= maxLen && clauses[0].length >= 4) {
      return clauses[0].trim();
    }

    return title.slice(0, maxLen);
  };

  const saveConversation = async (firstMessage: string, lastResponse: string, agent: Agent) => {
    try {
      const title = generateTitle(firstMessage);
      let res;
      if (currentConversationId) {
        res = await fetch(`/api/conversations/${currentConversationId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            lastMessage: lastResponse.slice(0, 100),
            messages: messages.map(m => ({
              id: m.id,
              role: m.role,
              content: m.content,
              timestamp: m.timestamp.toISOString(),
              toolResults: m.toolResults,
              attachments: m.attachments,
            })),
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
            messages: messages.map(m => ({
              id: m.id,
              role: m.role,
              content: m.content,
              timestamp: m.timestamp.toISOString(),
              toolResults: m.toolResults,
              attachments: m.attachments,
            })),
          }),
        });
      }

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.conversation) {
          const newConvId = data.conversation.id || `conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
          const formattedConversation = {
            ...data.conversation,
            id: newConvId,
            timestamp: new Date(data.conversation.timestamp)
          };
          setCurrentConversationId(newConvId);

          if (currentConversationId) {
            setConversations(prev => {
              const filtered = prev.filter(conv => conv.id !== currentConversationId);
              if (filtered.some(conv => conv.id === newConvId)) {
                return filtered;
              }
              return [formattedConversation, ...filtered.slice(0, 19)];
            });
          } else {
            setConversations(prev => {
              if (prev.some(conv => conv.id === newConvId)) {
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

  const loadConversation = async (convId: string) => {
    setIsLoadingMessages(true);
    try {
      const res = await fetch(`/api/conversations/${convId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.conversation) {
          const msgMap = new Map<string, any>();
          (data.conversation.messages || []).forEach((m: any, i: number) => {
            if (m && m.id) {
              msgMap.set(m.id, m);
            } else {
              msgMap.set(`msg_${i}_${Date.now()}`, m);
            }
          });

          const msgs: Message[] = Array.from(msgMap.values()).map((m: any, i: number) => ({
            id: m.id || `msg_${i}`,
            role: m.role,
            content: m.content,
            timestamp: new Date(m.timestamp),
            toolResults: m.toolResults,
            attachments: m.attachments,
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

      const res = await fetch(`/api/conversations/${convId}`, { method: "DELETE" });
      if (res.ok) {
        setConversations(prev => prev.filter(c => c.id !== convId));
        if (currentConversationId === convId) {
          setCurrentConversationId(null);
          handleNewChat();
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

  const handleExportConversation = async (conv: Conversation) => {
    try {
      const res = await fetch(`/api/conversations/${conv.id}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.conversation) {
          const content = data.conversation.messages.map((m: any) => {
            const role = m.role === "user" ? "用户" : "智能体";
            const time = new Date(m.timestamp).toLocaleString("zh-CN");
            return `[${time}] ${role}:\n${m.content}\n`;
          }).join("\n" + "─".repeat(50) + "\n");

          const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = `对话_${conv.title}_${new Date().toISOString().slice(0, 10)}.txt`;
          link.click();
          URL.revokeObjectURL(url);
          toast.success("对话导出成功");
        }
      } else {
        toast.error("导出对话失败，请重试");
      }
    } catch (e) {
      console.error("导出对话失败:", e);
      toast.error("导出对话失败，请检查网络连接");
    }
  };

  const handleNewChat = (agent?: Agent) => {
    const currentAgent = agent || selectedAgent;
    if (!currentAgent) return;
    setMessages([{
      id: `welcome_new_${Date.now()}`,
      role: "assistant",
      content: `👋 您好！我是 **${currentAgent.name}**，您的${currentAgent.role}。\n\n我可以帮您完成以下工作：\n- 创建和管理任务\n- 创建自定义智能体\n- 查看团队工作状态\n- 协调多智能体协作\n\n有什么我可以帮您的吗？`,
      timestamp: new Date("2024-01-01T00:00:00.000Z"),
    }]);
    setCurrentConversationId(null);
    setAttachments([]);
  };

  const handleAgentChange = (agent: Agent) => {
    if (selectedAgent && agent.id === selectedAgent.id) return;
    setSelectedAgent(agent);
    handleNewChat(agent);
  };

  const handleSend = () => {
    if (input.trim() && !isLoading && selectedAgent) {
      sendMessage(input);
    }
  };

  const handleCopy = async (content: string, id: string) => {
    await navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleFeedback = async (messageId: string, rating: "positive" | "negative") => {
    const newRating = messageFeedback[messageId] === rating ? undefined : rating;
    if (newRating) {
      setMessageFeedback(prev => ({ ...prev, [messageId]: newRating }));
    } else {
      setMessageFeedback(prev => {
        const next = { ...prev };
        delete next[messageId];
        return next;
      });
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

  const handleStopGeneration = () => {
    setIsLoading(false);
    setIsGenerating(false);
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
      if (recognition) {
        recognition.stop();
        setIsVoiceRecording(false);
      }
      return;
    }

    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const newRecognition = new SpeechRecognition();
      newRecognition.lang = 'zh-CN';
      newRecognition.continuous = false;
      newRecognition.interimResults = true;

      newRecognition.onstart = () => {
        setIsVoiceRecording(true);
      };

      newRecognition.onresult = (event: any) => {
        let transcript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setInput(transcript);
      };

      newRecognition.onend = () => {
        setIsVoiceRecording(false);
      };

      newRecognition.onerror = (event: any) => {
        console.error('语音识别错误:', event.error);
        setIsVoiceRecording(false);
      };

      newRecognition.start();
      setRecognition(newRecognition);
    } else {
      alert('您的浏览器不支持语音识别功能');
    }
  };

  const handleQuickCommand = (text: string) => {
    setInput(text);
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
        onNewChat={handleNewChat}
        onConversationSelect={loadConversation}
        onConversationDelete={deleteConversation}
        onConversationRename={handleRenameConversation}
        onSearchChange={setConversationSearchQuery}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
        tokenUsage={tokenUsage}
      />

      <main className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b flex items-center justify-between px-5 flex-shrink-0 bg-card/70 backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setShowHistory(!showHistory)}
            >
              <MessageSquare className="h-5 w-5" />
            </Button>

            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center">
                <Brain className="h-4 w-4 text-primary" />
              </div>
              <div>
                <h1 className="text-sm font-semibold text-foreground">
                  {selectedAgent.name}
                </h1>
                <p className="text-[11px] text-muted-foreground">
                  {selectedAgent.role}
                </p>
              </div>
            </div>

            {officeContext && (
              <>
                <div className="w-px h-6 bg-border mx-1" />
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => setShowContextPanel(!showContextPanel)}
                    >
                      <Database className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{officeContext.activeAgents}位智能体 · {officeContext.pendingTasks}任务</span>
                      <span className="sm:hidden">{officeContext.activeAgents} · {officeContext.pendingTasks}</span>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>办公数据上下文</TooltipContent>
                </Tooltip>
              </>
            )}

            {activeModelInfo && (
              <Badge variant="outline" className="text-xs gap-1.5 h-6 font-normal bg-muted/30">
                <SparklesIcon className="h-3 w-3 text-primary" />
                {activeModelInfo.name}
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => setIsFullscreen(!isFullscreen)}
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {isFullscreen ? "退出全屏" : "全屏"}
              </TooltipContent>
            </Tooltip>
          </div>
        </header>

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
          <ScrollArea className="flex-1">
            <div className="max-w-4xl mx-auto space-y-6 px-4 py-6 pb-8">
              {isLoadingMessages && (
                <div className="flex justify-center items-center py-12">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                  <span className="ml-2 text-sm text-muted-foreground">加载对话中...</span>
                </div>
              )}

              {!isLoadingMessages && messages.map((message) => {
                const isLastAssistantMsg = message.role === "assistant" && message.id === messages[messages.length - 1]?.id;
                const isCurrentlyStreaming = isLastAssistantMsg && isGenerating;
                return (
                  <div key={message.id} className="space-y-2">
                    {/* Tool Call Cards (M2-2.1) */}
                    {message.toolCalls && message.toolCalls.length > 0 && (
                      <div className="space-y-1.5">
                        {message.toolCalls.map((tc, idx) => (
                          <ToolCallCard
                            key={`tc-${message.id}-${idx}`}
                            toolName={tc.toolName}
                            status={tc.status === "pending" ? "running" : tc.status === "error" ? "error" : "success"}
                            thought={tc.thought}
                            params={tc.params}
                            result={tc.result}
                            duration={tc.duration}
                            error={tc.error}
                          />
                        ))}
                      </div>
                    )}

                    {/* Message bubble with StreamingMessage (M2-2.2) */}
                    <MessageBubble
                      message={message}
                      agentName={selectedAgent.name}
                      onCopy={(content) => handleCopy(content, message.id)}
                      onRegenerate={handleRegenerate}
                      onFeedback={(id, feedback) => handleFeedback(id, feedback === "up" ? "positive" : "negative")}
                      isStreaming={isCurrentlyStreaming}
                    />

                    {/* Citation Cards (M2-2.3) */}
                    {message.citations && message.citations.length > 0 && (
                      <CitationCard
                        citations={message.citations}
                        onViewOriginal={(id) => {
                          toast.info(`查看引用原文 #${id}`);
                        }}
                      />
                    )}
                  </div>
                );
              })}

              {!isLoadingMessages && messages.length === 1 && messages[0].role === "assistant" && messages[0].id.startsWith("welcome") && (
                <div className="mt-4 animate-fade-in">
                  <QuickCommands
                    agent={selectedAgent}
                    onSelect={handleQuickCommand}
                  />
                </div>
              )}

              {isGenerating && messages[messages.length - 1]?.role === "user" && (
                <div className="flex gap-3 justify-start max-w-4xl mr-auto">
                  <div className="flex-shrink-0">
                    <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-primary/15 to-primary/5 flex items-center justify-center">
                      <Brain className="h-4 w-4 text-primary" />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5 items-start">
                    <span className="text-[11px] font-medium text-muted-foreground px-1">
                      {selectedAgent.name}
                    </span>
                    <div className="bg-card border border-border/60 rounded-2xl rounded-tl-md px-4 py-3 shadow-sm">
                      <div className="flex items-center gap-2.5">
                        <div className="flex gap-1">
                          <div className="w-2 h-2 rounded-full bg-primary/40 animate-bounce" style={{ animationDelay: '0ms' }} />
                          <div className="w-2 h-2 rounded-full bg-primary/50 animate-bounce" style={{ animationDelay: '150ms' }} />
                          <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: '300ms' }} />
                        </div>
                        <span className="text-sm text-muted-foreground">正在思考...</span>
                      </div>
                      {officeContext && (
                        <div className="mt-2.5 flex items-center gap-1.5 text-xs text-muted-foreground/80 bg-muted/40 rounded-lg px-2.5 py-1.5">
                          <Database className="h-3 w-3" />
                          <span>已加载 {officeContext.activeAgents} 位智能体 · {officeContext.pendingTasks} 个任务 · {officeContext.knowledgeBases} 个知识库</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {autoInvokeResult && (
                <div className="flex gap-3 justify-start max-w-4xl mr-auto">
                  <div className="flex-shrink-0">
                    <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-primary/15 to-primary/5 flex items-center justify-center">
                      <SparklesIcon className="h-4 w-4 text-primary" />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5 items-start">
                    <span className="text-[11px] font-medium text-muted-foreground px-1">
                      自动技能调用
                    </span>
                    <div className="bg-primary/5 border border-primary/20 rounded-2xl rounded-tl-md px-4 py-3 max-w-[78%]">
                      <div className="flex items-center gap-2 mb-1.5">
                        <Badge variant="secondary" className="text-xs bg-primary/10 text-primary border-0">
                          {autoInvokeResult.skill || autoInvokeResult.intent}
                        </Badge>
                      </div>
                      <p className="text-sm text-foreground/80 whitespace-pre-wrap">
                        {autoInvokeResult.message}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </ScrollArea>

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

        {(showSearchPanel || showKnowledgePanel) && (
          <div className="border-t bg-card/50 backdrop-blur-sm px-4 py-3">
            <div className="max-w-3xl mx-auto">
              {showSearchPanel && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Globe className="h-4 w-4 text-blue-500" />
                      <span className="font-medium text-sm">联网搜索</span>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => {
                        setShowSearchPanel(false);
                        setSearchQuery("");
                        setSearchResults([]);
                      }}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleWebSearch();
                        }
                      }}
                      placeholder="输入搜索关键词..."
                      className="flex-1"
                    />
                    <Button
                      onClick={handleWebSearch}
                      disabled={isSearching || !searchQuery.trim()}
                      size="sm"
                    >
                      {isSearching ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Search className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                  {searchResults.length > 0 && (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {searchResults.map((result) => (
                        <div
                          key={result.id}
                          className="p-3 bg-background rounded-lg border hover:border-primary/50 cursor-pointer transition-colors"
                          onClick={() => handleAddSearchResult(result)}
                        >
                          <p className="font-medium text-sm line-clamp-1">{result.title}</p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {result.siteName} • {result.publishTime || "未知时间"}
                          </p>
                          <p className="text-xs mt-1 line-clamp-2">{result.snippet}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {showKnowledgePanel && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-violet-500" />
                      <span className="font-medium text-sm">本地知识库</span>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      onClick={() => {
                        setShowKnowledgePanel(false);
                        setKnowledgeSearchQuery("");
                        setKnowledgeResults([]);
                      }}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                  <Select
                    value={selectedKnowledgeBase?.id || ""}
                    onValueChange={(value) => {
                      const kb = knowledgeBases.find(k => k.id === value);
                      setSelectedKnowledgeBase(kb || null);
                    }}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="选择知识库" />
                    </SelectTrigger>
                    <SelectContent>
                      {knowledgeBases.map((kb) => (
                        <SelectItem key={kb.id} value={kb.id}>
                          {kb.name} ({kb.documentCount} 文档)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <div className="flex gap-2">
                    <Input
                      value={knowledgeSearchQuery}
                      onChange={(e) => setKnowledgeSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleKnowledgeSearch();
                        }
                      }}
                      placeholder="输入搜索内容..."
                      className="flex-1"
                      disabled={!selectedKnowledgeBase}
                    />
                    <Button
                      onClick={handleKnowledgeSearch}
                      disabled={isSearchingKnowledge || !knowledgeSearchQuery.trim() || !selectedKnowledgeBase}
                      size="sm"
                    >
                      {isSearchingKnowledge ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Search className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                  {knowledgeResults.length > 0 && (
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {knowledgeResults.map((result, idx) => (
                        <div
                          key={idx}
                          className="p-3 bg-background rounded-lg border hover:border-primary/50 cursor-pointer transition-colors"
                          onClick={() => handleAddKnowledgeResult(result)}
                        >
                          <p className="text-sm font-medium line-clamp-1">
                            {result.title || result.name || `结果 ${idx + 1}`}
                          </p>
                          <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                            {result.content || result.text || JSON.stringify(result).slice(0, 100)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* File Upload Area (M2-2.6) */}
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

        {/* Chat Input with QuickCommandPanel (M2-2.5) */}
        <div className="relative">
          {/* Quick Command Panel overlay */}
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
              // Show quick commands when typing "/"
              if (value.startsWith("/") && !value.includes(" ") && value.length <= 20) {
                setShowQuickCommands(true);
              } else {
                setShowQuickCommands(false);
              }
            }}
            onSend={handleSend}
            onStop={handleStopGeneration}
            onFileSelect={handleFileSelect}
            onWebSearch={() => {
              setShowSearchPanel(!showSearchPanel);
              setShowKnowledgePanel(false);
            }}
            onKnowledgeBase={() => {
              loadKnowledgeBases();
              setShowKnowledgePanel(!showKnowledgePanel);
              setShowSearchPanel(false);
            }}
            onVoiceInput={handleVoiceInput}
            attachments={attachments}
            onRemoveAttachment={removeAttachment}
            isLoading={isLoading}
            isVoiceRecording={isVoiceRecording}
            showWebSearch={showSearchPanel}
            showKnowledgeBase={showKnowledgePanel}
            placeholder={`向 ${selectedAgent.name} 提问...`}
          />
        </div>
      </main>
    </div>
  );
}

export default function ChatPage() {
  usePageTitle("对话中心");

  return (
    <Suspense fallback={
      <div className="flex items-center justify-center h-screen">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    }>
      <ChatContent />
    </Suspense>
  );
}
