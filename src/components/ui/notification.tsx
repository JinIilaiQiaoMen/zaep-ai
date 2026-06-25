/**
 * 通知中心组件
 * 
 * 功能：
 * - 通知列表展示
 * - 未读计数徽章
 * - 标记已读/删除
 * - 通知类型筛选
 */

'use client';

import { useState, useEffect } from 'react';
import { useNotification, type Notification, type NotificationType } from '@/hooks/use-notification';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Trash2,
  X,
  Info,
  AlertTriangle,
  AlertCircle,
  CheckCircle,
  Clock,
  MessageSquare,
  Zap,
} from 'lucide-react';

// ==================== 图标映射 ====================

const notificationIcons: Record<NotificationType, React.ReactNode> = {
  task_assigned: <Zap className="w-4 h-4" />,
  workflow_completed: <CheckCircle className="w-4 h-4 text-green-500" />,
  workflow_failed: <AlertCircle className="w-4 h-4 text-red-500" />,
  agent_response: <MessageSquare className="w-4 h-4" />,
  system_alert: <AlertTriangle className="w-4 h-4 text-orange-500" />,
  cost_warning: <AlertCircle className="w-4 h-4 text-yellow-500" />,
  knowledge_updated: <Info className="w-4 h-4 text-blue-500" />,
  message_received: <MessageSquare className="w-4 h-4" />,
};

const notificationLabels: Record<NotificationType, string> = {
  task_assigned: '任务分配',
  workflow_completed: '工作流完成',
  workflow_failed: '工作流失败',
  agent_response: 'Agent回复',
  system_alert: '系统告警',
  cost_warning: '成本预警',
  knowledge_updated: '知识库更新',
  message_received: '新消息',
};

const priorityColors = {
  low: 'bg-gray-100 text-gray-600',
  medium: 'bg-blue-100 text-blue-600',
  high: 'bg-orange-100 text-orange-600',
  urgent: 'bg-red-100 text-red-600',
};

// ==================== 通知项组件 ====================

interface NotificationItemProps {
  notification: Notification;
  onMarkRead: (id: string) => void;
  onDelete: (id: string) => void;
}

