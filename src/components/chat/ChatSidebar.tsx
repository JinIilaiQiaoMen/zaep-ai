"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArrowLeft,
  Plus,
  Search,
  MessageSquare,
  Clock,
  Edit3,
  Trash2,
  Download,
  MoreVertical,
  ChevronDown,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Conversation, Agent } from "./types";

interface ChatSidebarProps {
  agents: Agent[];
  selectedAgent: Agent;
  conversations: Conversation[];
  currentConversationId: string | null;
  conversationSearchQuery: string;
  showHistory: boolean;
  onAgentChange: (agent: Agent) => void;
  onNewChat: () => void;
  onConversationSelect: (convId: string) => void;
  onConversationDelete: (convId: string) => void;
  onConversationRename: (convId: string, newTitle: string) => void;
  onConversationExport: (conv: Conversation) => void;
  onSearchChange: (query: string) => void;
  onToggleHistory: () => void;
}

function groupConversationsByDate(conversations: Conversation[]) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterday = today - 86400000;
  const sevenDaysAgo = today - 7 * 86400000;
  const thirtyDaysAgo = today - 30 * 86400000;

  const groups: Record<string, Conversation[]> = {
    today: [],
    yesterday: [],
    last7days: [],
    last30days: [],
    older: [],
  };

  conversations.forEach((conv) => {
    const time = new Date(conv.timestamp).getTime();
    if (time >= today) {
      groups.today.push(conv);
    } else if (time >= yesterday) {
      groups.yesterday.push(conv);
    } else if (time >= sevenDaysAgo) {
      groups.last7days.push(conv);
    } else if (time >= thirtyDaysAgo) {
      groups.last30days.push(conv);
    } else {
      groups.older.push(conv);
    }
  });

  return groups;
}

const groupLabels: Record<string, string> = {
  today: "今天",
  yesterday: "昨天",
  last7days: "7天内",
  last30days: "30天内",
  older: "更早",
};

function formatTime(date: Date | string) {
  const now = new Date();
  const dateObj = typeof date === "string" ? new Date(date) : date;
  if (isNaN(dateObj.getTime())) return "未知时间";
  
  const diff = now.getTime() - dateObj.getTime();
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  if (hours < 1) return "刚刚";
  if (hours < 24) return `${hours}小时前`;
  if (days < 7) return `${days}天前`;
  return dateObj.toLocaleDateString("zh-CN");
}

function getStatusColor(status: string) {
  switch (status) {
    case "online":
    case "active":
      return "bg-emerald-500";
    case "busy":
      return "bg-amber-500";
    default:
      return "bg-slate-400";
  }
}

function getStatusText(status: string) {
  switch (status) {
    case "online":
    case "active":
      return "在线";
    case "busy":
      return "忙碌";
    default:
      return "离线";
  }
}

