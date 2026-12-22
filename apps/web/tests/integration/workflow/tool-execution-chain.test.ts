/**
 * 工具执行链路 + 暂停中断 集成测试
 *
 * 覆盖范围（跨模块，走真实路由）：
 *   POST /api/tasks/[id]/auto-execute-stream
 *     → 真实 createAgentCollabFramework / Coordinator / ToolRegistry
 *     → 真实 ToolCallParser / ToolCallStreamFilter / task-control
 *     → SSE 事件流
 *
 * 仅在以下边界打桩：
 *   - @/storage/database  ：存储层（运行时为占位实现，无法真正落库）
 *   - @/lib/coze-compat   ：LLM / 搜索客户端（避免真实外呼）
 *   - @/lib/agent-collab 的 CoordinatorAgent / ExecutorAgent：用脚本化假 Agent
 *     替换 LLM 输出，其余（工厂 / Coordinator / ToolRegistry / 解析器）保持真实
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { AgentRole, AgentTask } from "@/lib/agent-collab/types";

interface TaskRecord {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  assignedAgentId?: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

interface AgentRecord {
  id: string;
  name: string;
  description: string;
  role: string;
  isActive: boolean;
}

/** SSE 事件的 data 载荷（按用例实际读取的字段声明） */
interface SseEventData {
  status?: string;
  content?: string;
  toolName?: string;
  params?: Record<string, unknown>;
  result?: {
    success?: boolean;
    count?: number;
    results?: Array<{ title?: string }>;
  };
}

interface SseEvent {
  type: string;
  data: SseEventData;
}

const h = vi.hoisted(() => ({
  scenario: {
    reply: "",
    pauseOnFirstChunk: false,
  },
  taskStore: new Map<string, TaskRecord>(),
  agentStore: [] as AgentRecord[],
  updateCalls: [] as Array<[string, Partial<TaskRecord>]>,
}));

vi.mock("@/storage/database", () => ({
  taskManager: {
    async getTaskById(id: string) {
      return h.taskStore.get(id) ?? null;
    },
    async updateTask(id: string, patch: Partial<TaskRecord>) {
      h.updateCalls.push([id, patch]);
      const current = h.taskStore.get(id);
      if (!current) return null;
      const next = {
        ...current,
        ...patch,
        metadata: patch.metadata ?? current.metadata,
        updatedAt: new Date(),
      };
      h.taskStore.set(id, next);
      return next;
    },
  },
  agentManager: {
    async getAgents() {
      return h.agentStore;
    },
  },
  knowledgeBaseManager: {
    async getKnowledgeBases() {
      return [];
    },
  },
}));

vi.mock("@/lib/coze-compat", () => ({
  Config: class Config {},
  LLMClient: class LLMClient {},
  SearchClient: class SearchClient {},
  KnowledgeClient: class KnowledgeClient {},
  HeaderUtils: {
    extractForwardHeaders: () => ({ "x-test-auth": "integration" }),
  },
  DataSourceType: {},
}));

vi.mock("@/lib/agent-collab", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/agent-collab")>();
  const { AgentRole } = actual;

  class ScriptedAgent {
    id: string;
    name: string;
    role: AgentRole;
    description = "";
    llmClient: unknown = null;

    constructor(id: string, name: string, role: AgentRole) {
      this.id = id;
      this.name = name;
      this.role = role;
    }

    async process(task: AgentTask) {
      return {
        taskId: task.id,
        agentId: this.id,
        status: "success" as const,
        output: h.scenario.reply,
      };
    }

    async *processStream(task: AgentTask) {
      if (h.scenario.pauseOnFirstChunk) {
        // 模拟「执行过程中用户点击暂停」：在首块输出前登记中断信号
        const { taskControl } = await import("@/lib/task-control");
        taskControl.requestPause(task.id, "用户手动暂停");
      }
      yield h.scenario.reply;
    }

    async sendMessage() {}
    async receiveMessages() {
      return [];
    }
    bindMessageBus() {}
    bindMemory() {}
    bindTools() {}
  }

  class CoordinatorAgent extends ScriptedAgent {
    constructor(id: string, name: string) {
      super(id, name, AgentRole.COORDINATOR);
    }
  }

  class ExecutorAgent extends ScriptedAgent {
    constructor(id: string, name: string, role?: AgentRole) {
      super(id, name, role ?? AgentRole.SPECIALIST);
    }
  }

  return { ...actual, CoordinatorAgent, ExecutorAgent };
});

import { POST } from "@/app/api/tasks/[id]/auto-execute-stream/route";
import { taskControl, resetTaskControl } from "@/lib/task-control";

const TASK_ID = "t-stream";
const ORIGIN = "http://localhost:5002";

function makeRequest() {
  return {
    url: `${ORIGIN}/api/tasks/${TASK_ID}/auto-execute-stream`,
    headers: new Headers(),
  } as unknown as Parameters<typeof POST>[0];
}

