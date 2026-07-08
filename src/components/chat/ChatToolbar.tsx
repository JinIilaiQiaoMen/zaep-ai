"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { Input } from "@/components/ui/input";
import {
  Maximize2,
  Minimize2,
  Database,
  SparklesIcon,
  Globe,
  BookOpen,
  Search,
  X,
  Users,
  Bot,
  Zap,
  Brain,
  ListTodo,
} from "lucide-react";
import type { Agent, OfficeContext, ModelInfo, SearchResult, KnowledgeBase, KnowledgeResult } from "./types";

interface ChatToolbarProps {
  selectedAgent: Agent;
  officeContext?: OfficeContext;
  activeModelInfo?: ModelInfo;
  isFullscreen: boolean;
  showSearchPanel: boolean;
  showKnowledgePanel: boolean;
  searchQuery: string;
  isSearching: boolean;
  searchResults: SearchResult[];
  knowledgeBases: KnowledgeBase[];
  selectedKnowledgeBase: KnowledgeBase | null;
  knowledgeSearchQuery: string;
  isSearchingKnowledge: boolean;
  knowledgeResults: KnowledgeResult[];
  collaborationMode: 'auto' | 'normal' | 'collaboration';

  onToggleFullscreen: () => void;
  onSearchChange: (query: string) => void;
  onWebSearch: () => void;
  onAddSearchResult: (result: SearchResult) => void;
  onKnowledgeBaseSelect: (kb: KnowledgeBase | null) => void;
  onKnowledgeSearchChange: (query: string) => void;
  onKnowledgeSearch: () => void;
  onAddKnowledgeResult: (result: KnowledgeResult) => void;
  onCloseSearchPanel: () => void;
  onCloseKnowledgePanel: () => void;
  onCollaborationModeChange: (mode: 'auto' | 'normal' | 'collaboration') => void;
  onCreateTask?: () => void;
}

export function ChatToolbar({
  selectedAgent,
  officeContext,
  activeModelInfo,
  isFullscreen,
  showSearchPanel,
  showKnowledgePanel,
  searchQuery,
  isSearching,
  searchResults,
  knowledgeBases,
  selectedKnowledgeBase,
  knowledgeSearchQuery,
  isSearchingKnowledge,
  knowledgeResults,
  collaborationMode,
  onToggleFullscreen,
  onSearchChange,
  onWebSearch,
  onAddSearchResult,
  onKnowledgeBaseSelect,
  onKnowledgeSearchChange,
  onKnowledgeSearch,
  onAddKnowledgeResult,
  onCloseSearchPanel,
  onCloseKnowledgePanel,
  onCollaborationModeChange,
  onCreateTask,
}: ChatToolbarProps) {
  return (
    <>
      <header className="h-14 border-b flex items-center justify-between px-5 flex-shrink-0 bg-card/70 backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center">
              <SparklesIcon className="h-4 w-4 text-primary" />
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
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Database className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{officeContext.activeAgents}位智能体 · {officeContext.pendingTasks}任务</span>
              <span className="sm:hidden">{officeContext.activeAgents} · {officeContext.pendingTasks}</span>
            </div>
          )}

          {activeModelInfo && (
            <Badge variant="outline" className="text-xs gap-1.5 h-6 font-normal bg-muted/30">
              <SparklesIcon className="h-3 w-3 text-primary" />
              {activeModelInfo.name}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-1">
          {onCreateTask && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1.5 px-2.5 text-xs"
                  onClick={onCreateTask}
                >
                  <ListTodo className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">创建任务</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                将当前对话转化为自动化任务
              </TooltipContent>
            </Tooltip>
          )}

          <Tooltip>
            <TooltipTrigger asChild>
              <div className="flex items-center">
                <Select
                  value={collaborationMode}
                  onValueChange={(value) => onCollaborationModeChange(value as 'auto' | 'normal' | 'collaboration')}
                >
                  <SelectTrigger className="h-8 w-auto gap-1.5 text-xs border-0 bg-transparent hover:bg-muted/60 focus:ring-0 px-2">
                    <SparklesIcon className="h-3.5 w-3.5 text-primary" />
                    <span className="hidden sm:inline">
                      {collaborationMode === 'auto' && '自由模式'}
                      {collaborationMode === 'normal' && '普通对话'}
                      {collaborationMode === 'collaboration' && '协作模式'}
                    </span>
                  </SelectTrigger>
                  <SelectContent align="end" className="w-40">
                    <SelectItem value="auto" className="text-sm">
                      <div className="flex items-center gap-2">
                        <Brain className="h-4 w-4 text-primary" />
                        <span>自由模式（AI判断）</span>
                      </div>
                    </SelectItem>
                    <SelectItem value="normal" className="text-sm">
                      <div className="flex items-center gap-2">
                        <Zap className="h-4 w-4 text-green-500" />
                        <span>普通对话</span>
                      </div>
                    </SelectItem>
                    <SelectItem value="collaboration" className="text-sm">
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-violet-500" />
                        <span>协作模式</span>
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </TooltipTrigger>
            <TooltipContent>
              协作模式
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={onToggleFullscreen}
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
                    onClick={onCloseSearchPanel}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
                <div className="flex gap-2">
                  <Input
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        onWebSearch();
                      }
                    }}
                    placeholder="输入搜索关键词..."
                    className="flex-1"
                  />
                  <Button
                    onClick={onWebSearch}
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
                  <div className="space-y-2 max-h-48 overflow-y-auto scrollbar-thin">
                    {searchResults.map((result) => (
                      <div
                        key={result.id}
                        className="p-3 bg-background rounded-lg border hover:border-primary/50 cursor-pointer transition-colors"
                        onClick={() => onAddSearchResult(result)}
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
                    onClick={onCloseKnowledgePanel}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
                <Select
                  value={selectedKnowledgeBase?.id || ""}
                  onValueChange={(value) => {
                    const kb = knowledgeBases.find(k => k.id === value);
                    onKnowledgeBaseSelect(kb || null);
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
                    onChange={(e) => onKnowledgeSearchChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        onKnowledgeSearch();
                      }
                    }}
                    placeholder="输入搜索内容..."
                    className="flex-1"
                    disabled={!selectedKnowledgeBase}
                  />
                  <Button
                    onClick={onKnowledgeSearch}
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
                  <div className="space-y-2 max-h-48 overflow-y-auto scrollbar-thin">
                    {knowledgeResults.map((result, idx) => (
                      <div
                        key={idx}
                        className="p-3 bg-background rounded-lg border hover:border-primary/50 cursor-pointer transition-colors"
                        onClick={() => onAddKnowledgeResult(result)}
                      >
                        <p className="text-sm font-medium line-clamp-1">
                          {result.title || `结果 ${idx + 1}`}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                          {result.content || JSON.stringify(result).slice(0, 100)}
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
    </>
  );
}