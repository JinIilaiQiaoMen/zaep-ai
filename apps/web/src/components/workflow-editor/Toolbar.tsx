"use client";

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  ArrowLeft,
  Save,
  Play,
  RotateCcw,
  RotateCw,
  LayoutGrid,
} from 'lucide-react';

// ==================== 类型定义 ====================

interface ToolbarProps {
  workflowName: string;
  onWorkflowNameChange: (name: string) => void;
  onSave: () => void;
  onRun: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenTemplates: () => void;
  isSaving: boolean;
  isRunning: boolean;
  canUndo: boolean;
  canRedo: boolean;
}

// ==================== 组件 ====================

export function Toolbar({
  workflowName,
  onWorkflowNameChange,
  onSave,
  onRun,
  onUndo,
  onRedo,
  onOpenTemplates,
  isSaving,
  isRunning,
  canUndo,
  canRedo,
}: ToolbarProps) {
  return (
    <div className="flex items-center justify-between px-4 py-2 border-b border-gray-700 bg-gray-900">
      {/* 左侧 */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="sm" className="gap-2 text-gray-400 hover:text-gray-200 hover:bg-gray-800">
          <ArrowLeft className="w-4 h-4" />
          返回
        </Button>
        <Input
          value={workflowName}
          onChange={(e) => onWorkflowNameChange(e.target.value)}
          className="w-64 h-8 text-sm font-medium bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-500 focus:border-blue-500"
        />
        <Badge variant="outline" className="text-xs border-gray-600 text-gray-400">
          草稿
        </Badge>
      </div>

      {/* 右侧 */}
      <div className="flex items-center gap-2">
        {/* 撤销/重做 */}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-gray-400 hover:text-gray-200 hover:bg-gray-800 disabled:opacity-30"
          onClick={onUndo}
          disabled={!canUndo}
        >
          <RotateCcw className="w-4 h-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-gray-400 hover:text-gray-200 hover:bg-gray-800 disabled:opacity-30"
          onClick={onRedo}
          disabled={!canRedo}
        >
          <RotateCw className="w-4 h-4" />
        </Button>

        {/* 模板库 */}
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 text-gray-400 hover:text-gray-200 hover:bg-gray-800"
          onClick={onOpenTemplates}
        >
          <LayoutGrid className="w-4 h-4" />
          模板库
        </Button>

        {/* 保存 */}
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 text-gray-400 hover:text-gray-200 hover:bg-gray-800"
          onClick={onSave}
          disabled={isSaving}
        >
          <Save className="w-4 h-4" />
          {isSaving ? '保存中...' : '保存'}
        </Button>

        {/* 运行 */}
        <Button
          size="sm"
          className="gap-2 bg-blue-600 hover:bg-blue-700 text-white"
          onClick={onRun}
          disabled={isRunning}
        >
          <Play className="w-4 h-4" />
          {isRunning ? '运行中...' : '运行'}
        </Button>
      </div>
    </div>
  );
}
