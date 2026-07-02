import type { NodeProps } from '@xyflow/react';
import { Handle, Position } from '@xyflow/react';
import { StopCircle } from 'lucide-react';

export function EndNode({ selected }: NodeProps) {
  return (
    <div
      className={`relative rounded-lg border-2 shadow-lg min-w-[160px] ${
        selected
          ? 'border-red-400 ring-2 ring-red-400/30'
          : 'border-red-500/50'
      }`}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 rounded-t-lg bg-red-500 text-white text-sm font-medium">
        <StopCircle className="w-4 h-4" />
        <span>结束</span>
        <div className="ml-auto w-2 h-2 rounded-full bg-white/80" />
      </div>
      {/* Body */}
      <div className="px-3 py-2 bg-gray-900 text-gray-400 text-xs text-center">
        工作流出口节点
      </div>
      {/* Input Handle */}
      <Handle
        type="target"
        position={Position.Left}
        className="!w-3 !h-3 !bg-red-400 !border-2 !border-red-600"
      />
    </div>
  );
}