function NotificationItem({ notification, onMarkRead, onDelete }: NotificationItemProps) {
  const [isHovered, setIsHovered] = useState(false);
  
  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    
    if (diff < 60000) return '刚刚';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}分钟前`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}小时前`;
    if (diff < 604800000) return `${Math.floor(diff / 86400000)}天前`;
    return date.toLocaleDateString('zh-CN');
  };

  return (
    <div
      className={cn(
        'p-4 border-b border-border transition-colors',
        !notification.read && 'bg-primary/5',
        isHovered && 'bg-muted/50'
      )}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="flex gap-3">
        {/* 图标 */}
        <div className="flex-shrink-0 mt-1">
          {notificationIcons[notification.type]}
        </div>

        {/* 内容 */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h4 className={cn(
              'text-sm font-medium',
              !notification.read && 'font-semibold'
            )}>
              {notification.title}
            </h4>
            <Badge
              variant="secondary"
              className={cn(
                'text-xs px-1.5 py-0.5',
                priorityColors[notification.priority]
              )}
            >
              {notification.priority === 'urgent' ? '紧急' :
               notification.priority === 'high' ? '高' :
               notification.priority === 'medium' ? '中' : '低'}
            </Badge>
          </div>
          
          <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
            {notification.message}
          </p>
          
          <div className="flex items-center gap-2 mt-2">
            <Badge variant="outline" className="text-xs">
              {notificationLabels[notification.type]}
            </Badge>
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {formatTime(notification.createdAt)}
            </span>
          </div>
        </div>

        {/* 操作按钮 */}
        {isHovered && (
          <div className="flex-shrink-0 flex gap-1">
            {!notification.read && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => onMarkRead(notification.id)}
                title="标记已读"
              >
                <Check className="w-4 h-4" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-red-500 hover:text-red-600"
              onClick={() => onDelete(notification.id)}
              title="删除"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

// ==================== 通知中心组件 ====================

interface NotificationCenterProps {
  userId?: string;
  className?: string;
}

export function NotificationCenter({ userId = 'default', className }: NotificationCenterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState<NotificationType | 'all' | 'unread'>('all');
  
  const {
    notifications,
    unreadCount,
    isConnected,
    isLoading,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearAll,
    fetchNotifications,
  } = useNotification({ userId });

  // 初始加载
  useEffect(() => {
    if (isOpen) {
      fetchNotifications();
    }
  }, [isOpen, fetchNotifications]);

  // 过滤通知
  const filteredNotifications = filter === 'all'
    ? notifications
    : filter === 'unread'
    ? notifications.filter(n => !n.read)
    : notifications.filter(n => n.type === filter);

  const unreadNotifications = notifications.filter(n => !n.read);

  return (
    <div className={cn('relative', className)}>
      {/* 通知按钮 */}
      <Button
        variant="ghost"
        size="icon"
        className="relative"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="通知中心"
      >
        {isConnected ? (
          <Bell className="w-5 h-5" />
        ) : (
          <BellOff className="w-5 h-5 text-muted-foreground" />
        )}
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs text-white font-medium">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </Button>

      {/* 通知面板 */}
      {isOpen && (
        <>
          {/* 背景遮罩 */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />

          {/* 面板 */}
          <div className="absolute right-0 top-full mt-2 w-96 max-h-[80vh] bg-background border border-border rounded-lg shadow-lg z-50 overflow-hidden">
            {/* 头部 */}
            <div className="p-4 border-b border-border bg-muted/30">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">通知中心</h3>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={markAllAsRead}
                    >
                      <CheckCheck className="w-4 h-4 mr-1" />
                      全部已读
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => setIsOpen(false)}
                  >
                    <X className="w-4 h-4" />
                  </Button>
                </div>
              </div>

              {/* 筛选标签 */}
              <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
                <button
                  className={cn(
                    'px-2 py-1 text-xs rounded-full whitespace-nowrap transition-colors',
                    filter === 'all'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted hover:bg-muted/80'
                  )}
                  onClick={() => setFilter('all')}
                >
                  全部 {notifications.length}
                </button>
                {unreadCount > 0 && (
                  <button
                    className={cn(
                      'px-2 py-1 text-xs rounded-full whitespace-nowrap transition-colors',
                      filter === 'unread'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted hover:bg-muted/80'
                    )}
                    onClick={() => setFilter('unread')}
                  >
                    未读 {unreadCount}
                  </button>
                )}
                {(Object.keys(notificationLabels) as NotificationType[]).slice(0, 4).map(type => (
                  <button
                    key={type}
                    className={cn(
                      'px-2 py-1 text-xs rounded-full whitespace-nowrap transition-colors',
                      filter === type
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted hover:bg-muted/80'
                    )}
                    onClick={() => setFilter(type)}
                  >
                    {notificationLabels[type]}
                  </button>
                ))}
              </div>

              {/* 连接状态 */}
              <div className="flex items-center gap-1 mt-2">
                <span className={cn(
                  'w-2 h-2 rounded-full',
                  isConnected ? 'bg-green-500' : 'bg-gray-400'
                )} />
                <span className="text-xs text-muted-foreground">
                  {isConnected ? '实时连接中' : '未连接'}
                </span>
              </div>
            </div>

            {/* 通知列表 */}
            <div className="max-h-96 overflow-y-auto">
              {isLoading ? (
                <div className="p-8 text-center text-muted-foreground">
                  <div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full mx-auto mb-2" />
                  <p className="text-sm">加载中...</p>
                </div>
              ) : filteredNotifications.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground">
                  <Bell className="w-12 h-12 mx-auto mb-3 opacity-20" />
                  <p className="text-sm">
                    {filter === 'all' ? '暂无通知' : '暂无符合条件的通知'}
                  </p>
                </div>
              ) : (
                filteredNotifications.map(notification => (
                  <NotificationItem
                    key={notification.id}
                    notification={notification}
                    onMarkRead={(id) => markAsRead([id])}
                    onDelete={(id) => deleteNotification([id])}
                  />
                ))
              )}
            </div>

            {/* 底部操作 */}
            {notifications.length > 0 && (
              <div className="p-3 border-t border-border bg-muted/30">
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full text-xs text-muted-foreground hover:text-red-500"
                  onClick={clearAll}
                >
                  <Trash2 className="w-4 h-4 mr-1" />
                  清空所有通知
                </Button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ==================== 通知 Toast 组件 ====================

interface NotificationToastProps {
  notification: Notification;
  onClose: () => void;
  autoClose?: number;
}

export function NotificationToast({ notification, onClose, autoClose = 5000 }: NotificationToastProps) {
  useEffect(() => {
    if (autoClose > 0) {
      const timer = setTimeout(onClose, autoClose);
      return () => clearTimeout(timer);
    }
  }, [autoClose, onClose]);

  return (
    <div className="fixed bottom-4 right-4 w-80 bg-background border border-border rounded-lg shadow-lg overflow-hidden animate-in slide-in-from-right">
      <div className="p-4">
        <div className="flex gap-3">
          <div className="flex-shrink-0">
            {notificationIcons[notification.type]}
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-sm font-medium">{notification.title}</h4>
            <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
              {notification.message}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 flex-shrink-0"
            onClick={onClose}
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      </div>
      
      {/* 进度条 */}
      {autoClose > 0 && (
        <div className="h-1 bg-primary/20">
          <div
            className="h-full bg-primary transition-all"
            style={{
              animation: `shrink ${autoClose}ms linear`,
            }}
          />
        </div>
      )}
      
      <style jsx>{`
        @keyframes shrink {
          from { width: 100%; }
          to { width: 0%; }
        }
      `}</style>
    </div>
  );
}

// ==================== 导出 ====================
// 组件在定义时已导出
