export interface OpenClawTaskDeliverable {
  id: string;
  taskId: string;
  agentId: string;
  title: string;
  type: string;
  content: string;
  status: 'pending' | 'approved' | 'rejected';
  version: number;
  metadata: Record<string, any>;
  createdAt: string;
}

interface DeliverableInput {
  taskId: string;
  agentId: string;
  title: string;
  type?: string;
  content?: string;
  status?: 'pending' | 'approved' | 'rejected';
  metadata?: Record<string, any>;
}

class OpenClawTaskDeliverableManager {
  private deliverables: Map<string, OpenClawTaskDeliverable> = new Map();

  async createDeliverable(input: DeliverableInput & { id?: string }): Promise<OpenClawTaskDeliverable> {
    const id = input.id || crypto.randomUUID();
    const now = new Date().toISOString();
    
    const deliverable: OpenClawTaskDeliverable = {
      id,
      taskId: input.taskId,
      agentId: input.agentId,
      title: input.title,
      type: input.type || 'default',
      content: input.content || '',
      status: input.status || 'pending',
      version: 1,
      metadata: input.metadata || {},
      createdAt: now,
    };
    
    this.deliverables.set(id, deliverable);
    return deliverable;
  }

  async getDeliverableById(id: string): Promise<OpenClawTaskDeliverable | null> {
    return this.deliverables.get(id) || null;
  }

  async getDeliverablesByTaskId(taskId: string, limit: number = 10): Promise<OpenClawTaskDeliverable[]> {
    return Array.from(this.deliverables.values())
      .filter(d => d.taskId === taskId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit);
  }

  async getDeliverablesByAgent(agentId: string): Promise<OpenClawTaskDeliverable[]> {
    return Array.from(this.deliverables.values())
      .filter(d => d.agentId === agentId);
  }

  async updateDeliverable(id: string, updates: Partial<DeliverableInput>): Promise<OpenClawTaskDeliverable | null> {
    const deliverable = this.deliverables.get(id);
    if (!deliverable) return null;

    const updatedDeliverable: OpenClawTaskDeliverable = {
      ...deliverable,
      ...updates,
      id: deliverable.id,
      version: deliverable.version + 1,
    };

    this.deliverables.set(id, updatedDeliverable);
    return updatedDeliverable;
  }

  async deleteDeliverable(id: string): Promise<boolean> {
    return this.deliverables.delete(id);
  }

  async deleteDeliverablesByTaskId(taskId: string): Promise<number> {
    let count = 0;
    for (const [id, deliverable] of this.deliverables.entries()) {
      if (deliverable.taskId === taskId) {
        this.deliverables.delete(id);
        count++;
      }
    }
    return count;
  }
}

export const openclawTaskDeliverableManager = new OpenClawTaskDeliverableManager();
