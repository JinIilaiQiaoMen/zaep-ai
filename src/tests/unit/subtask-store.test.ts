/**
 * SubTaskStore 单元测试
 */

import { describe, it, expect, beforeEach } from "vitest";
import { SubTaskStore, SubTaskStatus } from "../../lib/agent/subtask-store";

describe("SubTaskStore", () => {
  let store: SubTaskStore;

  beforeEach(() => {
    store = new SubTaskStore();
  });

  describe("createSubTask", () => {
    it("应该能创建子任务并生成ID", async () => {
      const result = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Test Task",
      });

      expect(result.id).toBeDefined();
      expect(result.id).toContain("subtask-");
      expect(result.title).toBe("Test Task");
      expect(result.parentTaskId).toBe("parent-1");
    });

    it("应该设置默认值（status=pending, priority=medium, progress=0）", async () => {
      const result = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Test Task",
      });

      expect(result.status).toBe("pending");
      expect(result.priority).toBe("medium");
      expect(result.progress).toBe(0);
      expect(result.description).toBe("");
      expect(result.assignee).toBe("");
      expect(result.dependencies).toEqual([]);
      expect(result.result).toBeNull();
      expect(result.reviewFeedback).toBeNull();
      expect(result.iterationCount).toBe(0);
      expect(result.metadata).toEqual({});
      expect(result.order).toBe(0);
    });

    it("应该记录 createdAt 和 updatedAt", async () => {
      const before = new Date();
      const result = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Test Task",
      });
      const after = new Date();

      expect(result.createdAt).toBeInstanceOf(Date);
      expect(result.updatedAt).toBeInstanceOf(Date);
      expect(result.createdAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(result.createdAt.getTime()).toBeLessThanOrEqual(after.getTime());
      expect(result.updatedAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(result.updatedAt.getTime()).toBeLessThanOrEqual(after.getTime());
    });
  });

  describe("batchCreateSubTasks", () => {
    it("应该批量创建多个子任务", async () => {
      const tasks = await store.batchCreateSubTasks("parent-1", [
        { parentTaskId: "parent-1", title: "Task 1" },
        { parentTaskId: "parent-1", title: "Task 2" },
        { parentTaskId: "parent-1", title: "Task 3" },
      ]);

      expect(tasks).toHaveLength(3);
      expect(tasks[0].title).toBe("Task 1");
      expect(tasks[1].title).toBe("Task 2");
      expect(tasks[2].title).toBe("Task 3");
      expect(store.size).toBe(3);
    });

    it("应该按顺序分配 order", async () => {
      const tasks = await store.batchCreateSubTasks("parent-1", [
        { parentTaskId: "parent-1", title: "Task 1" },
        { parentTaskId: "parent-1", title: "Task 2" },
        { parentTaskId: "parent-1", title: "Task 3" },
      ]);

      expect(tasks[0].order).toBe(0);
      expect(tasks[1].order).toBe(1);
      expect(tasks[2].order).toBe(2);
    });

    it("应该都属于同一个 parentTaskId", async () => {
      const tasks = await store.batchCreateSubTasks("parent-1", [
        { parentTaskId: "parent-1", title: "Task 1" },
        { parentTaskId: "parent-1", title: "Task 2" },
      ]);

      expect(tasks[0].parentTaskId).toBe("parent-1");
      expect(tasks[1].parentTaskId).toBe("parent-1");
    });
  });

  describe("getSubTask / getSubTasksByParent", () => {
    it("应该能通过ID获取子任务", async () => {
      const created = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Test Task",
      });

      const found = await store.getSubTask(created.id);
      expect(found).not.toBeNull();
      expect(found!.id).toBe(created.id);
      expect(found!.title).toBe("Test Task");
    });

    it("获取不存在的ID返回null", async () => {
      const result = await store.getSubTask("nonexistent-id");
      expect(result).toBeNull();
    });

    it("应该能按父任务获取所有子任务", async () => {
      await store.batchCreateSubTasks("parent-1", [
        { parentTaskId: "parent-1", title: "Task 1" },
        { parentTaskId: "parent-1", title: "Task 2" },
      ]);
      await store.createSubTask({ parentTaskId: "parent-2", title: "Task 3" });

      const tasks = await store.getSubTasksByParent("parent-1");
      expect(tasks).toHaveLength(2);
    });

    it("应该按 order 排序", async () => {
      await store.batchCreateSubTasks("parent-1", [
        { parentTaskId: "parent-1", title: "Task A", order: 2 },
        { parentTaskId: "parent-1", title: "Task B", order: 0 },
        { parentTaskId: "parent-1", title: "Task C", order: 1 },
      ]);

      const tasks = await store.getSubTasksByParent("parent-1");
      expect(tasks[0].title).toBe("Task B");
      expect(tasks[1].title).toBe("Task C");
      expect(tasks[2].title).toBe("Task A");
    });
  });

  describe("updateSubTask", () => {
    it("应该能更新子任务字段", async () => {
      const created = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Original",
      });

      const updated = await store.updateSubTask(created.id, {
        title: "Updated",
        description: "New desc",
        priority: "high",
      });

      expect(updated).not.toBeNull();
      expect(updated!.title).toBe("Updated");
      expect(updated!.description).toBe("New desc");
      expect(updated!.priority).toBe("high");
    });

    it("应该更新 updatedAt 时间戳", async () => {
      const created = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Test",
      });
      const originalUpdatedAt = created.updatedAt.getTime();

      await new Promise(resolve => setTimeout(resolve, 10));

      const updated = await store.updateSubTask(created.id, { title: "Updated" });

      expect(updated!.updatedAt.getTime()).toBeGreaterThan(originalUpdatedAt);
    });

    it("不应该能修改 id 和 parentTaskId", async () => {
      const created = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Test",
      });

      const updated = await store.updateSubTask(created.id, {
        title: "Updated",
        // @ts-expect-error 故意测试非法字段
        id: "fake-id",
        parentTaskId: "fake-parent",
      });

      expect(updated!.id).toBe(created.id);
      expect(updated!.parentTaskId).toBe("parent-1");
    });
  });

  describe("updateSubTaskStatus", () => {
    it("pending -> running 应该设置 startedAt", async () => {
      const created = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Test",
      });
      expect(created.startedAt).toBeUndefined();

      const updated = await store.updateSubTaskStatus(created.id, "running");

      expect(updated).not.toBeNull();
      expect(updated!.status).toBe("running");
      expect(updated!.startedAt).toBeInstanceOf(Date);
    });

    it("running -> completed 应该设置 completedAt 和 progress=100", async () => {
      const created = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Test",
        status: "running",
        startedAt: new Date(),
      });
      expect(created.completedAt).toBeUndefined();
      expect(created.progress).toBe(0);

      const updated = await store.updateSubTaskStatus(created.id, "completed");

      expect(updated!.status).toBe("completed");
      expect(updated!.completedAt).toBeInstanceOf(Date);
      expect(updated!.progress).toBe(100);
    });

    it("completed -> pending 不应清除 completedAt", async () => {
      const created = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Test",
        status: "completed",
        startedAt: new Date(),
        completedAt: new Date(),
        progress: 100,
      });
      const originalCompletedAt = created.completedAt;

      const updated = await store.updateSubTaskStatus(created.id, "pending");

      expect(updated!.status).toBe("pending");
      expect(updated!.completedAt).toEqual(originalCompletedAt);
    });
  });

  describe("updateSubTaskProgress", () => {
    it("应该能更新进度", async () => {
      const created = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Test",
      });

      const updated = await store.updateSubTaskProgress(created.id, 50);

      expect(updated).not.toBeNull();
      expect(updated!.progress).toBe(50);
    });

    it("应该 clamp 到 0-100", async () => {
      const task1 = await store.createSubTask({ parentTaskId: "p1", title: "T1" });
      const task2 = await store.createSubTask({ parentTaskId: "p1", title: "T2" });

      const under = await store.updateSubTaskProgress(task1.id, -10);
      const over = await store.updateSubTaskProgress(task2.id, 150);

      expect(under!.progress).toBe(0);
      expect(over!.progress).toBe(100);
    });
  });

  describe("dependencies", () => {
    it("hasPendingDependencies 应该正确检测未完成的依赖", async () => {
      const depTask = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Dep Task",
      });
      const mainTask = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Main Task",
        dependencies: [depTask.id],
      });

      expect(await store.hasPendingDependencies(mainTask.id)).toBe(true);

      await store.updateSubTaskStatus(depTask.id, "completed");

      expect(await store.hasPendingDependencies(mainTask.id)).toBe(false);
    });

    it("getDependencyReadySubTasks 应该返回依赖满足的任务", async () => {
      const task1 = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Task 1",
        order: 0,
      });
      const task2 = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Task 2",
        dependencies: [task1.id],
        order: 1,
      });

      const ready1 = await store.getDependencyReadySubTasks("parent-1");
      expect(ready1).toHaveLength(1);
      expect(ready1[0].id).toBe(task1.id);

      await store.updateSubTaskStatus(task1.id, "completed");

      const ready2 = await store.getDependencyReadySubTasks("parent-1");
      expect(ready2).toHaveLength(1);
      expect(ready2[0].id).toBe(task2.id);
    });

    it("应该按优先级和order排序", async () => {
      const taskA = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Low Priority",
        priority: "low",
        order: 0,
      });
      const taskB = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "High Priority",
        priority: "high",
        order: 1,
      });
      const taskC = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Medium Priority",
        priority: "medium",
        order: 2,
      });

      const ready = await store.getDependencyReadySubTasks("parent-1");

      expect(ready).toHaveLength(3);
      expect(ready[0].priority).toBe("high");
      expect(ready[1].priority).toBe("medium");
      expect(ready[2].priority).toBe("low");
    });
  });

  describe("calculateParentProgress", () => {
    it("所有pending时进度为0", async () => {
      await store.batchCreateSubTasks("parent-1", [
        { parentTaskId: "parent-1", title: "Task 1" },
        { parentTaskId: "parent-1", title: "Task 2" },
        { parentTaskId: "parent-1", title: "Task 3" },
      ]);

      const progress = await store.calculateParentProgress("parent-1");
      expect(progress).toBe(0);
    });

    it("全部completed时进度为100", async () => {
      const tasks = await store.batchCreateSubTasks("parent-1", [
        { parentTaskId: "parent-1", title: "Task 1" },
        { parentTaskId: "parent-1", title: "Task 2" },
        { parentTaskId: "parent-1", title: "Task 3" },
      ]);

      for (const task of tasks) {
        await store.updateSubTaskStatus(task.id, "completed");
      }

      const progress = await store.calculateParentProgress("parent-1");
      expect(progress).toBe(100);
    });

    it("部分完成时按比例计算", async () => {
      const task1 = await store.createSubTask({ parentTaskId: "parent-1", title: "T1" });
      const task2 = await store.createSubTask({ parentTaskId: "parent-1", title: "T2" });
      const task3 = await store.createSubTask({ parentTaskId: "parent-1", title: "T3" });

      await store.updateSubTaskProgress(task1.id, 100);
      await store.updateSubTaskProgress(task2.id, 50);

      const progress = await store.calculateParentProgress("parent-1");
      expect(progress).toBe(50);
    });
  });

  describe("getSubTaskTree", () => {
    it("应该构建正确的依赖树", async () => {
      const root1 = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Root 1",
        order: 0,
      });
      const root2 = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Root 2",
        order: 1,
      });
      const child1 = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Child 1",
        dependencies: [root1.id],
        order: 2,
      });
      const grandchild = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Grandchild",
        dependencies: [child1.id],
        order: 3,
      });

      const tree = await store.getSubTaskTree("parent-1");

      expect(tree).toHaveLength(2);
      expect(tree[0].title).toBe("Root 1");
      expect(tree[0].children).toHaveLength(1);
      expect(tree[0].children[0].title).toBe("Child 1");
      expect(tree[0].children[0].children).toHaveLength(1);
      expect(tree[0].children[0].children[0].title).toBe("Grandchild");
      expect(tree[1].title).toBe("Root 2");
      expect(tree[1].children).toHaveLength(0);
    });
  });

  describe("deleteSubTask", () => {
    it("应该删除子任务", async () => {
      const created = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Test",
      });
      expect(store.size).toBe(1);

      const result = await store.deleteSubTask(created.id);

      expect(result).toBe(true);
      expect(store.size).toBe(0);
    });

    it("删除后获取返回null", async () => {
      const created = await store.createSubTask({
        parentTaskId: "parent-1",
        title: "Test",
      });

      await store.deleteSubTask(created.id);
      const found = await store.getSubTask(created.id);

      expect(found).toBeNull();
    });
  });
});
