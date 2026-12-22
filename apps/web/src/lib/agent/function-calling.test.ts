// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { FunctionCallingEngine, ReActAgent, type ChatMessage } from "./function-calling";
import { ToolRegistry } from "../agent-tools/registry";

describe("FunctionCallingEngine", () => {
  let registry: ToolRegistry;
  let engine: FunctionCallingEngine;

  beforeEach(() => {
    registry = new ToolRegistry({ autoRegisterDefaults: false });
    registry.register({
      definition: {
        name: "calculator",
        description: "简单的计算器",
        parameters: {
          type: "object",
          properties: {
            a: { type: "number", description: "第一个数" },
            b: { type: "number", description: "第二个数" },
            operation: { type: "string", description: "操作符" },
          },
          required: ["a", "b", "operation"],
        },
      },
      execute: async (args: any) => {
        const { a, b, operation } = args;
        switch (operation) {
          case "add": return { success: true, data: a + b };
          case "subtract": return { success: true, data: a - b };
          default: return { success: false, error: "不支持的操作" };
        }
      },
    });
    engine = new FunctionCallingEngine(registry, true);
  });

  it("should return tool definitions", () => {
    const defs = engine.getToolDefinitions();
    expect(defs.length).toBe(1);
    expect(defs[0].name).toBe("calculator");
  });

  it("should parse tool calls from response object", () => {
    const response = {
      tool_calls: [
        {
          id: "call_1",
          type: "function",
          function: {
            name: "calculator",
            arguments: JSON.stringify({ a: 10, b: 5, operation: "add" }),
          },
        },
      ],
    };

    const calls = engine.parseToolCalls(response, "");
    expect(calls.length).toBe(1);
    expect(calls[0].name).toBe("calculator");
    expect(calls[0].arguments).toEqual({ a: 10, b: 5, operation: "add" });
  });

  it("should parse tool calls from fallback text", () => {
    const content = `<tool_call>{"name": "calculator", "arguments": {"a": 3, "b": 2, "operation": "subtract"}}</tool_call>`;
    const calls = engine.parseToolCalls({}, content);

    expect(calls.length).toBe(1);
    expect(calls[0].name).toBe("calculator");
    expect(calls[0].arguments).toEqual({ a: 3, b: 2, operation: "subtract" });
  });

  it("should parse tool calls from bracket syntax", () => {
    const content = `[TOOL: calculator (a="10" b="20" operation="add")]`;
    const calls = engine.parseToolCalls({}, content);

    expect(calls.length).toBe(1);
    expect(calls[0].name).toBe("calculator");
    expect(calls[0].arguments).toEqual({ a: "10", b: "20", operation: "add" });
  });

  it("should execute tool calls and return results", async () => {
    const calls = [
      { id: "call_1", name: "calculator", arguments: { a: 10, b: 5, operation: "add" } },
    ];

    const results = await engine.executeToolCalls(calls);

    expect(results.length).toBe(1);
    expect(results[0].success).toBe(true);
    expect(results[0].result).toBe(15);
  });

  it("should handle tool execution errors", async () => {
    const calls = [
      { id: "call_1", name: "nonexistent_tool", arguments: {} },
    ];

    const results = await engine.executeToolCalls(calls);

    expect(results.length).toBe(1);
    expect(results[0].success).toBe(false);
  });
});

describe("ReActAgent", () => {
  let registry: ToolRegistry;

  beforeEach(() => {
    registry = new ToolRegistry({ autoRegisterDefaults: false });
    registry.register({
      definition: {
        name: "weather",
        description: "查询天气",
        parameters: {
          type: "object",
          properties: {
            city: { type: "string", description: "城市" },
          },
          required: ["city"],
        },
      },
      execute: async (args: any) => {
        return { success: true, data: `${args.city}天气晴朗，25度` };
      },
    });
  });

  it("should run ReAct loop and return answer", async () => {
    const mockLLM = {
      chatWithTools: vi.fn().mockResolvedValueOnce({
        content: "",
        tool_calls: [
          {
            id: "call_1",
            type: "function",
            function: {
              name: "weather",
              arguments: JSON.stringify({ city: "北京" }),
            },
          },
        ],
      }).mockResolvedValueOnce({
        content: "北京天气晴朗，25度",
      }),
    };

    const agent = new ReActAgent(mockLLM, {
      toolRegistry: registry,
      maxIterations: 3,
      enableFallbackMode: true,
    });

    const result = await agent.run("北京天气怎么样？");

    expect(result.success).toBe(true);
    expect(result.answer).toBe("北京天气晴朗，25度");
    expect(result.iterations).toBe(2);
    expect(result.toolCalls.length).toBe(1);
    expect(result.toolCalls[0].name).toBe("weather");
  });

  it("should stop at max iterations", async () => {
    const mockLLM = {
      chatWithTools: vi.fn().mockResolvedValue({
        content: "",
        tool_calls: [
          {
            id: "call_1",
            type: "function",
            function: {
              name: "weather",
              arguments: JSON.stringify({ city: "上海" }),
            },
          },
        ],
      }),
    };

    const agent = new ReActAgent(mockLLM, {
      toolRegistry: registry,
      maxIterations: 2,
      enableFallbackMode: true,
    });

    const result = await agent.run("上海天气？");

    expect(result.success).toBe(true);
    expect(result.iterations).toBeLessThanOrEqual(2);
  });

  it("should return answer directly without tools", async () => {
    const mockLLM = {
      chatWithTools: vi.fn().mockResolvedValue({
        content: "你好，有什么可以帮你的吗？",
      }),
    };

    const agent = new ReActAgent(mockLLM, {
      toolRegistry: registry,
      maxIterations: 3,
    });

    const result = await agent.run("你好");

    expect(result.success).toBe(true);
    expect(result.answer).toBe("你好，有什么可以帮你的吗？");
    expect(result.toolCalls.length).toBe(0);
  });
});
