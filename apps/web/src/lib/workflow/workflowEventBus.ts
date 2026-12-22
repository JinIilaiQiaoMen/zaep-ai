/**
 * 工作流事件总线
 * 
 * 事件类型：
 * - workflow:started      工作流开始执行
 * - workflow:paused       工作流暂停
 * - workflow:resumed      工作流恢复
 * - workflow:cancelled    工作流取消
 * - workflow:failed       工作流失败
 * - workflow:completed    工作流完成
 * - workflow:retried      工作流重试
 * - workflow:step_completed 步骤完成
 */

type EventHandler = (data: any) => void;

class WorkflowEngineEventBusClass {
  private handlers: Map<string, Set<EventHandler>> = new Map();

  on(event: string, handler: EventHandler): () => void {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set());
    }
    this.handlers.get(event)!.add(handler);

    return () => {
      this.handlers.get(event)?.delete(handler);
    };
  }

  emit(event: string, data: any): void {
    const handlers = this.handlers.get(event);
    if (handlers) {
      for (const handler of handlers) {
        try {
          handler(data);
        } catch (err) {
          console.error(`[EventBus] Handler error for event ${event}:`, err);
        }
      }
    }

    const wildcardHandlers = this.handlers.get("*");
    if (wildcardHandlers) {
      for (const handler of wildcardHandlers) {
        try {
          handler({ event, data });
        } catch (err) {
          console.error(`[EventBus] Wildcard handler error:`, err);
        }
      }
    }
  }

  off(event: string, handler: EventHandler): void {
    this.handlers.get(event)?.delete(handler);
  }

  clear(): void {
    this.handlers.clear();
  }
}

export const WorkflowEngineEventBus = new WorkflowEngineEventBusClass();
