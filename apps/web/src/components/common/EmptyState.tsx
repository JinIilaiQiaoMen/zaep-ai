"use client";

import { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  FolderOpen,
  SearchX,
  Plus,
  Upload,
  Bot,
  BookOpen,
  Workflow,
  Settings,
  Database,
  FileQuestion,
  Rocket,
  BarChart3,
} from "lucide-react";

/**
 * 空状态组件 - 为每个页面提供友好的空状态引导
 * M4-1.2: 所有页面的空状态提示和引导操作
 */

interface EmptyStateProps {
  /** 场景类型，自动选择合适的图标和建议 */
  scenario?: EmptyScenario;
  /** 自定义标题 */
  title?: string;
  /** 自定义描述 */
  description?: string;
  /** 自定义图标 */
  icon?: ReactNode;
  /** 主操作按钮文本 */
  actionText?: string;
  /** 主操作按钮点击回调 */
  onAction?: () => void;
  /** 次操作按钮文本 */
  secondaryActionText?: string;
  /** 次操作按钮点击回调 */
  onSecondaryAction?: () => void;
  /** 是否显示搜索提示 */
  showSearchHint?: boolean;
}

export type EmptyScenario =
  | "knowledge-base"
  | "documents"
  | "agents"
  | "workflows"
  | "chat"
  | "skills"
  | "rpa"
  | "search-results"
  | "data"
  | "general";

/** 各场景的默认配置 */
const SCENARIO_CONFIG: Record<
  EmptyScenario,
  { icon: ReactNode; title: string; description: string; actionText: string }
> = {
  "knowledge-base": {
    icon: <BookOpen className="h-12 w-12 text-purple-400" />,
    title: "还没有知识库",
    description: "创建你的第一个知识库，上传文档让 AI 学会回答你的问题",
    actionText: "创建知识库",
  },
  documents: {
    icon: <Upload className="h-12 w-12 text-blue-400" />,
    title: "还没有文档",
    description: "上传文档到知识库，支持 PDF、Word、Excel 等格式",
    actionText: "上传文档",
  },
  agents: {
    icon: <Bot className="h-12 w-12 text-green-400" />,
    title: "还没有 Agent",
    description: "创建你的第一个智能助手，让它帮你完成各种任务",
    actionText: "创建 Agent",
  },
  workflows: {
    icon: <Workflow className="h-12 w-12 text-cyan-400" />,
    title: "还没有工作流",
    description: "创建工作流来自动化复杂任务，或从模板库选择一个开始",
    actionText: "创建工作流",
  },
  chat: {
    icon: <Bot className="h-12 w-12 text-emerald-400" />,
    title: "开始对话",
    description: "和 AI 助手开始一段新对话，输入问题或使用快捷指令",
    actionText: "新建对话",
  },
  skills: {
    icon: <Settings className="h-12 w-12 text-orange-400" />,
    title: "还没有安装技能",
    description: "浏览技能市场，安装需要的技能来增强 AI 能力",
    actionText: "浏览技能",
  },
  rpa: {
    icon: <Rocket className="h-12 w-12 text-pink-400" />,
    title: "还没有自动化任务",
    description: "创建 RPA 任务来自动化重复性工作，解放你的时间",
    actionText: "创建任务",
  },
  "search-results": {
    icon: <SearchX className="h-12 w-12 text-gray-400" />,
    title: "没有找到结果",
    description: "试试调整搜索关键词或筛选条件",
    actionText: "重新搜索",
  },
  data: {
    icon: <Database className="h-12 w-12 text-indigo-400" />,
    title: "还没有数据",
    description: "导入数据或连接数据源来开始分析",
    actionText: "导入数据",
  },
  general: {
    icon: <FolderOpen className="h-12 w-12 text-gray-400" />,
    title: "暂无内容",
    description: "这里还没有任何内容，点击下方按钮开始",
    actionText: "开始创建",
  },
};

export function EmptyState({
  scenario = "general",
  title,
  description,
  icon,
  actionText,
  onAction,
  secondaryActionText,
  onSecondaryAction,
  showSearchHint = false,
}: EmptyStateProps) {
  const config = SCENARIO_CONFIG[scenario];

  return (
    <div className="flex items-center justify-center min-h-[400px]">
      <Card className="max-w-md w-full border-gray-800 bg-gray-950/50">
        <CardContent className="flex flex-col items-center gap-4 py-8">
          {/* 图标 */}
          <div className="flex items-center justify-center w-20 h-20 rounded-full bg-gray-900/50 border border-gray-800">
            {icon || config.icon}
          </div>

          {/* 标题 */}
          <h3 className="text-lg font-semibold text-gray-200">
            {title || config.title}
          </h3>

          {/* 描述 */}
          <p className="text-sm text-gray-500 text-center max-w-[300px]">
            {description || config.description}
          </p>

          {/* 搜索提示 */}
          {showSearchHint && (
            <p className="text-xs text-gray-600">
              <FileQuestion className="h-3 w-3 inline mr-1" />
              也可以通过搜索查找已有内容
            </p>
          )}

          {/* 操作按钮 */}
          <div className="flex gap-2 mt-2">
            {onAction && (
              <Button
                onClick={onAction}
                className="gap-1 bg-blue-600 hover:bg-blue-700 text-white"
              >
                <Plus className="h-4 w-4" />
                {actionText || config.actionText}
              </Button>
            )}
            {onSecondaryAction && (
              <Button
                variant="outline"
                onClick={onSecondaryAction}
                className="text-gray-400 border-gray-700 hover:bg-gray-800"
              >
                {secondaryActionText}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * 内联空状态 - 用于卡片/列表内的轻量提示
 */
export function InlineEmpty({
  message = "暂无数据",
  actionText,
  onAction,
}: {
  message?: string;
  actionText?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-2 py-8 text-gray-500">
      <BarChart3 className="h-8 w-8 text-gray-600" />
      <p className="text-sm">{message}</p>
      {onAction && actionText && (
        <Button
          size="sm"
          variant="ghost"
          onClick={onAction}
          className="text-blue-500 hover:text-blue-400"
        >
          {actionText}
        </Button>
      )}
    </div>
  );
}

export default EmptyState;
