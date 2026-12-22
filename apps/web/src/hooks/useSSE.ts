import { useState, useEffect, useCallback, useRef } from 'react';
import { getAppBaseUrl } from '@/lib/app-url';

export interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  data?: Record<string, any>;
  read: boolean;
  createdAt: string;
  expiresAt?: string;
}

interface UseSSEOptions {
  userId?: string;
  room?: string;
  onNotification?: (notification: Notification) => void;
  onHeartbeat?: (data: { unreadCount: number }) => void;
  onHistory?: (notifications: Notification[]) => void;
  enabled?: boolean;
  reconnectInterval?: number;
}

export function useSSE({
  userId = 'default',
  room,
  onNotification,
  onHeartbeat,
  onHistory,
  enabled = true,
  reconnectInterval = 5000,
}: UseSSEOptions) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);

  const connect = useCallback(() => {
    if (!enabled) return;

    const params = new URLSearchParams();
    params.set('userId', userId);
    if (room) {
      params.set('room', room);
    }

    const baseUrl = getAppBaseUrl();
    const url = `${baseUrl}/api/ws?${params.toString()}`;

    const eventSource = new EventSource(url);

    eventSource.onopen = () => {
      setIsConnected(true);
      setError(null);
    };

    eventSource.onerror = (e) => {
      console.error('[SSE] Connection error:', e);
      setIsConnected(false);
      setError('连接中断，正在重连...');

      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }

      reconnectTimerRef.current = window.setTimeout(() => {
        eventSource.close();
        connect();
      }, reconnectInterval);
    };

    eventSource.addEventListener('notification', (event) => {
      try {
        const notification: Notification = JSON.parse(event.data);
        setNotifications((prev) => [notification, ...prev]);
        setUnreadCount((prev) => prev + 1);
        onNotification?.(notification);
      } catch (parseError) {
        console.error('[SSE] Failed to parse notification:', parseError);
      }
    });

    eventSource.addEventListener('heartbeat', (event) => {
      try {
        const data = JSON.parse(event.data);
        setUnreadCount(data.unreadCount);
        onHeartbeat?.(data);
      } catch (parseError) {
        console.error('[SSE] Failed to parse heartbeat:', parseError);
      }
    });

    eventSource.addEventListener('history', (event) => {
      try {
        const history: Notification[] = JSON.parse(event.data);
        setNotifications((prev) => {
          const existingIds = new Set(prev.map((n) => n.id));
          const newNotifications = history.filter((n) => !existingIds.has(n.id));
          return [...newNotifications, ...prev];
        });

        const unread = history.filter((n) => !n.read).length;
        setUnreadCount(unread);
        onHistory?.(history);
      } catch (parseError) {
        console.error('[SSE] Failed to parse history:', parseError);
      }
    });

    eventSourceRef.current = eventSource;
  }, [enabled, userId, room, reconnectInterval, onNotification, onHeartbeat, onHistory]);

  const disconnect = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    setIsConnected(false);
  }, []);

  const markAsRead = useCallback((notificationId: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
  }, []);

  const markAllAsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
  }, []);

  const removeNotification = useCallback((notificationId: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== notificationId));
  }, []);

  useEffect(() => {
    connect();

    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  useEffect(() => {
    if (userId !== 'default') {
      disconnect();
      connect();
    }
  }, [userId, disconnect, connect]);

  return {
    notifications,
    unreadCount,
    isConnected,
    error,
    markAsRead,
    markAllAsRead,
    removeNotification,
    disconnect,
    connect,
  };
}
