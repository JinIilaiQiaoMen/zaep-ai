import type { NodeProps } from '@xyflow/react';
import { Handle, Position } from '@xyflow/react';
import { Clock } from 'lucide-react';

export function WaitNode({ data, selected }: NodeProps) {
  const nodeData = data as Record<string, unknown>;
  const waitType = (nodeData?.waitType as string) || 'duration';
  const duration = (nodeData?.duration as number) ?? 1000;
  const status = (nodeData?.status as string) || 'idle';

  const statusColorMap: Record<string, string> = {
    idle: 'bg-gray-400',
    running: 'bg-gray-400 animate-pulse',
    success: 'bg-green-400',
    failed: 'bg-red-400',
    skipped: 'bg-yellow-400',
    waiting: 'bg-gray-300',
  };

  const waitTypeLabel = waitType === 'duration' ? '固定时长' : waitType === 'until' ? '指定时间' : '等待事件';

  return (
    <div
      className={`relative rounded-lg border-2 shadow-lg min-w-[180px] transition-all ${
        selected
          ? 'border-gray-400 ring-2 ring-gray-400/30'
          : 'border-gray-500/50'
      }`}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 rounded-t-lg bg-gray-500 text-white text-sm font-medium">
        <Clock className="w-4 h-4" />
        <span>等待</span>
        <div className={`ml-auto w-2 h-2 rounded-full ${statusColorMap[status] || 'bg-gray-400'}`} />
      </div>
      {/* Body */}
      <div className="px-3 py-2 bg-gray-900 text-gray-400 text-xs space-y-1">
        <div className="truncate">类型: {waitTypeLabel}</div>
        {waitType === 'duration' && (
          <div className="truncate">时长: {duration >= 1000 ? `${duration / 1000}s` : `${duration}ms`}</div>
        )}
      </div>
      {/* Handles */}
      <Handle
        type="target"
        position={Position.Left}
        className="!w-3 !h-3 !bg-gray-400 !border-2 !border-gray-600"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!w-3 !h-3 !bg-gray-400 !border-2 !border-gray-600"
      />
    </div>
  );
}
