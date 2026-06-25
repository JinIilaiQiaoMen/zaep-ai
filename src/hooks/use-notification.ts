/**
 * 通知系统 Hook
 * 
 * 功能：
 * - 长轮询获取新通知
 * - 通知状态管理
 * - 未读计数
 */

'use client';

import { useState, useEffect, useCallback, useRef } from 'react';

// ==================== 类型定义 ====================

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  priority: NotificationPriority;
  data?: Record<string, any>;
  read: boolean;
  createdAt: string;
  expiresAt?: string;
}

export type NotificationType = 
  | 'task_assigned'
  | 'workflow_completed'
  | 'workflow_failed'
  | 'agent_response'
  | 'system_alert'
  | 'cost_warning'
  | 'knowledge_updated'
  | 'message_received';

export type NotificationPriority = 'low' | 'medium' | 'high' | 'urgent';

interface UseNotificationOptions {
  userId?: string;
  pollInterval?: number;
  enabled?: boolean;
}

// ==================== Hook ====================

export function useNotification(options: UseNotificationOptions = {}) {
  const {
    userId = 'default',
    pollInterval = 5000,
    enabled = true,
  } = options;

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isPolling, setIsPolling] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const pollingRef = useRef<NodeJS.Timeout | null>(null);
  const lastFetchRef = useRef<string>(new Date().toISOString());

  // 获取通知列表
  const fetchNotifications = useCallback(async (limit = 50) => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/notifications?userId=${userId}&limit=${limit}`);
      const data = await res.json();
      
      if (data.success) {
        setNotifications(data.data.notifications);
        setUnreadCount(data.data.unreadCount);
        lastFetchRef.current = new Date().toISOString();
      }
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  // 长轮询新通知
  const pollNotifications = useCallback(async () => {
    if (isPolling) return;
    
    setIsPolling(true);
    try {
      const res = await fetch(
        `/api/notifications?userId=${userId}&poll=true&timeout=5&limit=20`,
        { signal: AbortSignal.timeout(10000) }
      );
      const data = await res.json();
      
      if (data.success && data.data.hasNew && data.data.notifications?.length > 0) {
        // 添加新通知到列表
        setNotifications(prev => {
          const newIds = new Set(data.data.notifications.map((n: Notification) => n.id));
          const existing = prev.filter(n => !newIds.has(n.id));
          return [...data.data.notifications, ...existing].slice(0, 100);
        });
        
        // 更新未读数
        const newUnread = data.data.notifications.filter((n: Notification) => !n.read).length;
        if (newUnread > 0) {
          setUnreadCount(prev => prev + newUnread);
        }
        
        lastFetchRef.current = new Date().toISOString();
      }
    } catch (error) {
      // 轮询超时或其他错误，正常情况
    } finally {
      setIsPolling(false);
    }
  }, [userId, isPolling]);

  // 标记已读
  const markAsRead = useCallback(async (notificationIds: string[]) => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          action: 'mark_read',
          notificationIds,
        }),
      });
      
      if (res.ok) {
        setNotifications(prev =>
          prev.map(n =>
            notificationIds.includes(n.id) ? { ...n, read: true } : n
          )
        );
        setUnreadCount(prev => Math.max(0, prev - notificationIds.length));
      }
    } catch (error) {
      console.error('Failed to mark as read:', error);
    }
  }, [userId]);

  // 标记全部已读
  const markAllAsRead = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          action: 'mark_all_read',
          notificationIds: notifications.map(n => n.id),
        }),
      });
      
      if (res.ok) {
        setNotifications(prev => prev.map(n => ({ ...n, read: true })));
        setUnreadCount(0);
      }
    } catch (error) {
      console.error('Failed to mark all as read:', error);
    }
  }, [userId, notifications]);

  // 删除通知
  const deleteNotification = useCallback(async (notificationIds: string[]) => {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          action: 'delete',
          notificationIds,
        }),
      });
      
      if (res.ok) {
        setNotifications(prev => prev.filter(n => !notificationIds.includes(n.id)));
        const deletedUnread = notifications.filter(
          n => notificationIds.includes(n.id) && !n.read
        ).length;
        setUnreadCount(prev => Math.max(0, prev - deletedUnread));
      }
    } catch (error) {
      console.error('Failed to delete notification:', error);
    }
  }, [userId, notifications]);

  // 清空所有通知
  const clearAll = useCallback(async () => {
    try {
      const res = await fetch(`/api/notifications?userId=${userId}`, {
        method: 'DELETE',
      });
      
      if (res.ok) {
        setNotifications([]);
        setUnreadCount(0);
      }
    } catch (error) {
      console.error('Failed to clear notifications:', error);
    }
  }, [userId]);

  // 初始加载
  useEffect(() => {
    if (enabled) {
      fetchNotifications();
    }
  }, [enabled, fetchNotifications]);

  // 轮询
  useEffect(() => {
    if (!enabled) return;

    pollingRef.current = setInterval(() => {
      pollNotifications();
    }, pollInterval);

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
      }
    };
  }, [enabled, pollInterval, pollNotifications]);

  return {
    notifications,
    unreadCount,
    isConnected,
    isLoading,
    isPolling,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearAll,
  };
}

// ==================== 导出 ====================
