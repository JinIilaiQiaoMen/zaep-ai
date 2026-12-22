export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import { NotificationSystem } from '@/lib/websocket/notification-server';
import { createCorsHeaders } from '@/lib/api-security-enhanced';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const userId = searchParams.get('userId') || 'default';

  // CORS 显式来源（不再使用通配符 *），仅回显被允许的来源
  const corsHeaders = createCorsHeaders(request.headers.get('origin') || undefined);

  const encoder = new TextEncoder();
  let closed = false;

  const stream = new ReadableStream({
    async start(controller) {
      const interval = setInterval(async () => {
        if (closed) return;

        try {
          const unreadCount = await NotificationSystem.getUnreadCount(userId);
          controller.enqueue(encoder.encode(`event: heartbeat\ndata: ${JSON.stringify({ unreadCount })}\n\n`));
        } catch (error) {
          console.error('[SSE] Heartbeat error:', error);
        }
      }, 30000);

      const closeHandler = () => {
        closed = true;
        clearInterval(interval);
        controller.close();
      };

      request.signal.addEventListener('abort', closeHandler);

      const sendHistory = async () => {
        try {
          const history = await NotificationSystem.getNotificationHistoryFromDb(userId, { limit: 20 });
          if (history.length > 0 && !closed) {
            controller.enqueue(encoder.encode(`event: history\ndata: ${JSON.stringify(history)}\n\n`));
          }
        } catch (error) {
          console.error('[SSE] Failed to send history:', error);
        }
      };

      sendHistory();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      ...corsHeaders,
    },
  });
}
