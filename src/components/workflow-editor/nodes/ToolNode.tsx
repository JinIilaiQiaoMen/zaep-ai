import type { NodeProps } from '@xyflow/react';
import { Handle, Position } from '@xyflow/react';
import { Bot } from 'lucide-react';

export function ToolNode({ data, selected }: NodeProps) {
  const nodeData = data as Record<string, unknown>;
  const toolName = (nodeData?.toolName as string) || '未设置';
  const status = (nodeData?.status as string) || 'idle';

  const statusColorMap: Record<string, string> = {
    idle: 'bg-gray-400',
    running: 'bg-orange-400 animate-pulse',
    success: 'bg-green-400',
    failed: 'bg-red-400',
    skipped: 'bg-yellow-400',
    waiting: 'bg-gray-300',
  };

  return (
    <div
      className={`relative rounded-lg border-2 shadow-lg min-w-[180px] transition-all ${
        selected
          ? 'border-orange-400 ring-2 ring-orange-400/30'
          : 'border-orange-500/50'
      }`}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 rounded-t-lg bg-orange-500 text-white text-sm font-medium">
        <Bot className="w-4 h-4" />
        <span>工具调用</span>
        <div className={`ml-auto w-2 h-2 rounded-full ${statusColorMap[status] || 'bg-gray-400'}`} />
      </div>
      {/* Body */}
      <div className="px-3 py-2 bg-gray-900 text-gray-400 text-xs space-y-1">
        <div className="truncate">工具: {toolName}</div>
      </div>
      {/* Handles */}
      <Handle
        type="target"
        position={Position.Left}
        className="!w-3 !h-3 !bg-orange-400 !border-2 !border-orange-600"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!w-3 !h-3 !bg-orange-400 !border-2 !border-orange-600"
      />
    </div>
  );
}
