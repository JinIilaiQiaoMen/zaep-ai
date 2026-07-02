import type { NodeProps } from '@xyflow/react';
import { Handle, Position } from '@xyflow/react';
import { Repeat } from 'lucide-react';

export function LoopNode({ data, selected }: NodeProps) {
  const nodeData = data as Record<string, unknown>;
  const loopType = (nodeData?.loopType as string) || 'for';
  const iterations = (nodeData?.iterations as number) ?? 10;
  const status = (nodeData?.status as string) || 'idle';

  const statusColorMap: Record<string, string> = {
    idle: 'bg-gray-400',
    running: 'bg-pink-400 animate-pulse',
    success: 'bg-green-400',
    failed: 'bg-red-400',
    skipped: 'bg-yellow-400',
    waiting: 'bg-gray-300',
  };

  return (
    <div
      className={`relative rounded-lg border-2 shadow-lg min-w-[180px] transition-all ${
        selected
          ? 'border-pink-400 ring-2 ring-pink-400/30'
          : 'border-pink-500/50'
      }`}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 rounded-t-lg bg-pink-500 text-white text-sm font-medium">
        <Repeat className="w-4 h-4" />
        <span>循环</span>
        <div className={`ml-auto w-2 h-2 rounded-full ${statusColorMap[status] || 'bg-gray-400'}`} />
      </div>
      {/* Body */}
      <div className="px-3 py-2 bg-gray-900 text-gray-400 text-xs space-y-1">
        <div className="truncate">
          类型: {loopType === 'for' ? 'For' : loopType === 'forEach' ? 'ForEach' : 'While'}
        </div>
        {loopType !== 'while' && (
          <div className="truncate">次数: {iterations}</div>
        )}
      </div>
      {/* Handles */}
      <Handle
        type="target"
        position={Position.Left}
        className="!w-3 !h-3 !bg-pink-400 !border-2 !border-pink-600"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="loopBody"
        className="!w-3 !h-3 !bg-pink-400 !border-2 !border-pink-600"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="loopEnd"
        style={{ top: '70%' }}
        className="!w-3 !h-3 !bg-gray-400 !border-2 !border-gray-600"
      />
    </div>
  );
}
