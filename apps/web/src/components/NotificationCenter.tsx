"use client";

import { useState } from "react";
import { Bell, X, CheckCircle, AlertCircle, Info, Clock, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useSSE, type Notification } from "@/hooks/useSSE";
import { toast } from "@/components/Toast";

interface NotificationCenterProps {
  userId?: string;
}

const priorityIcons = {
  low: <Info className="h-4 w-4 text-slate-400" />,
  medium: <Clock className="h-4 w-4 text-blue-400" />,
  high: <AlertCircle className="h-4 w-4 text-yellow-400" />,
  urgent: <Zap className="h-4 w-4 text-red-400" />,
};

const typeIcons = {
  task_assigned: <CheckCircle className="h-4 w-4 text-green-400" />,
  workflow_completed: <CheckCircle className="h-4 w-4 text-green-400" />,
  workflow_failed: <AlertCircle className="h-4 w-4 text-red-400" />,
  agent_response: <Info className="h-4 w-4 text-blue-400" />,
  system_alert: <AlertCircle className="h-4 w-4 text-yellow-400" />,
  cost_warning: <Zap className="h-4 w-4 text-orange-400" />,
  knowledge_updated: <Info className="h-4 w-4 text-purple-400" />,
  message_received: <Bell className="h-4 w-4 text-pink-400" />,
};

const typeLabels = {
  task_assigned: "任务分配",
  workflow_completed: "工作流完成",
  workflow_failed: "工作流失败",
  agent_response: "智能体回复",
  system_alert: "系统告警",
  cost_warning: "成本预警",
  knowledge_updated: "知识库更新",
  message_received: "新消息",
};

function formatTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diff = now.getTime() - date.getTime();

  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return "刚刚";
  if (minutes < 60) return `${minutes}分钟前`;
  if (hours < 24) return `${hours}小时前`;
  if (days < 7) return `${days}天前`;

  return date.toLocaleDateString("zh-CN");
}

function NotificationItem({
  notification,
  onMarkAsRead,
}: {
  notification: Notification;
  onMarkAsRead: (id: string) => void;
}) {
  return (
    <div
      className={`p-3 rounded-lg cursor-pointer transition-all hover:bg-slate-100 dark:hover:bg-slate-800 ${
        notification.read ? "opacity-60" : "bg-slate-50 dark:bg-slate-800/50"
      }`}
      onClick={() => onMarkAsRead(notification.id)}
    >
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 mt-0.5">
          {typeIcons[notification.type as keyof typeof typeIcons] || (
            <Bell className="h-4 w-4 text-slate-400" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {notification.title}
            </span>
            <span className="text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
              {typeLabels[notification.type as keyof typeof typeLabels] || notification.type}
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">
            {notification.message}
          </p>
          <div className="flex items-center gap-3 mt-2">
            <span className="text-xs text-slate-400">
              {formatTime(notification.createdAt)}
            </span>
            <div className="flex items-center gap-1">
              {priorityIcons[notification.priority as keyof typeof priorityIcons]}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function NotificationCenter({ userId = "default" }: NotificationCenterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { notifications, unreadCount, isConnected, markAsRead, markAllAsRead } = useSSE({
    userId,
    onNotification: (notification) => {
      toast({
        type: notification.priority === "urgent" || notification.priority === "high" ? "warning" : "info",
        title: notification.title,
        message: notification.message,
        duration: 4000,
      });
    },
  });

  const handleMarkAsRead = (id: string) => {
    markAsRead(id);
    fetch(`/api/notifications`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, action: "mark_read", notificationIds: [id] }),
    }).catch(() => {});
  };

  const handleMarkAllAsRead = () => {
    markAllAsRead();
    fetch(`/api/notifications`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, action: "mark_all_read", notificationIds: [] }),
    }).catch(() => {});
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-medium text-white">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
          {!isConnected && (
            <span className="absolute top-0 right-0 h-2 w-2 rounded-full bg-gray-400" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="p-4 border-b border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">通知中心</h3>
            <div className="flex items-center gap-2">
              {isConnected ? (
                <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
                  </span>
                  实时
                </span>
              ) : (
                <span className="flex items-center gap-1 text-xs text-gray-500">
                  <span className="flex h-2 w-2 rounded-full bg-gray-400" />
                  离线
                </span>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  handleMarkAllAsRead();
                }}
                disabled={unreadCount === 0}
              >
                全部已读
              </Button>
            </div>
          </div>
        </div>

        <ScrollArea className="max-h-96">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-slate-500">
              <Bell className="h-10 w-10 mb-2 opacity-30" />
              <p className="text-sm">暂无通知</p>
            </div>
          ) : (
            <div className="p-2 space-y-2">
              {notifications.slice(0, 50).map((notification) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  onMarkAsRead={handleMarkAsRead}
                />
              ))}
            </div>
          )}
        </ScrollArea>

        <div className="p-3 border-t border-slate-200 dark:border-slate-700">
          <Button variant="ghost" size="sm" className="w-full" onClick={() => setIsOpen(false)}>
            关闭
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
