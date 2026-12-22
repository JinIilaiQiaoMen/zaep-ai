/**
 * WebSocket 通知系统后端
 * 
 * 功能：
 * - 实时推送通知到客户端
 * - 支持多种通知类型
 * - 消息持久化存储
 * - 连接状态管理
 */

import { WebSocketServer, WebSocket } from 'ws';
import { randomUUID } from 'crypto';
import { createLogger } from '@/lib/logger';

const logger = createLogger('notification-server');

// ==================== 类型定义 ====================

/** 通知类型枚举 */
export type NotificationType = 
  | 'task_assigned'    // 任务分配
  | 'workflow_completed' // 工作流完成
  | 'workflow_failed'   // 工作流失败
  | 'agent_response'    // Agent回复
  | 'system_alert'     // 系统告警
  | 'cost_warning'     // 成本预警
  | 'knowledge_updated' // 知识库更新
  | 'message_received'; // 新消息

/** 通知优先级 */
export type NotificationPriority = 'low' | 'medium' | 'high' | 'urgent';

/** 通知消息结构 */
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

/** 客户端连接信息 */
interface ClientInfo {
  id: string;
  ws: WebSocket;
  userId?: string;
  rooms: Set<string>;
  connectedAt: Date;
}

/** WebSocket 消息结构 */
interface WSMessage {
  type: 'subscribe' | 'unsubscribe' | 'send' | 'ack' | 'ping' | 'pong';
  payload?: any;
  id?: string;
  timestamp?: string;
}

// ==================== 全局状态 ====================

// 存储所有连接的客户端
const clients = new Map<string, ClientInfo>();

// 存储通知历史（内存中，生产环境应使用Redis）
const notificationHistory = new Map<string, Notification[]>();

// 存储房间订阅者
const rooms = new Map<string, Set<string>>();

// ==================== 工具函数 ====================

/**
 * 生成唯一ID
 */
function generateId(): string {
  return randomUUID();
}

/**
 * 获取当前时间戳
 */
function getTimestamp(): string {
  return new Date().toISOString();
}

/**
 * 创建通知响应
 */
function createNotification(
  type: NotificationType,
  title: string,
  message: string,
  priority: NotificationPriority = 'medium',
  data?: Record<string, any>,
  expiresInMinutes?: number
): Notification {
  const now = new Date();
  const expiresAt = expiresInMinutes 
    ? new Date(now.getTime() + expiresInMinutes * 60 * 1000).toISOString()
    : undefined;

  return {
    id: generateId(),
    type,
    title,
    message,
    priority,
    data,
    read: false,
    createdAt: now.toISOString(),
    expiresAt,
  };
}

/**
 * 广播消息到指定房间
 */
function broadcastToRoom(room: string, message: WSMessage, excludeClientId?: string): void {
  const roomClients = rooms.get(room);
  if (!roomClients) return;

  const messageStr = JSON.stringify(message);
  
  for (const clientId of roomClients) {
    if (clientId === excludeClientId) continue;
    
    const client = clients.get(clientId);
    if (client && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(messageStr);
    }
  }
}

/**
 * 发送消息给指定客户端
 */
function sendToClient(clientId: string, message: WSMessage): boolean {
  const client = clients.get(clientId);
  if (!client || client.ws.readyState !== WebSocket.OPEN) {
    return false;
  }

  client.ws.send(JSON.stringify(message));
  return true;
}

/**
 * 添加客户端到房间
 */
function joinRoom(clientId: string, room: string): void {
  // 添加到房间
  if (!rooms.has(room)) {
    rooms.set(room, new Set());
  }
  rooms.get(room)!.add(clientId);

  // 更新客户端信息
  const client = clients.get(clientId);
  if (client) {
    client.rooms.add(room);
  }
}

/**
 * 从房间移除客户端
 */
function leaveRoom(clientId: string, room: string): void {
  const roomClients = rooms.get(room);
  if (roomClients) {
    roomClients.delete(clientId);
    if (roomClients.size === 0) {
      rooms.delete(room);
    }
  }

  const client = clients.get(clientId);
  if (client) {
    client.rooms.delete(room);
  }
}

/**
 * 存储通知到历史
 */
function storeNotification(userId: string, notification: Notification): void {
  if (!notificationHistory.has(userId)) {
    notificationHistory.set(userId, []);
  }
  
  const history = notificationHistory.get(userId)!;
  history.unshift(notification);
  
  // 保留最近100条通知
  if (history.length > 100) {
    history.pop();
  }
}