function makeContext(id = TASK_ID) {
  return { params: Promise.resolve({ id }) };
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function parseSse(text: string): SseEvent[] {
  const events: SseEvent[] = [];
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) continue;
    const payload = trimmed.slice("data:".length).trim();
    if (!payload || payload === "[DONE]") continue;
    events.push(JSON.parse(payload));
  }
  return events;
}

function seedTask() {
  h.taskStore.clear();
  h.updateCalls.length = 0;
  h.taskStore.set(TASK_ID, {
    id: TASK_ID,
    title: "调研行业报告",
    description: "输出行业调研结论",
    status: "pending",
    priority: "medium",
    assignedAgentId: "agent-leader",
    metadata: { type: "general" },
    createdAt: new Date("2026-09-29T00:00:00.000Z"),
    updatedAt: new Date("2026-09-29T00:00:00.000Z"),
  });

  h.agentStore.length = 0;
  h.agentStore.push(
    {
      id: "agent-leader",
      name: "负责人",
      description: "任务负责人",
      role: "coordinator",
      isActive: true,
    },
    {
      id: "agent-spec",
      name: "行业分析师",
      description: "行业分析",
      role: "specialist",
      isActive: true,
    }
  );
}

describe("集成：auto-execute-stream 工具执行链路", () => {
  beforeEach(() => {
    resetTaskControl();
    h.scenario.reply = "";
    h.scenario.pauseOnFirstChunk = false;
    seedTask();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("LLM 声明的工具调用被真实执行，并以 tool_call / tool_result 事件透传", async () => {
    h.scenario.reply =
      '分析完成\n```tool_call\n{"name":"web_search","params":{"query":"行业报告"}}\n```';

    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse({
        success: true,
        data: {
          webItems: [
            {
              title: "2026 行业报告",
              url: "https://example.com/report",
              siteName: "example",
              snippet: "摘要",
            },
          ],
        },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(makeRequest(), makeContext());
    const events = parseSse(await response.text());
    const types = events.map((e) => e.type);

    expect(types).toContain("tool_call");
    expect(types).toContain("tool_result");
    expect(types).toContain("complete");

    const toolCall = events.find((e) => e.type === "tool_call")!;
    expect(toolCall.data.toolName).toBe("web_search");
    expect(toolCall.data.params?.query).toBe("行业报告");

    const toolResult = events.find((e) => e.type === "tool_result")!;
    expect(toolResult.data.toolName).toBe("web_search");
    expect(toolResult.data.result?.success).toBe(true);
    expect(toolResult.data.result?.count).toBe(1);
    expect(toolResult.data.result?.results?.[0].title).toBe("2026 行业报告");

    // 工具确实调用了站内搜索接口（真实 ToolRegistry → fetch）
    expect(fetchMock).toHaveBeenCalled();
    expect(String(fetchMock.mock.calls[0][0])).toBe(`${ORIGIN}/api/web-search`);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]!.body)).query).toBe(
      "行业报告"
    );

    // 工具指令不得外泄到用户可见的进度文本
    const visibleProgress = events
      .filter(
        (e) => e.type === "analysis_progress" || e.type === "agent_progress"
      )
      .map((e) => e.data.content)
      .join("");
    expect(visibleProgress).not.toContain("tool_call");
    expect(visibleProgress).not.toContain("web_search");
    expect(visibleProgress).toContain("分析完成");

    // 任务正常完成
    expect(h.taskStore.get(TASK_ID)!.status).toBe("completed");
    expect(h.updateCalls.some(([, p]) => p.status === "completed")).toBe(true);
  });

  it("执行中触发暂停：流式循环中途终止，任务落为 paused 且不再产出 complete", async () => {
    h.scenario.reply = "开始执行分析...";
    h.scenario.pauseOnFirstChunk = true;

    const fetchMock = vi.fn(async () => jsonResponse({ success: true, data: {} }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(makeRequest(), makeContext());
    const events = parseSse(await response.text());
    const types = events.map((e) => e.type);

    expect(types).toContain("paused");
    expect(types).toContain("status_update");
    expect(types).not.toContain("complete");

    const pausedUpdate = events.find(
      (e) => e.type === "status_update" && e.data.status === "paused"
    );
    expect(pausedUpdate).toBeTruthy();

    // 任务状态被置为 paused，并写入暂停元数据
    const stored = h.taskStore.get(TASK_ID)!;
    expect(stored.status).toBe("paused");
    expect(stored.metadata.progressMessage).toBe("任务已暂停");
    expect(stored.metadata.pausedAt).toBeTruthy();

    // 收尾阶段清理中断信号，避免影响下一轮执行
    expect(taskControl.isCancelled(TASK_ID)).toBe(false);
  });

  it("暂停只影响目标任务，不干扰其他任务的信号", async () => {
    h.scenario.reply = "执行中...";
    h.scenario.pauseOnFirstChunk = true;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ success: true, data: {} }))
    );

    await POST(makeRequest(), makeContext());

    expect(taskControl.isCancelled(TASK_ID)).toBe(false);
    expect(taskControl.isCancelled("t-other")).toBe(false);
  });
});
