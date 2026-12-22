import { describe, it, expect, afterEach, vi } from "vitest";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  executeSkill,
  getSkill,
  getAllSkills,
  registerSkill,
  registerSkills,
  isBuiltinSkill,
  clearDynamicSkills,
  detectSkillCall,
  SKILL_FALLBACK_MARKER,
  type SkillDefinition,
} from "@/lib/skills/skill-engine";
import {
  getSkillDiscovery,
  parseSkillManifest,
  manifestToDefinition,
} from "@/lib/skills/skill-discovery";
import {
  adaptSkillTool,
  buildSkillToolName,
  setupSkillTools,
} from "@/lib/skills/skill-collab-adapter";
import type { Tool } from "@/lib/agent-collab/types";

// 校验要求 prompt >= 50 字符，这里给一段足够长的中文提示词
const VALID_PROMPT =
  "你是一个自定义技能助手，请围绕用户请求产出结构化的 Markdown 结果，包含结论、依据与后续行动建议，并给出可执行的分步操作说明。";

function manifestContent(name: string): string {
  return `---
name: ${name}
command: ${name}
description: 自定义技能 ${name}
category: development
version: 1.0.0
author: tester
tags: [custom, demo]
---

# Skill Prompt

${VALID_PROMPT}
`;
}

function abortError(): Error {
  const err = new Error("The operation was aborted");
  err.name = "AbortError";
  return err;
}

/** fetch 桩：调用后一直挂起，直到 signal 被 abort 才 reject */
function hangingFetch() {
  return vi.fn((_url: string, init?: RequestInit) => {
    return new Promise((_resolve, reject) => {
      const signal = init?.signal;
      if (signal?.aborted) {
        reject(abortError());
        return;
      }
      signal?.addEventListener("abort", () => reject(abortError()), { once: true });
    });
  });
}

function createRegistry() {
  const tools = new Map<string, Tool>();
  return {
    tools,
    register: (tool: Tool) => {
      tools.set(tool.name, tool);
    },
    get: (name: string) => tools.get(name),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  clearDynamicSkills();
});

describe("SKILL.md 解析", () => {
  it("解析 YAML front matter 与 Prompt 段落", () => {
    const manifest = parseSkillManifest(manifestContent("my-custom"));

    expect(manifest).not.toBeNull();
    expect(manifest!.name).toBe("my-custom");
    expect(manifest!.command).toBe("my-custom");
    expect(manifest!.category).toBe("development");
    expect(manifest!.version).toBe("1.0.0");
    expect(manifest!.tags).toEqual(["custom", "demo"]);
    expect(manifest!.prompt).toContain("自定义技能助手");
    // 不应把 front matter 混入 prompt
    expect(manifest!.prompt).not.toContain("category:");
  });

  it("回退支持 JSON 清单", () => {
    const manifest = parseSkillManifest(
      JSON.stringify({
        name: "json-skill",
        command: "json-skill",
        description: "json 描述",
        category: "testing",
        prompt: VALID_PROMPT,
      })
    );

    expect(manifest?.name).toBe("json-skill");
    expect(manifest?.category).toBe("testing");
  });

  it("无法解析时返回 null", () => {
    expect(parseSkillManifest("这不是一个技能清单")).toBeNull();
  });

  it("manifestToDefinition 映射为技能定义", () => {
    const manifest = parseSkillManifest(manifestContent("mapped"))!;
    const definition = manifestToDefinition(manifest);

    expect(definition).toMatchObject({
      name: "mapped",
      command: "mapped",
      category: "development",
    });
  });
});

describe("动态技能登记表", () => {
  const custom: SkillDefinition = {
    name: "custom-x",
    command: "custom-x",
    description: "自定义技能",
    category: "development",
    prompt: VALID_PROMPT,
  };

  it("注册后可被 getSkill 命中且识别为非内置", () => {
    registerSkill(custom);

    expect(getSkill("custom-x")).toEqual(custom);
    expect(isBuiltinSkill("custom-x")).toBe(false);
    expect(getAllSkills()["custom-x"]).toBeDefined();
  });

  it("registerSkills 返回成功注册数量", () => {
    const count = registerSkills([custom, { ...custom, name: "custom-y", command: "custom-y" }]);
    expect(count).toBe(2);
  });

  it("动态技能优先于同名内置技能", () => {
    registerSkill({ ...custom, name: "review", command: "review" });
    expect(getSkill("review")?.description).toBe("自定义技能");
    expect(isBuiltinSkill("review")).toBe(true);
  });

  it("clearDynamicSkills 清空后仅剩内置技能", () => {
    registerSkill(custom);
    clearDynamicSkills();
    expect(getSkill("custom-x")).toBeUndefined();
    expect(getSkill("ideation")).toBeDefined();
  });
});