/**
 * 获取用户通知历史
 */
function getNotificationHistory(userId: string, limit = 50): Notification[] {
  return notificationHistory.get(userId)?.slice(0, limit) || [];
}

// ==================== WebSocket 处理 ====================

/**
 * 处理新的 WebSocket 连接
 */
export function handleWebSocket(ws: WebSocket, request: Request): { clientId: string } {
  const clientId = generateId();
  const clientInfo: ClientInfo = {
    id: clientId,
    ws,
    rooms: new Set(),
    connectedAt: new Date(),
  };

  clients.set(clientId, clientInfo);

  // 心跳保活
  const pingInterval = setInterval(() => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'ping', timestamp: getTimestamp() }));
    }
  }, 30000);

  // 处理消息
  ws.on('message', (data) => {
    try {
      const message: WSMessage = JSON.parse(data.toString());
      handleMessage(clientId, message);
    } catch (error) {
      console.error('[WS] Failed to parse message:', error);
      ws.send(JSON.stringify({
        type: 'error',
        payload: { message: 'Invalid message format' },
        timestamp: getTimestamp(),
      }));
    }
  });

  // 处理断开
  ws.on('close', () => {
    clearInterval(pingInterval);
    handleDisconnect(clientId);
  });

  // 处理错误
  ws.on('error', (error) => {
    console.error('[WS] Client error:', error);
    handleDisconnect(clientId);
  });

  return { clientId };
}

/**
 * 处理 WebSocket 消息
 */
function handleMessage(clientId: string, message: WSMessage): void {
  const client = clients.get(clientId);
  if (!client) return;

  switch (message.type) {
    case 'subscribe':
      // 订阅房间
      const room = message.payload?.room;
      if (room) {
        joinRoom(clientId, room);
        client.ws.send(JSON.stringify({
          type: 'subscribed',
          payload: { room },
          timestamp: getTimestamp(),
        }));
      }
      break;

    case 'unsubscribe':
      // 取消订阅
      const targetRoom = message.payload?.room;
      if (targetRoom) {
        leaveRoom(clientId, targetRoom);
        client.ws.send(JSON.stringify({
          type: 'unsubscribed',
          payload: { room: targetRoom },
          timestamp: getTimestamp(),
        }));
      }
      break;

    case 'send':
      // 发送通知
      const { type, title, message: msg, priority, data, userId } = message.payload || {};
      if (userId) {
        const notification = createNotification(
          type as NotificationType,
          title,
          msg,
          priority as NotificationPriority,
          data
        );
        
        // 存储历史
        storeNotification(userId, notification);
        
        // 发送到用户
        sendToClient(userId, {
          type: 'send',
          payload: notification,
          timestamp: getTimestamp(),
        });
        
        // 确认发送
        client.ws.send(JSON.stringify({
          type: 'ack',
          payload: { id: notification.id },
          timestamp: getTimestamp(),
        }));
      }
      break;

    case 'ping':
      // 心跳响应
      client.ws.send(JSON.stringify({
        type: 'pong',
        timestamp: getTimestamp(),
      }));
      break;
  }
}

/**
 * 处理客户端断开
 */
function handleDisconnect(clientId: string): void {
  const client = clients.get(clientId);
  if (!client) return;

  // 从所有房间移除
  for (const room of client.rooms) {
    leaveRoom(clientId, room);
  }

  // 移除客户端
  clients.delete(clientId);
// console.log(`[WS] Client disconnected: ${clientId}`);
}

// ==================== 通知推送 API ====================

/**
 * 推送通知到指定用户
 */
export async function pushNotification(
  userId: string,
  type: NotificationType,
  title: string,
  message: string,
  priority: NotificationPriority = 'medium',
  data?: Record<string, any>
): Promise<Notification> {
  const notification = createNotification(type, title, message, priority, data);
  storeNotification(userId, notification);

  persistNotification(userId, notification).catch(err => {
    logger.error('通知持久化失败', { userId, notificationId: notification.id, error: String(err) });
  });

  const sent = sendToClient(userId, {
    type: 'send',
    payload: notification,
    timestamp: getTimestamp(),
  });

  if (!sent) {
    logger.info('用户未连接，通知已入队', { userId, notificationId: notification.id });
  }

  return notification;
}

