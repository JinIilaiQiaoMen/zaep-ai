/**
 * 通知系统 API 路由
 * 
 * 功能：
 * - 获取通知列表
 * - 标记通知已读
 * - 删除通知
 * - 发送通知（管理员）
 * - 长轮询获取新通知
 */

import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from 'next/server';
import { NotificationSystem } from '@/lib/websocket/notification-server';
import type { NotificationType, NotificationPriority } from '@/lib/websocket/notification-server';

// ==================== 内存存储（生产环境用Redis） ====================

// 用户通知存储
const userNotifications = new Map<string, Map<string, any>>();

// 最后检查时间（用于长轮询）
const lastCheckTime = new Map<string, string>();

// ==================== 工具函数 ====================

/**
 * 获取用户通知列表
 */
function getUserNotifications(userId: string, limit = 50, since?: string): any[] {
  const notifications = userNotifications.get(userId);
  if (!notifications) return [];
  
  let list = Array.from(notifications.values())
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  
  // 如果指定了时间，只返回之后的通知
  if (since) {
    const sinceTime = new Date(since).getTime();
    list = list.filter(n => new Date(n.createdAt).getTime() > sinceTime);
  }
  
  return list.slice(0, limit);
}

/**
 * 添加通知
 */
function addNotification(userId: string, notification: any): void {
  if (!userNotifications.has(userId)) {
    userNotifications.set(userId, new Map());
  }
  userNotifications.get(userId)!.set(notification.id, notification);
  
  // 限制每个用户最多100条
  const notifications = userNotifications.get(userId)!;
  if (notifications.size > 100) {
    const oldest = Array.from(notifications.entries())
      .sort((a, b) => new Date(a[1].createdAt).getTime() - new Date(b[1].createdAt).getTime())[0];
    notifications.delete(oldest[0]);
  }
}

// ==================== API 路由 ====================

/**
 * GET /api/notifications
 * 获取用户通知列表或长轮询
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const userId = searchParams.get('userId') || 'default';
    const limit = parseInt(searchParams.get('limit') || '50');
    const unreadOnly = searchParams.get('unreadOnly') === 'true';
    const poll = searchParams.get('poll') === 'true';
    const timeout = parseInt(searchParams.get('timeout') || '30');

    // 长轮询模式
    if (poll) {
      const lastTime = lastCheckTime.get(userId) || new Date(0).toISOString();
      const startTime = Date.now();
      
      // 最多等待指定秒数
      while (Date.now() - startTime < timeout * 1000) {
        // 等待1秒后检查
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        const newNotifications = getUserNotifications(userId, 20, lastTime);
        if (newNotifications.length > 0) {
          lastCheckTime.set(userId, new Date().toISOString());
          
          return NextResponse.json({
            success: true,
            data: {
              notifications: newNotifications,
              hasNew: true,
            },
          });
        }
      }
      
      // 超时返回
      return NextResponse.json({
        success: true,
        data: {
          notifications: [],
          hasNew: false,
          timeout: true,
        },
      });
    }

    let notifications = getUserNotifications(userId, limit);
    
    if (unreadOnly) {
      notifications = notifications.filter(n => !n.read);
    }

    const unreadCount = getUserNotifications(userId, 100).filter(n => !n.read).length;

    return NextResponse.json({
      success: true,
      data: {
        notifications,
        unreadCount,
        total: notifications.length,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to fetch notifications' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/notifications
 * 发送通知
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const {
      userId,
      type,
      title,
      message,
      priority = 'medium',
      data,
    } = body;

    if (!userId || !type || !title || !message) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // 创建通知
    const notification = NotificationSystem.createNotification(
      type as NotificationType,
      title,
      message,
      priority as NotificationPriority,
      data
    );

    // 存储
    addNotification(userId, notification);

    return NextResponse.json({
      success: true,
      data: notification,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to send notification' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/notifications
 * 批量操作通知（标记已读、删除等）
 */
export async function PATCH(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { userId = 'default', action, notificationIds } = body;

    if (!action || !notificationIds?.length) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields' },
        { status: 400 }
      );
    }

    const notifications = userNotifications.get(userId);
    if (!notifications) {
      return NextResponse.json({ success: true, data: { updated: 0 } });
    }

    let updated = 0;

    switch (action) {
      case 'mark_read':
        for (const id of notificationIds) {
          const notification = notifications.get(id);
          if (notification) {
            notification.read = true;
            notification.readAt = new Date().toISOString();
            updated++;
          }
        }
        break;

      case 'mark_unread':
        for (const id of notificationIds) {
          const notification = notifications.get(id);
          if (notification) {
            notification.read = false;
            delete notification.readAt;
            updated++;
          }
        }
        break;

      case 'delete':
        for (const id of notificationIds) {
          if (notifications.delete(id)) {
            updated++;
          }
        }
        break;

      case 'mark_all_read':
        for (const [id, notification] of notifications) {
          if (!notification.read) {
            notification.read = true;
            notification.readAt = new Date().toISOString();
            updated++;
          }
        }
        break;

      default:
        return NextResponse.json(
          { success: false, error: 'Invalid action' },
          { status: 400 }
        );
    }

    return NextResponse.json({
      success: true,
      data: { updated },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to update notifications' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/notifications
 * 清空所有通知
 */
export async function DELETE(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const userId = searchParams.get('userId') || 'default';

    userNotifications.delete(userId);

    return NextResponse.json({
      success: true,
      message: 'All notifications cleared',
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Failed to clear notifications' },
      { status: 500 }
    );
  }
}
