/**
 * 子任务持久化存储模块
 *
 * 提供子任务的 CRUD、状态管理、依赖图计算、进度统计等能力
 * 当前使用内存 Map 实现，后续可无缝切换到数据库
 */

// ==================== 类型定义 ====================

export type SubTaskStatus = 'pending' | 'running' | 'review' | 'completed' | 'failed';

export type SubTaskPriority = 'high' | 'medium' | 'low';

export interface SubTask {
  id: string;
  parentTaskId: string;
  title: string;
  description: string;
  assignee: string;
  status: SubTaskStatus;
  priority: SubTaskPriority;
  progress: number;
  dependencies: string[];
  result: any;
  reviewFeedback: any;
  iterationCount: number;
  metadata: Record<string, any>;
  order: number;
  startedAt?: Date;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type CreateSubTaskInput = Partial<Omit<SubTask, 'id' | 'createdAt' | 'updatedAt'>> &
  Pick<SubTask, 'parentTaskId' | 'title'>;

export type UpdateSubTaskInput = Partial<Omit<SubTask, 'id' | 'parentTaskId' | 'createdAt' | 'updatedAt'>>;

export interface SubTaskNode extends SubTask {
  children: SubTaskNode[];
}

// ==================== 子任务存储类 ====================

export class SubTaskStore {
  private store: Map<string, SubTask> = new Map();

  constructor(initialData: SubTask[] = []) {
    for (const task of initialData) {
      this.store.set(task.id, task);
    }
  }

  private generateId(): string {
    return `subtask-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  async createSubTask(input: CreateSubTaskInput): Promise<SubTask> {
    const now = new Date();
    const subtask: SubTask = {
      id: this.generateId(),
      parentTaskId: input.parentTaskId,
      title: input.title,
      description: input.description ?? '',
      assignee: input.assignee ?? '',
      status: input.status ?? 'pending',
      priority: input.priority ?? 'medium',
      progress: input.progress ?? 0,
      dependencies: input.dependencies ?? [],
      result: input.result ?? null,
      reviewFeedback: input.reviewFeedback ?? null,
      iterationCount: input.iterationCount ?? 0,
      metadata: input.metadata ?? {},
      order: input.order ?? 0,
      startedAt: input.startedAt,
      completedAt: input.completedAt,
      createdAt: now,
      updatedAt: now,
    };
    this.store.set(subtask.id, subtask);
    return subtask;
  }

  async batchCreateSubTasks(
    parentTaskId: string,
    inputs: CreateSubTaskInput[]
  ): Promise<SubTask[]> {
    const created: SubTask[] = [];
    for (let i = 0; i < inputs.length; i++) {
      const input = { ...inputs[i], parentTaskId, order: inputs[i].order ?? i };
      const subtask = await this.createSubTask(input);
      created.push(subtask);
    }
    return created;
  }

  async getSubTask(id: string): Promise<SubTask | null> {
    return this.store.get(id) ?? null;
  }

  async getSubTasksByParent(parentTaskId: string): Promise<SubTask[]> {
    const tasks: SubTask[] = [];
    for (const task of this.store.values()) {
      if (task.parentTaskId === parentTaskId) {
        tasks.push(task);
      }
    }
    return tasks.sort((a, b) => a.order - b.order);
  }

  async updateSubTask(id: string, updates: UpdateSubTaskInput): Promise<SubTask | null> {
    const existing = this.store.get(id);
    if (!existing) return null;

    const { id: _id, parentTaskId: _parentTaskId, createdAt: _createdAt, ...safeUpdates } = updates as any;

    const updated: SubTask = {
      ...existing,
      ...safeUpdates,
      id: existing.id,
      parentTaskId: existing.parentTaskId,
      createdAt: existing.createdAt,
      updatedAt: new Date(),
    };
    this.store.set(id, updated);
    return updated;
  }

  async updateSubTaskStatus(id: string, status: SubTaskStatus): Promise<SubTask | null> {
    const existing = this.store.get(id);
    if (!existing) return null;

    const now = new Date();
    const updated: SubTask = {
      ...existing,
      status,
      updatedAt: now,
    };

    if (status === 'running' && !existing.startedAt) {
      updated.startedAt = now;
    }
    if (status === 'completed' || status === 'failed') {
      updated.completedAt = now;
      updated.progress = status === 'completed' ? 100 : existing.progress;
    }

    this.store.set(id, updated);
    return updated;
  }

  async updateSubTaskProgress(id: string, progress: number): Promise<SubTask | null> {
    const clamped = Math.max(0, Math.min(100, progress));
    return this.updateSubTask(id, { progress: clamped });
  }

  async deleteSubTask(id: string): Promise<boolean> {
    return this.store.delete(id);
  }

  async hasPendingDependencies(subtaskId: string): Promise<boolean> {
    const subtask = this.store.get(subtaskId);
    if (!subtask || subtask.dependencies.length === 0) return false;

    for (const depId of subtask.dependencies) {
      const dep = this.store.get(depId);
      if (!dep || dep.status !== 'completed') {
        return true;
      }
    }
    return false;
  }

  async getDependencyReadySubTasks(parentTaskId: string): Promise<SubTask[]> {
    const allTasks = await this.getSubTasksByParent(parentTaskId);
    const ready: SubTask[] = [];

    for (const task of allTasks) {
      if (task.status !== 'pending') continue;
      const hasPending = await this.hasPendingDependencies(task.id);
      if (!hasPending) {
        ready.push(task);
      }
    }

    return ready.sort((a, b) => {
      const priorityOrder = { high: 0, medium: 1, low: 2 };
      if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
        return priorityOrder[a.priority] - priorityOrder[b.priority];
      }
      return a.order - b.order;
    });
  }

  async getSubTaskTree(parentTaskId: string): Promise<SubTaskNode[]> {
    const allTasks = await this.getSubTasksByParent(parentTaskId);
    const taskMap = new Map<string, SubTaskNode>();

    for (const task of allTasks) {
      taskMap.set(task.id, { ...task, children: [] });
    }

    const roots: SubTaskNode[] = [];
    for (const node of taskMap.values()) {
      if (node.dependencies.length === 0) {
        roots.push(node);
      } else {
        for (const depId of node.dependencies) {
          const depNode = taskMap.get(depId);
          if (depNode) {
            depNode.children.push(node);
          }
        }
      }
    }

    return roots;
  }

  async getCompletedSubTasks(parentTaskId: string): Promise<SubTask[]> {
    const tasks = await this.getSubTasksByParent(parentTaskId);
    return tasks.filter(t => t.status === 'completed');
  }

  async getInProgressSubTasks(parentTaskId: string): Promise<SubTask[]> {
    const tasks = await this.getSubTasksByParent(parentTaskId);
    return tasks.filter(t => t.status === 'running' || t.status === 'review');
  }

  async calculateParentProgress(parentTaskId: string): Promise<number> {
    const tasks = await this.getSubTasksByParent(parentTaskId);
    if (tasks.length === 0) return 0;

    const totalProgress = tasks.reduce((sum, t) => sum + t.progress, 0);
    return Math.round(totalProgress / tasks.length);
  }

  get size(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }
}

export default SubTaskStore;