/**
 * 推送通知到指定房间
 */
export async function pushNotificationToRoom(
  room: string,
  type: NotificationType,
  title: string,
  message: string,
  priority: NotificationPriority = 'medium',
  data?: Record<string, any>
): Promise<Notification> {
  const notification = createNotification(type, title, message, priority, data);

  broadcastToRoom(room, {
    type: 'send',
    payload: notification,
    timestamp: getTimestamp(),
  });

  return notification;
}

/**
 * 广播通知到所有连接
 */
export async function broadcastNotification(
  type: NotificationType,
  title: string,
  message: string,
  priority: NotificationPriority = 'medium',
  data?: Record<string, any>
): Promise<Notification> {
  const notification = createNotification(type, title, message, priority, data);

  const messageStr = JSON.stringify({
    type: 'send',
    payload: notification,
    timestamp: getTimestamp(),
  });

  for (const [clientId, client] of clients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(messageStr);
    }
  }

  return notification;
}

// ==================== 统计信息 ====================

/**
 * 获取 WebSocket 连接统计
 */
export function getConnectionStats(): {
  totalConnections: number;
  rooms: number;
  clientsByRoom: Record<string, number>;
} {
  const clientsByRoom: Record<string, number> = {};
  
  for (const [room, roomClients] of rooms) {
    clientsByRoom[room] = roomClients.size;
  }

  return {
    totalConnections: clients.size,
    rooms: rooms.size,
    clientsByRoom,
  };
}

/**
 * 导出工具函数供外部使用
 */
export const NotificationSystem = {
  pushNotification,
  pushNotificationToRoom,
  broadcastNotification,
  getConnectionStats,
  createNotification,
  getNotificationHistoryFromDb,
  markNotificationRead,
  getUnreadCount,
};

async function persistNotification(userId: string, notification: Notification): Promise<void> {
  try {
    const { getDbInstance } = await import('@/storage/database');
    const { notifications } = await import('@/storage/database/shared/schema');
    const db = await getDbInstance();
    await db.insert(notifications).values({
      id: notification.id,
      userId,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      priority: notification.priority,
      data: notification.data || null,
      read: notification.read,
      expiresAt: notification.expiresAt ? new Date(notification.expiresAt) : null,
    });
    logger.info('通知已持久化', { userId, notificationId: notification.id });
  } catch (error) {
    logger.error('通知持久化失败', { userId, error: String(error) });
  }
}

async function getNotificationHistoryFromDb(
  userId: string,
  options: { limit?: number; offset?: number; unreadOnly?: boolean } = {}
): Promise<any[]> {
  try {
    const { getDbInstance } = await import('@/storage/database');
    const { notifications } = await import('@/storage/database/shared/schema');
    const { eq, desc, and } = await import('drizzle-orm');
    const db = await getDbInstance();

    const { limit = 50, offset = 0, unreadOnly = false } = options;

    const conditions = [eq(notifications.userId, userId)];
    if (unreadOnly) {
      conditions.push(eq(notifications.read, false));
    }

    const results = await db
      .select()
      .from(notifications)
      .where(and(...conditions))
      .orderBy(desc(notifications.createdAt))
      .limit(limit)
      .offset(offset);

    return results;
  } catch (error) {
    logger.error('获取通知历史失败', { userId, error: String(error) });
    return [];
  }
}

async function markNotificationRead(notificationId: string, userId: string): Promise<boolean> {
  try {
    const { getDbInstance } = await import('@/storage/database');
    const { notifications } = await import('@/storage/database/shared/schema');
    const { eq, and } = await import('drizzle-orm');
    const db = await getDbInstance();

    const result = await db
      .update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)));

    return true;
  } catch (error) {
    logger.error('标记通知已读失败', { notificationId, userId, error: String(error) });
    return false;
  }
}

async function getUnreadCount(userId: string): Promise<number> {
  try {
    const { getDbInstance } = await import('@/storage/database');
    const { notifications } = await import('@/storage/database/shared/schema');
    const { eq, and } = await import('drizzle-orm');
    const db = await getDbInstance();

    const results = await db
      .select()
      .from(notifications)
      .where(and(eq(notifications.userId, userId), eq(notifications.read, false)));

    return results.length;
  } catch (error) {
    logger.error('获取未读通知数量失败', { userId, error: String(error) });
    return 0;
  }
}
