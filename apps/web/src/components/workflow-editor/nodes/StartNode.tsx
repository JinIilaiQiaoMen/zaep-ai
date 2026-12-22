import type { NodeProps } from '@xyflow/react';
import { Handle, Position } from '@xyflow/react';
import { Play } from 'lucide-react';

export function StartNode({ selected }: NodeProps) {
  return (
    <div
      className={`relative rounded-lg border-2 shadow-lg min-w-[160px] ${
        selected
          ? 'border-green-400 ring-2 ring-green-400/30'
          : 'border-green-500/50'
      }`}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 rounded-t-lg bg-green-500 text-white text-sm font-medium">
        <Play className="w-4 h-4" />
        <span>开始</span>
        <div className="ml-auto w-2 h-2 rounded-full bg-white animate-pulse" />
      </div>
      {/* Body */}
      <div className="px-3 py-2 bg-gray-900 text-gray-400 text-xs text-center">
        工作流入口节点
      </div>
      {/* Output Handle */}
      <Handle
        type="source"
        position={Position.Right}
        className="!w-3 !h-3 !bg-green-400 !border-2 !border-green-600"
      />
    </div>
  );
}
