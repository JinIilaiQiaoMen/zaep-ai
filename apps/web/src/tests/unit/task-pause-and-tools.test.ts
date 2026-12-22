import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";

import {
  getTaskControl,
  resetTaskControl,
  TaskCancelledError,
} from "@/lib/task-control";
import {
  parseToolCalls,
  stripToolCallBlocks,
  ToolCallStreamFilter,
} from "@/lib/agent-collab/ToolCallParser";
import { ToolRegistry } from "@/lib/agent-collab/ToolRegistry";
import { Coordinator } from "@/lib/agent-collab/Coordinator";
import { MessageBus } from "@/lib/agent-collab/MessageBus";
import { Memory } from "@/lib/agent-collab/Memory";
import { AgentRole, type IAgent, type AgentTask } from "@/lib/agent-collab/types";

const BASE_URL = "http://localhost:5002";

/** Coordinator.executeTaskStream 产出的进度事件（生成器本身标注为 any） */
interface FrameworkEvent {
  type: string;
  agentId?: string;
  content?: string;
  toolName?: string;
  params?: Record<string, unknown>;
  result?: { count?: number; results?: Array<{ title?: string }> };
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeAgent(id: string, role: AgentRole, reply: string): IAgent {
  return {
    id,
    name: id,
    role,
    description: "",
    llmClient: null,
    async process() {
      return { taskId: "", agentId: id, status: "success", output: reply };
    },
    async *processStream() {
      yield reply;
    },
    async sendMessage() {},
    async receiveMessages() {
      return [];
    },
    bindMessageBus() {},
    bindMemory() {},
    bindTools() {},
  } as unknown as IAgent;
}

describe("task-control 暂停信号", () => {
  beforeEach(() => {
    resetTaskControl();
  });

  it("requestPause 后标记为已取消，throwIfCancelled 抛出 TaskCancelledError", () => {
    const control = getTaskControl();

    expect(control.isCancelled("t1")).toBe(false);

    control.requestPause("t1", "用户手动暂停");
    expect(control.isCancelled("t1")).toBe(true);
    expect(() => control.throwIfCancelled("t1")).toThrowError(TaskCancelledError);

    control.clear("t1");
    expect(control.isCancelled("t1")).toBe(false);
    expect(() => control.throwIfCancelled("t1")).not.toThrow();
  });

  it("不同任务的暂停信号互不影响", () => {
    const control = getTaskControl();
    control.requestPause("t1");

    expect(control.isCancelled("t1")).toBe(true);
    expect(control.isCancelled("t2")).toBe(false);
  });
});

describe("ToolCallParser 工具调用解析", () => {
  it("解析单个与批量 tool_call 代码块", () => {
    const single =
      '正文\n```tool_call\n{"name":"web_search","params":{"query":"AI"}}\n```\n';
    expect(parseToolCalls(single)).toEqual([
      { name: "web_search", params: { query: "AI" } },
    ]);

    const multi =
      '```tool_call\n{"toolCalls":[{"name":"a","params":{}},{"name":"b","params":{"x":1}}]}\n```';
    expect(parseToolCalls(multi).map((c) => c.name)).toEqual(["a", "b"]);
  });

  it("对重复调用去重", () => {
    const text =
      '```tool_call\n{"name":"a","params":{"x":1}}\n```\n' +
      '```tool_call\n{"name":"a","params":{"x":1}}\n```';
    expect(parseToolCalls(text)).toHaveLength(1);
  });

  it("无工具调用时返回空数组", () => {
    expect(parseToolCalls("这是一段普通回复")).toEqual([]);
  });

  it("stripToolCallBlocks 移除代码块但保留正文", () => {
    const text = '正文\n```tool_call\n{"name":"a","params":{}}\n```\n结尾';
    const stripped = stripToolCallBlocks(text);
    expect(stripped).toContain("正文");
    expect(stripped).not.toContain("tool_call");
  });
});

describe("ToolCallStreamFilter 流式过滤", () => {
  it("跨 chunk 的工具调用块不会外泄给用户", () => {
    const filter = new ToolCallStreamFilter();
    const chunks = [
      "可见内容A\n``",
      '`tool_call\n{"name":"web_search",',
      '"params":{"query":"x"}}\n```',
      "\n可见内容B",
    ];

    let output = "";
    for (const chunk of chunks) output += filter.push(chunk);
    output += filter.flush();

    expect(output).toContain("可见内容A");
    expect(output).toContain("可见内容B");
    expect(output).not.toContain("tool_call");
    expect(output).not.toContain("web_search");
  });

  it("暂存可能构成围栏前缀的尾部内容", () => {
    const filter = new ToolCallStreamFilter();
    expect(filter.push("abc`")).toBe("abc");
    expect(filter.flush()).toBe("`");
  });
});

describe("ToolRegistry 真实工具", () => {
  let workspace: string;

  beforeEach(async () => {
    workspace = await fs.mkdtemp(path.join(os.tmpdir(), "agent-ws-"));
  });

  afterEach(async () => {
    await fs.rm(workspace, { recursive: true, force: true });
    vi.unstubAllGlobals();
  });

  it("web_search 调用站内搜索接口并映射结果", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse({
        success: true,
        data: {
          webItems: [
            { title: "T", url: "https://e.com", siteName: "E", snippet: "S" },
          ],
        },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const registry = new ToolRegistry({ baseUrl: BASE_URL });
    const result = await registry.call("web_search", {
      query: "AI",
      numResults: 3,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE_URL}/api/web-search`);
    expect(result.count).toBe(1);
    expect(result.results[0].title).toBe("T");
  });

  it("knowledge_search 使用运行时默认知识库", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse({
        success: true,
        data: {
          query: "合同",
          count: 1,
          data: [
            { id: "d1", fileName: "f.md", matchScore: 50, contentPreview: "p" },
          ],
        },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const registry = new ToolRegistry({
      baseUrl: BASE_URL,
      knowledgeBaseId: "kb-1",
    });
    const result = await registry.call("knowledge_search", { query: "合同" });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE_URL}/api/knowledge-bases/search`);
    expect(JSON.parse(String(init.body)).knowledgeBaseId).toBe("kb-1");
    expect(result.count).toBe(1);
  });

  it("缺少知识库时返回结构化失败而非抛错", async () => {
    const registry = new ToolRegistry({ baseUrl: BASE_URL });
    const result = await registry.call("knowledge_search", { query: "x" });

    expect(result.success).toBe(false);
    expect(result.results).toEqual([]);
  });

  it("file_write / file_read 在沙箱目录内可用", async () => {
    const registry = new ToolRegistry({
      baseUrl: BASE_URL,
      workspaceDir: workspace,
    });

    const write = await registry.call("file_write", {
      path: "notes/a.txt",
      content: "你好",
    });
    expect(write.success).toBe(true);

    const read = await registry.call("file_read", { path: "notes/a.txt" });
    expect(read.content).toBe("你好");
  });

  it("file_read 拒绝目录穿越", async () => {
    const registry = new ToolRegistry({
      baseUrl: BASE_URL,
      workspaceDir: workspace,
    });

    await expect(
      registry.call("file_read", { path: "../../../etc/passwd" })
    ).rejects.toThrowError(/越界/);
  });

  it("code_execute 明确返回未启用（不做任意代码执行）", async () => {
    const registry = new ToolRegistry({ baseUrl: BASE_URL });
    const result = await registry.call("code_execute", { code: "1+1" });

    expect(result.available).toBe(false);
    expect(result.success).toBe(false);
  });

  it("未注入 baseUrl 时给出明确错误", async () => {
    const registry = new ToolRegistry();
    await expect(
      registry.call("web_search", { query: "x" })
    ).rejects.toThrowError(/baseUrl/);
  });
});

describe("Coordinator 工具执行分支", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("executeTaskStream 真实执行 LLM 声明的工具调用并回灌结果", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      jsonResponse({
        success: true,
        data: {
          webItems: [
            { title: "结果", url: "https://e.com", siteName: "E", snippet: "S" },
          ],
        },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const toolRegistry = new ToolRegistry({ baseUrl: BASE_URL });
    const coordinator = new Coordinator(
      new MessageBus(),
      new Memory(),
      toolRegistry
    );

    const reply =
      '分析完成\n```tool_call\n{"name":"web_search","params":{"query":"行业报告"}}\n```';
    coordinator.registerAgent(makeAgent("planner", AgentRole.COORDINATOR, reply));
    coordinator.registerAgent(makeAgent("spec", AgentRole.SPECIALIST, reply));

    const task: AgentTask = {
      id: "t-coord",
      description: "调研行业报告",
      type: "general",
      priority: "medium",
      status: "processing",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const events: FrameworkEvent[] = [];
    for await (const evt of coordinator.executeTaskStream(task)) {
      events.push(evt);
    }

    const toolCallEvents = events.filter((e) => e.type === "tool_call");
    const toolResultEvents = events.filter((e) => e.type === "tool_result");

    expect(toolCallEvents.length).toBeGreaterThan(0);
    expect(toolResultEvents.length).toBeGreaterThan(0);
    expect(toolResultEvents[0].toolName).toBe("web_search");
    expect(toolResultEvents[0].result?.count).toBe(1);

    // 工具调用确实打到了站内搜索接口
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE_URL}/api/web-search`);

    // 工具指令不应出现在用户可见的进度文本中
    const progressText = events
      .filter((e) => typeof e.content === "string")
      .map((e) => e.content)
      .join("");
    expect(progressText).not.toContain("tool_call");
    expect(progressText).toContain("分析完成");

    expect(
      toolRegistry.getCallLog().some((r) => r.name === "web_search" && r.success)
    ).toBe(true);
  });
});
