import type { NodeProps } from '@xyflow/react';
import { Handle, Position } from '@xyflow/react';
import { Search } from 'lucide-react';

export function KnowledgeNode({ data, selected }: NodeProps) {
  const nodeData = data as Record<string, unknown>;
  const knowledgeBaseId = (nodeData?.knowledgeBaseId as string) || '未设置';
  const topK = (nodeData?.topK as number) ?? 5;
  const status = (nodeData?.status as string) || 'idle';

  const statusColorMap: Record<string, string> = {
    idle: 'bg-gray-400',
    running: 'bg-purple-400 animate-pulse',
    success: 'bg-green-400',
    failed: 'bg-red-400',
    skipped: 'bg-yellow-400',
    waiting: 'bg-gray-300',
  };

  return (
    <div
      className={`relative rounded-lg border-2 shadow-lg min-w-[180px] transition-all ${
        selected
          ? 'border-purple-400 ring-2 ring-purple-400/30'
          : 'border-purple-500/50'
      }`}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 rounded-t-lg bg-purple-500 text-white text-sm font-medium">
        <Search className="w-4 h-4" />
        <span>知识库检索</span>
        <div className={`ml-auto w-2 h-2 rounded-full ${statusColorMap[status] || 'bg-gray-400'}`} />
      </div>
      {/* Body */}
      <div className="px-3 py-2 bg-gray-900 text-gray-400 text-xs space-y-1">
        <div className="truncate">知识库: {knowledgeBaseId}</div>
        <div className="truncate">TopK: {topK}</div>
      </div>
      {/* Handles */}
      <Handle
        type="target"
        position={Position.Left}
        className="!w-3 !h-3 !bg-purple-400 !border-2 !border-purple-600"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!w-3 !h-3 !bg-purple-400 !border-2 !border-purple-600"
      />
    </div>
  );
}
