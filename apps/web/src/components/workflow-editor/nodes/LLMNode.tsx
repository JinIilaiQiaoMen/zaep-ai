import type { NodeProps } from '@xyflow/react';
import { Handle, Position } from '@xyflow/react';
import { Sparkles } from 'lucide-react';

export function LLMNode({ data, selected }: NodeProps) {
  const nodeData = data as Record<string, unknown>;
  const model = (nodeData?.model as string) || 'gpt-3.5-turbo';
  const temperature = (nodeData?.temperature as number) ?? 0.7;
  const status = (nodeData?.status as string) || 'idle';

  const statusColorMap: Record<string, string> = {
    idle: 'bg-gray-400',
    running: 'bg-blue-400 animate-pulse',
    success: 'bg-green-400',
    failed: 'bg-red-400',
    skipped: 'bg-yellow-400',
    waiting: 'bg-gray-300',
  };

  return (
    <div
      className={`relative rounded-lg border-2 shadow-lg min-w-[180px] transition-all ${
        selected
          ? 'border-blue-400 ring-2 ring-blue-400/30'
          : 'border-blue-500/50'
      } ${status === 'running' ? 'border-blue-400 shadow-blue-400/20' : ''}`}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 rounded-t-lg bg-blue-500 text-white text-sm font-medium">
        <Sparkles className="w-4 h-4" />
        <span>LLM 对话</span>
        <div className={`ml-auto w-2 h-2 rounded-full ${statusColorMap[status] || 'bg-gray-400'}`} />
      </div>
      {/* Body */}
      <div className="px-3 py-2 bg-gray-900 text-gray-400 text-xs space-y-1">
        <div className="truncate">模型: {model}</div>
        <div className="truncate">温度: {temperature}</div>
      </div>
      {/* Handles */}
      <Handle
        type="target"
        position={Position.Left}
        className="!w-3 !h-3 !bg-blue-400 !border-2 !border-blue-600"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!w-3 !h-3 !bg-blue-400 !border-2 !border-blue-600"
      />
    </div>
  );
}
