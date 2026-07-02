import type { NodeProps } from '@xyflow/react';
import { Handle, Position } from '@xyflow/react';
import { GitBranch } from 'lucide-react';

export function ConditionNode({ data, selected }: NodeProps) {
  const nodeData = data as Record<string, unknown>;
  const condition = (nodeData?.condition as string) || '未设置';
  const status = (nodeData?.status as string) || 'idle';

  const statusColorMap: Record<string, string> = {
    idle: 'bg-gray-400',
    running: 'bg-yellow-400 animate-pulse',
    success: 'bg-green-400',
    failed: 'bg-red-400',
    skipped: 'bg-yellow-400',
    waiting: 'bg-gray-300',
  };

  return (
    <div
      className={`relative rounded-lg border-2 shadow-lg min-w-[180px] transition-all ${
        selected
          ? 'border-yellow-400 ring-2 ring-yellow-400/30'
          : 'border-yellow-500/50'
      }`}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 rounded-t-lg bg-yellow-500 text-white text-sm font-medium">
        <GitBranch className="w-4 h-4" />
        <span>条件判断</span>
        <div className={`ml-auto w-2 h-2 rounded-full ${statusColorMap[status] || 'bg-gray-400'}`} />
      </div>
      {/* Body */}
      <div className="px-3 py-2 bg-gray-900 text-gray-400 text-xs space-y-1">
        <div className="truncate font-mono">条件: {condition}</div>
        <div className="flex justify-between text-yellow-300/80">
          <span className="text-xs">是</span>
          <span className="text-xs">否</span>
        </div>
      </div>
      {/* Handles */}
      <Handle
        type="target"
        position={Position.Left}
        className="!w-3 !h-3 !bg-yellow-400 !border-2 !border-yellow-600"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="true"
        style={{ top: '35%' }}
        className="!w-3 !h-3 !bg-green-400 !border-2 !border-green-600"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="false"
        style={{ top: '65%' }}
        className="!w-3 !h-3 !bg-red-400 !border-2 !border-red-600"
      />
    </div>
  );
}
