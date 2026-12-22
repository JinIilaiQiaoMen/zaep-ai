import { describe, it, expect } from "vitest";

import { parseMcpConfigs } from "@/lib/mcp/config";
import {
  adaptMcpTool,
  buildNamespacedToolName,
  extractResultText,
  sanitizeToolName,
} from "@/lib/mcp/tool-adapter";
import type { McpClient } from "@/lib/mcp/McpClient";
import type { McpToolResult } from "@/lib/mcp/types";

describe("MCP 配置解析", () => {
  it("支持数组形式并保留有效字段", () => {
    const configs = parseMcpConfigs(
      JSON.stringify([
        {
          name: "filesystem",
          transport: "stdio",
          command: "npx",
          args: ["-y", "server-filesystem", "/tmp"],
          env: { TOKEN: "abc" },
          timeoutMs: 5000,
        },
      ])
    );

    expect(configs).toHaveLength(1);
    expect(configs[0]).toMatchObject({
      name: "filesystem",
      transport: "stdio",
      command: "npx",
      args: ["-y", "server-filesystem", "/tmp"],
      env: { TOKEN: "abc" },
      timeoutMs: 5000,
      enabled: true,
    });
  });

  it("支持 { servers: [...] } 包装形式", () => {
    const configs = parseMcpConfigs(
      JSON.stringify({ servers: [{ name: "remote", transport: "http", url: "https://x/mcp" }] })
    );
    expect(configs).toHaveLength(1);
    expect(configs[0].transport).toBe("http");
    expect(configs[0].url).toBe("https://x/mcp");
  });

  it("跳过非法项但保留合法项", () => {
    const configs = parseMcpConfigs(
      JSON.stringify([
        { name: "no-transport", command: "x" },
        { name: "bad-transport", transport: "carrier" },
        { transport: "stdio", command: "x" },
        { name: "no-command", transport: "stdio" },
        { name: "no-url", transport: "http" },
        { name: "ok", transport: "sse", url: "https://x/sse" },
      ])
    );

    expect(configs.map((c) => c.name)).toEqual(["ok"]);
  });

  it("enabled 显式为 false 时保留该字段", () => {
    const configs = parseMcpConfigs(
      JSON.stringify([{ name: "off", transport: "stdio", command: "x", enabled: false }])
    );
    expect(configs[0].enabled).toBe(false);
  });

  it("非法 JSON 抛出可读错误", () => {
    expect(() => parseMcpConfigs("{not json")).toThrow(/不是合法 JSON/);
  });

  it("结构不合法时抛出错误", () => {
    expect(() => parseMcpConfigs('{"foo": 1}')).toThrow(/数组/);
  });
});

describe("MCP 工具名规整", () => {
  it("移除非标识符字符并压缩下划线", () => {
    expect(sanitizeToolName("read-file.txt")).toBe("read_file_txt");
    expect(sanitizeToolName("a//b::c")).toBe("a_b_c");
    expect(sanitizeToolName("---")).toBe("tool");
  });

  it("拼接命名空间前缀", () => {
    expect(buildNamespacedToolName("mcp", "my server", "read/file")).toBe(
      "mcp_my_server_read_file"
    );
  });
});

describe("MCP 工具适配", () => {
  const fakeClient = {
    name: "echo-server",
    callTool: async (name: string, args: Record<string, unknown>): Promise<McpToolResult> => {
      if (name === "boom") {
        return { content: [{ type: "text", text: "boom failed" }], isError: true };
      }
      return { content: [{ type: "text", text: `echo: ${String(args.message)}` }] };
    },
  } as unknown as McpClient;

  it("把 JSON Schema 映射为 AgentCollab 参数描述", () => {
    const tool = adaptMcpTool(
      fakeClient,
      {
        name: "echo",
        description: "回显输入文本",
        inputSchema: {
          type: "object",
          properties: {
            message: { type: "string", description: "要回显的文本" },
            times: { type: "integer", description: "重复次数", default: 1 },
            upper: { type: "boolean", description: "是否转大写" },
            tags: { type: "array", description: "标签" },
          },
          required: ["message"],
        },
      },
      "mcp"
    );

    expect(tool.name).toBe("mcp_echo_server_echo");
    expect(tool.type).toBe("api");
    expect(tool.parameters.message).toEqual({
      type: "string",
      description: "要回显的文本",
      required: true,
    });
    expect(tool.parameters.times).toMatchObject({ type: "number", required: false, default: 1 });
    expect(tool.parameters.upper).toMatchObject({ type: "boolean", required: false });
    // 数组类型降级为 object
    expect(tool.parameters.tags).toMatchObject({ type: "object" });
  });

  it("执行成功时归一化返回结构", async () => {
    const tool = adaptMcpTool(fakeClient, { name: "echo" }, "mcp");
    const result = await tool.execute({ message: "hi" });

    expect(result).toMatchObject({
      success: true,
      server: "echo-server",
      tool: "echo",
      content: "echo: hi",
    });
  });

  it("isError 结果标记为失败并携带错误文本", async () => {
    const tool = adaptMcpTool(fakeClient, { name: "boom" }, "mcp");
    const result = await tool.execute({});

    expect(result.success).toBe(false);
    expect(result.error).toBe("boom failed");
  });

  it("调用抛错时不向外抛出，转为失败结果", async () => {
    const broken = {
      name: "broken",
      callTool: async () => {
        throw new Error("连接已断开");
      },
    } as unknown as McpClient;

    const tool = adaptMcpTool(broken, { name: "anything" }, "mcp");
    const result = await tool.execute({});

    expect(result.success).toBe(false);
    expect(result.error).toBe("连接已断开");
  });
});

describe("MCP 结果文本提取", () => {
  it("拼接多个文本块", () => {
    expect(
      extractResultText({
        content: [
          { type: "text", text: "第一行" },
          { type: "text", text: "第二行" },
        ],
      })
    ).toBe("第一行\n第二行");
  });

  it("非文本块保留类型与内容", () => {
    const text = extractResultText({
      content: [{ type: "image", data: "base64" }],
    });
    expect(text).toContain("[image]");
  });

  it("无 content 时回退到原始结构", () => {
    expect(extractResultText({ structuredContent: { a: 1 } })).toContain("structuredContent");
  });
});