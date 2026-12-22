export interface OpenClawTask {
  id: string;
  title: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  assignedAgentId: string | null;
  createdBy: string;
  metadata: Record<string, any>;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'failed';

interface TaskInput {
  title: string;
  description: string;
  priority?: 'high' | 'medium' | 'low';
  status?: TaskStatus;
  assignedAgentId?: string | null;
  createdBy?: string;
  metadata?: Record<string, any>;
}

class OpenClawTaskManager {
  private tasks: Map<string, OpenClawTask> = new Map();

  async createTask(input: TaskInput & { id?: string }): Promise<OpenClawTask> {
    const id = input.id || crypto.randomUUID();
    const now = new Date().toISOString();
    
    const task: OpenClawTask = {
      id,
      title: input.title,
      description: input.description,
      priority: input.priority || 'medium',
      status: input.status || 'pending',
      assignedAgentId: input.assignedAgentId || null,
      createdBy: input.createdBy || 'system',
      metadata: input.metadata || {},
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    };
    
    this.tasks.set(id, task);
    return task;
  }

  async getTaskById(id: string): Promise<OpenClawTask | null> {
    return this.tasks.get(id) || null;
  }

  async getAllTasks(): Promise<OpenClawTask[]> {
    return Array.from(this.tasks.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async updateTask(id: string, updates: Partial<TaskInput>): Promise<OpenClawTask | null> {
    const task = this.tasks.get(id);
    if (!task) return null;

    const validStatuses: TaskStatus[] = ['pending', 'in_progress', 'completed', 'failed'];
    const newStatus = updates.status && validStatuses.includes(updates.status) 
      ? updates.status 
      : task.status;

    const updatedTask: OpenClawTask = {
      ...task,
      ...updates,
      id: task.id,
      status: newStatus,
      updatedAt: new Date().toISOString(),
    };

    if (newStatus === 'completed' && !task.completedAt) {
      updatedTask.completedAt = new Date().toISOString();
    }

    this.tasks.set(id, updatedTask);
    return updatedTask;
  }

  async deleteTask(id: string): Promise<boolean> {
    return this.tasks.delete(id);
  }

  async getTasksByAgent(agentId: string): Promise<OpenClawTask[]> {
    return Array.from(this.tasks.values())
      .filter(task => task.assignedAgentId === agentId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  async getTasksByStatus(status: TaskStatus): Promise<OpenClawTask[]> {
    return Array.from(this.tasks.values())
      .filter(task => task.status === status);
  }
}

export const openclawTaskManager = new OpenClawTaskManager();