export function ChatSidebar({
  agents,
  selectedAgent,
  conversations,
  currentConversationId,
  conversationSearchQuery,
  showHistory,
  onAgentChange,
  onNewChat,
  onConversationSelect,
  onConversationDelete,
  onConversationRename,
  onConversationExport,
  onSearchChange,
  onToggleHistory,
}: ChatSidebarProps) {
  const router = useRouter();
  const [renameDialogOpen, setRenameDialogOpen] = useState(false);
  const [renameConvId, setRenameConvId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");

  const filteredConversations = conversations.filter(
    (conv) =>
      !conversationSearchQuery ||
      conv.title.toLowerCase().includes(conversationSearchQuery.toLowerCase()) ||
      conv.lastMessage.toLowerCase().includes(conversationSearchQuery.toLowerCase())
  );

  const groupedConversations = groupConversationsByDate(filteredConversations);

  const handleRename = (convId: string, currentTitle: string) => {
    setRenameConvId(convId);
    setNewTitle(currentTitle);
    setRenameDialogOpen(true);
  };

  const handleRenameSubmit = () => {
    if (renameConvId && newTitle.trim()) {
      onConversationRename(renameConvId, newTitle.trim());
      setRenameDialogOpen(false);
      setRenameConvId(null);
      setNewTitle("");
    }
  };

  return (
    <>
      <aside
        className={cn(
          "w-72 flex-shrink-0 border-r bg-card flex flex-col transition-all duration-300",
          showHistory
            ? "translate-x-0"
            : "-translate-x-full lg:translate-x-0 absolute lg:relative z-50 h-full"
        )}
      >
        {/* Agent 选择区域 */}
        <div className="p-4 border-b bg-gradient-to-b from-muted/50 to-transparent">
          <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <span className="text-xs font-semibold text-foreground/90">智能体</span>
          </div>
            <Badge variant="secondary" className="text-[10px] h-5 px-2 font-medium">
              {agents.length} 位
            </Badge>
          </div>
          
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className="w-full justify-start gap-3 p-3 h-auto hover:bg-muted/80 rounded-xl border border-border/50 bg-card soft-shadow hover-lift"
              >
                <div className="relative">
                  <Avatar className="h-10 w-10 rounded-xl">
                    <AvatarFallback className="bg-gradient-to-br from-primary/15 to-primary/5 text-primary text-sm font-semibold rounded-xl">
                      {selectedAgent.name.charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                  <span
                    className={cn(
                      "absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card shadow-sm",
                      getStatusColor(selectedAgent.status)
                    )}
                  />
                </div>
                <div className="flex-1 text-left min-w-0">
                  <p className="font-semibold text-sm text-foreground">
                    {selectedAgent.name}
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="text-xs text-muted-foreground">
                      {selectedAgent.role}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      getStatusColor(selectedAgent.status)
                    )} />
                    <span className="text-[11px] text-muted-foreground/80">
                      {getStatusText(selectedAgent.status)}
                    </span>
                  </div>
                </div>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-72 p-1.5 z-[100]">
              <div className="px-3 py-2 text-xs font-medium text-muted-foreground">
                选择智能体
              </div>
              {agents.map((agent) => (
                <DropdownMenuItem
                  key={agent.id}
                  onClick={() => {
                    onAgentChange(agent);
                  }}
                  className={cn(
                    "gap-3 p-2.5 cursor-pointer rounded-lg mb-0.5",
                    agent.id === selectedAgent.id && "bg-primary/10"
                  )}
                >
                  <div className="relative">
                    <Avatar className="h-9 w-9 rounded-lg">
                      <AvatarFallback className="bg-primary/10 text-primary text-xs font-medium rounded-lg">
                        {agent.name.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    <span
                      className={cn(
                        "absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-background",
                        getStatusColor(agent.status)
                      )}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{agent.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {agent.role}
                    </p>
                    {agent.department && (
                      <p className="text-[11px] text-muted-foreground/70 mt-0.5">
                        {agent.department}
                      </p>
                    )}
                  </div>
                  <Badge variant="outline" className="text-[10px] h-4 px-1.5">
                    {getStatusText(agent.status)}
                  </Badge>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* 新建对话按钮 */}
        <div className="p-3 border-b">
          <Button
            onClick={onNewChat}
            className="w-full justify-start gap-2 gradient-primary hover:opacity-90 text-primary-foreground shadow-md hover:shadow-lg transition-all duration-200"
          >
            <Plus className="h-4 w-4" />
            新对话
          </Button>
          <Button
            onClick={() => router.push("/agent-console")}
            variant="ghost"
            className="w-full justify-start gap-2 mt-2 hover:bg-muted/60"
          >
            <ArrowLeft className="h-4 w-4" />
            返回控制台
          </Button>
        </div>

        {/* 对话历史 */}
        <div className="flex-1 overflow-hidden flex flex-col">
          <div className="p-3 pb-2">
            <div className="flex items-center justify-between mb-2 px-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground/90">
                <MessageSquare className="h-4 w-4 text-primary/70" />
                <span>对话历史</span>
              </div>
              <span className="text-xs text-muted-foreground">
                {conversations.length} 条
              </span>
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground/60" />
              <Input
                placeholder="搜索对话..."
                value={conversationSearchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                className="text-sm pl-9 h-9 bg-muted/50 border-border/60 focus-visible:ring-primary/20"
              />
            </div>
          </div>

          <ScrollArea className="flex-1 px-2 pb-2">
            {filteredConversations.length === 0 ? (
              <div className="text-center py-12 px-4">
                <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-muted/60 flex items-center justify-center">
                  <MessageSquare className="h-6 w-6 text-muted-foreground/40" />
                </div>
                <p className="text-sm font-medium text-foreground/70">
                  {conversationSearchQuery ? "未找到匹配的对话" : "暂无对话记录"}
                </p>
                <p className="text-xs text-muted-foreground/70 mt-1">
                  开始新对话吧
                </p>
              </div>
            ) : (
                Object.entries(groupedConversations).map(
                  ([group, groupConvs]) =>
                    groupConvs.length > 0 && (
                      <div key={group} className="mb-3">
                        <div className="px-2 py-1 text-xs font-medium text-muted-foreground/70">
                          {groupLabels[group]}
                        </div>
                        <div className="space-y-1">
                          {groupConvs.map((conv) => (
                            <div
                              key={conv.id}
                              className={cn(
                                "group relative p-3 rounded-xl cursor-pointer transition-all duration-200",
                                currentConversationId === conv.id
                                  ? "bg-primary/10 border border-primary/20 shadow-sm"
                                  : "hover:bg-muted/60 border border-transparent"
                              )}
                              onClick={() => onConversationSelect(conv.id)}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex-1 min-w-0">
                                  <p className="font-medium text-sm line-clamp-1 text-foreground">
                                    {conv.title}
                                  </p>
                                  <p className="text-xs text-muted-foreground line-clamp-1 mt-1">
                                    {conv.lastMessage || "新对话"}
                                  </p>
                                  <div className="flex items-center gap-1.5 mt-2">
                                    <Clock className="h-3 w-3 text-muted-foreground/60" />
                                    <span className="text-[11px] text-muted-foreground/70">
                                      {formatTime(conv.timestamp)}
                                    </span>
                                    {conv.agentName && (
                                      <>
                                        <span className="text-muted-foreground/30">·</span>
                                        <span className="text-[11px] text-muted-foreground/70">
                                          {conv.agentName}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 hover:bg-background"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleRename(conv.id, conv.title);
                                    }}
                                    title="重命名"
                                  >
                                    <Edit3 className="h-3.5 w-3.5 text-muted-foreground" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 hover:bg-background"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onConversationExport(conv);
                                    }}
                                    title="导出"
                                  >
                                    <Download className="h-3.5 w-3.5 text-muted-foreground" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 hover:bg-background hover:text-destructive"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onConversationDelete(conv.id);
                                    }}
                                    title="删除"
                                  >
                                    <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                                  </Button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )
                )
              )}
            </ScrollArea>
        </div>
      </aside>

      {/* 重命名对话框 */}
      <Dialog open={renameDialogOpen} onOpenChange={setRenameDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>重命名对话</DialogTitle>
            <DialogDescription>为对话输入新的标题</DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <div className="space-y-2">
              <Label htmlFor="title">对话标题</Label>
              <Input
                id="title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="输入对话标题"
                maxLength={50}
                autoFocus
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setRenameDialogOpen(false);
                setRenameConvId(null);
                setNewTitle("");
              }}
            >
              取消
            </Button>
            <Button onClick={handleRenameSubmit} disabled={!newTitle.trim()}>
              确认
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