describe("Skill 目录发现", () => {
  it("扫描目录并注入引擎，隔离无效清单", async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "zaep-skills-"));

    try {
      const validA = path.join(tmp, "a");
      const validB = path.join(tmp, "b");
      const bad = path.join(tmp, "bad");
      const noPrompt = path.join(tmp, "noprompt");
      await Promise.all([validA, validB, bad, noPrompt].map((d) => fs.mkdir(d)));

      await fs.writeFile(path.join(validA, "SKILL.md"), manifestContent("my-custom-a"), "utf-8");
      await fs.writeFile(path.join(validB, "SKILL.md"), manifestContent("my-custom-b"), "utf-8");
      await fs.writeFile(path.join(bad, "SKILL.md"), "根本不是技能清单", "utf-8");
      await fs.writeFile(
        path.join(noPrompt, "SKILL.md"),
        "---\nname: no-prompt\ncommand: no-prompt\ndescription: 缺 prompt\ncategory: development\n---\n",
        "utf-8"
      );

      const discovery = getSkillDiscovery({ scanDirectories: [tmp], manifestPattern: "SKILL.md" });
      const result = await discovery.discover();

      expect(result.discovered.map((s) => s.name).sort()).toEqual([
        "my-custom-a",
        "my-custom-b",
      ]);
      expect(result.invalid).toHaveLength(2);
      expect(result.filesScanned).toBe(4);
      expect(result.directoriesScanned).toBeGreaterThanOrEqual(5);

      // 发现结果已注入引擎动态登记表
      expect(getSkill("my-custom-a")).toBeDefined();
      expect(isBuiltinSkill("my-custom-a")).toBe(false);
      expect(detectSkillCall("/my-custom-a 帮我处理一下")).toBe("my-custom-a");
    } finally {
      await fs.rm(tmp, { recursive: true, force: true });
    }
  });

  it("目录不存在时不报错，返回空结果", async () => {
    const discovery = getSkillDiscovery({
      scanDirectories: [path.join(os.tmpdir(), "zaep-not-exist-dir")],
    });
    const result = await discovery.discover();

    expect(result.discovered).toHaveLength(0);
    expect(result.invalid).toHaveLength(0);
  });
});

describe("executeSkill 中断与超时", () => {
  const baseContext = {
    projectPath: process.cwd(),
    userMessage: "帮我构思一个产品",
    conversationHistory: [],
  };

  it("未配置 LLM 时降级为带标记的占位回复", async () => {
    const result = await executeSkill("ideation", baseContext);

    expect(result.success).toBe(true);
    expect(result.output).toContain(SKILL_FALLBACK_MARKER);
    expect(result.metadata?.source).toBe("fallback");
  });

  it("配置 LLM 时返回真实输出", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: "LLM 真实输出" } }] }),
      }))
    );

    const result = await executeSkill("ideation", {
      ...baseContext,
      llmEndpoint: "https://api.example.com/v1/chat/completions",
      llmModel: "deepseek-v4",
      llmApiKey: "test-key",
    });

    expect(result.success).toBe(true);
    expect(result.output).toBe("LLM 真实输出");
    expect(result.metadata?.source).toBe("llm");
  });

  it("外部中断信号触发时终止调用并标记 aborted", async () => {
    vi.stubGlobal("fetch", hangingFetch());

    const controller = new AbortController();
    controller.abort();

    const result = await executeSkill("ideation", {
      ...baseContext,
      llmEndpoint: "https://api.example.com/v1/chat/completions",
      llmModel: "deepseek-v4",
      signal: controller.signal,
    });

    expect(result.success).toBe(false);
    expect(result.output).toBe("技能执行已中断");
    expect(result.metadata?.aborted).toBe(true);
    expect(result.metadata?.timedOut).toBe(false);
  });

  it("超出 timeoutMs 时终止调用并标记 timedOut", async () => {
    vi.stubGlobal("fetch", hangingFetch());

    const result = await executeSkill("ideation", {
      ...baseContext,
      llmEndpoint: "https://api.example.com/v1/chat/completions",
      llmModel: "deepseek-v4",
      timeoutMs: 50,
    });

    expect(result.success).toBe(false);
    expect(result.output).toContain("超时");
    expect(result.metadata?.timedOut).toBe(true);
  });
});

describe("Skill → AgentCollab 工具适配", () => {
  it("buildSkillToolName 规整非法字符", () => {
    expect(buildSkillToolName("my-custom")).toBe("skill_my_custom");
    expect(buildSkillToolName("a/b c")).toBe("skill_a_b_c");
    expect(buildSkillToolName("---")).toBe("skill_custom");
  });

  it("adaptSkillTool 生成带参数描述的工具", () => {
    const tool = adaptSkillTool(getSkill("ceo-review")!);

    expect(tool.name).toBe("skill_ceo_review");
    expect(tool.type).toBe("custom");
    expect(tool.parameters.message.required).toBe(true);
    // ceo-review 需要项目上下文，应额外暴露 projectPath
    expect(tool.parameters.projectPath).toBeDefined();
  });

  it("setupSkillTools 把内置技能注册进注册表", async () => {
    const registry = createRegistry();
    const status = await setupSkillTools(registry, { enableDiscovery: false });

    expect(status.total).toBe(Object.keys(getAllSkills()).length);
    expect(status.builtin).toBe(status.registered);
    expect(status.dynamic).toBe(0);
    expect(registry.get("skill_ideation")).toBeDefined();
  });

  it("工具名冲突时跳过且不覆盖已有工具", async () => {
    const registry = createRegistry();
    const sentinel = adaptSkillTool(getSkill("ideation")!);
    sentinel.description = "已存在的工具";
    registry.register(sentinel);

    const status = await setupSkillTools(registry, { enableDiscovery: false });

    expect(status.registered).toBe(status.total - 1);
    expect(registry.get("skill_ideation")!.description).toBe("已存在的工具");
  });

  it("工具执行可完成并返回统一结果结构", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: "工具调用输出" } }] }),
      }))
    );

    const registry = createRegistry();
    await setupSkillTools(registry, { enableDiscovery: false });

    const result = await registry.get("skill_ideation")!.execute({ message: "帮我构思" });

    expect(result.success).toBe(true);
    expect(typeof result.output).toBe("string");
    expect(result.output.length).toBeGreaterThan(0);
  });
});