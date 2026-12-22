import type { NodeProps } from '@xyflow/react';
import { Handle, Position } from '@xyflow/react';
import { Bell } from 'lucide-react';

export function NotifyNode({ data, selected }: NodeProps) {
  const nodeData = data as Record<string, unknown>;
  const notifyType = (nodeData?.notifyType as string) || 'message';
  const target = (nodeData?.target as string) || '未设置';
  const status = (nodeData?.status as string) || 'idle';

  const statusColorMap: Record<string, string> = {
    idle: 'bg-gray-400',
    running: 'bg-indigo-400 animate-pulse',
    success: 'bg-green-400',
    failed: 'bg-red-400',
    skipped: 'bg-yellow-400',
    waiting: 'bg-gray-300',
  };

  const notifyTypeLabel = notifyType === 'message' ? '消息' : notifyType === 'email' ? '邮件' : ' webhook';

  return (
    <div
      className={`relative rounded-lg border-2 shadow-lg min-w-[180px] transition-all ${
        selected
          ? 'border-indigo-400 ring-2 ring-indigo-400/30'
          : 'border-indigo-500/50'
      }`}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 rounded-t-lg bg-indigo-500 text-white text-sm font-medium">
        <Bell className="w-4 h-4" />
        <span>通知</span>
        <div className={`ml-auto w-2 h-2 rounded-full ${statusColorMap[status] || 'bg-gray-400'}`} />
      </div>
      {/* Body */}
      <div className="px-3 py-2 bg-gray-900 text-gray-400 text-xs space-y-1">
        <div className="truncate">类型: {notifyTypeLabel}</div>
        <div className="truncate">目标: {target}</div>
      </div>
      {/* Handles */}
      <Handle
        type="target"
        position={Position.Left}
        className="!w-3 !h-3 !bg-indigo-400 !border-2 !border-indigo-600"
      />
      <Handle
        type="source"
        position={Position.Right}
        className="!w-3 !h-3 !bg-indigo-400 !border-2 !border-indigo-600"
      />
    </div>
  );
}
