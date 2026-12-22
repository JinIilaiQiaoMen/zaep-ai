/**
 * 模型接入 API（外部 API 统一接入）
 *
 * GET  /api/ai-hub/providers                - 提供商接入目录（含协议、模型清单、能力标记）
 * GET  /api/ai-hub/providers?action=protocols - 支持的接入协议列表
 * POST /api/ai-hub/providers                - action=connect      按提供商一键接入（仅需 API Key）
 *                                            action=preview       预览解析后的最终请求地址
 *                                            action=test          连通性测试
 *
 * 设计对齐 WorkBuddy 模型接入手册：选提供商 → URL/模型/能力自动填充 → 只补 API Key。
 */

import { NextRequest, NextResponse } from "next/server";
import { getPreset, getPresetModel, listPresets, listPresetsByCategory } from "@/lib/providers/catalog";
import { listProtocols } from "@/lib/providers/protocols";
import { buildRequest, resolveUrl, toAccessConfig, validateKeyFormat } from "@/lib/providers/resolve";
import type { AccessConfig, ProtocolId } from "@/lib/providers/types";
import { addModel, resolveApiKey, type AIModel } from "@/lib/ai-model-store";

export async function GET(request: NextRequest) {
  const action = request.nextUrl.searchParams.get("action");

  // 协议列表
  if (action === "protocols") {
    return NextResponse.json({ success: true, protocols: listProtocols() });
  }

  // 单个提供商详情
  const id = request.nextUrl.searchParams.get("id");
  if (id) {
    const preset = getPreset(id);
    if (!preset) {
      return NextResponse.json({ success: false, error: "提供商不存在" }, { status: 404 });
    }
    return NextResponse.json({ success: true, preset });
  }

  // 完整目录（按分组）
  return NextResponse.json({
    success: true,
    presets: listPresets(),
    grouped: listPresetsByCategory(),
    total: listPresets().length,
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action } = body;

    // ---------- 预览最终请求地址 ----------
    if (action === "preview") {
      const access = toAccessConfig({
        endpoint: body.baseUrl,
        protocol: body.protocol,
        customProtocol: body.customProtocol,
        authType: body.authType,
        authHeader: body.authHeaderName,
      });
      const resolved = resolveUrl(access);
      return NextResponse.json({
        success: true,
        ...resolved,
        // 自定义协议开关关闭时，明确告知补全行为
        autoCompleted: resolved.resolvedBy === "protocol-path",
      });
    }

    // ---------- 拉取服务商真实模型列表 ----------
    /**
     * 对应手册「模型列表自动填充」：填好 Key 后直接拉取该服务商当前可用模型，
     * 避免预设清单过期（厂商模型迭代很快）。
     * 拉取失败不报错，调用方回退到预设清单。
     */
    if (action === 'list-models') {
      const { baseUrl, protocol, apiKey, authHeaderName } = body;
      if (!baseUrl) {
        return NextResponse.json({ success: false, error: '缺少接口地址' }, { status: 400 });
      }

      const preset = getPreset(body.providerId);
      const pid = (protocol as ProtocolId) || preset?.protocol || 'openai-compatible';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKey) {
        headers[authHeaderName || (pid === 'anthropic' ? 'x-api-key' : 'Authorization')] =
          pid === 'anthropic' ? apiKey : `Bearer ${apiKey}`;
      }
      if (pid === 'anthropic') headers['anthropic-version'] = '2023-06-01';

      // OpenAI 兼容：{base}/v1/models；Anthropic：{base}/v1/models
      const base = String(baseUrl).replace(/\/+$/, '');
      const url = /\/v\d+$/i.test(base) ? `${base}/models` : `${base}/v1/models`;

      try {
        const res = await fetch(url, { method: 'GET', headers });
        if (!res.ok) {
          return NextResponse.json({
            success: true,
            fetched: false,
            models: [],
            message: `拉取模型列表失败（${res.status}），将使用预设清单`,
          });
        }
        const json = await res.json();
        const items: any[] = Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
        const models = items
          .map((m: any) => ({
            modelName: m.id || m.model || m.name,
            displayName: m.name || m.id || m.model,
            contextWindow: m.context_window || 0,
          }))
          .filter((m: any) => !!m.modelName);

        return NextResponse.json({ success: true, fetched: true, models, total: models.length });
      } catch (error: any) {
        return NextResponse.json({
          success: true,
          fetched: false,
          models: [],
          message: `拉取失败：${error?.message || '未知错误'}，将使用预设清单`,
        });
      }
    }

    // ---------- 连通性测试 ----------
    if (action === "test") {
      const { baseUrl, protocol, customProtocol, authType, authHeaderName, apiKey, modelName } = body;

      if (!baseUrl) {
        return NextResponse.json({ success: false, error: "缺少接口地址" }, { status: 400 });
      }

      const access: AccessConfig = {
        baseUrl,
        authType: authType || "bearer_token",
        apiKey,
        authHeaderName,
        protocol: (protocol as ProtocolId) || "openai-compatible",
        customProtocol: customProtocol === true,
      };

      const req = buildRequest(access, {
        model: modelName || "test",
        messages: [{ role: "user", content: "hi" }],
        stream: false,
        maxTokens: 16,
      });

      const started = Date.now();
      try {
        const res = await fetch(req.url, {
          method: "POST",
          headers: req.headers,
          body: req.body,
        });
        const elapsed = Date.now() - started;
        const text = await res.text().catch(() => "");

        if (res.ok) {
          return NextResponse.json({
            success: true,
            ok: true,
            status: res.status,
            elapsedMs: elapsed,
            url: req.url,
            message: `连通成功（${elapsed}ms）`,
          });
        }

        return NextResponse.json({
          success: true,
          ok: false,
          status: res.status,
          elapsedMs: elapsed,
          url: req.url,
          message: `请求返回 ${res.status}：${text.slice(0, 300)}`,
        });
      } catch (error: any) {
        return NextResponse.json({
          success: true,
          ok: false,
          url: req.url,
          message: `连接失败：${error?.message || "未知错误"}`,
        });
      }
    }

    // ---------- 按提供商一键接入 ----------
    if (action === "connect") {
      const { providerId, modelName, apiKey, baseUrl, protocol, customProtocol, displayName } = body;

      if (!providerId) {
        return NextResponse.json({ success: false, error: "请选择提供商" }, { status: 400 });
      }

      const preset = getPreset(providerId);
      if (!preset) {
        return NextResponse.json({ success: false, error: "提供商不存在" }, { status: 400 });
      }

      // 本地部署（如 Ollama）允许无 Key；其余必须提供
      if (preset.requiresApiKey && (!apiKey || !apiKey.trim())) {
        return NextResponse.json({ success: false, error: "请输入 API Key" }, { status: 400 });
      }

      // Key 格式只做提示，不阻断（部分中转服务 Key 前缀不同）
      const keyCheck = preset.requiresApiKey
        ? validateKeyFormat(preset, apiKey)
        : { valid: true, message: "" };

      // 选中预设模型时，模型名与能力标记自动带出
      const presetModel = modelName ? getPresetModel(providerId, modelName) : preset.models[0];
      const finalModelName = modelName || presetModel?.modelName;
      if (!finalModelName) {
        return NextResponse.json(
          { success: false, error: "该提供商没有预设模型，请手动填写模型名称" },
          { status: 400 }
        );
      }

      /**
       * 能力标记兜底：
       * 预设清单可能落后于厂商实际模型（如 DeepSeek 已迭代到 V4，预设里还是 V3）。
       * 用户手填的模型名若不在预设中，不能把能力全置为 false——
       * 那会让上层误判该模型不支持对话/流式。这里以"基础对话能力"为默认，
       * 其余按提供商首个模型的能力作为参考。
       */
      const capabilityRef = presetModel || preset.models[0];
      const capabilities = capabilityRef?.capabilities || {
        chat: true,
        streaming: true,
        functionCalling: false,
        vision: false,
        codeGeneration: false,
        longContext: false,
        reasoning: false,
        jsonMode: false,
      };
      const knownPreset = !!presetModel;

      const finalProtocol = (protocol as ProtocolId) || preset.protocol;
      const finalBaseUrl = baseUrl || preset.defaultBaseUrl;

      const now = new Date().toISOString();
      const newModel: AIModel = {
        id: `model-${providerId}-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
        name: displayName || presetModel?.displayName || `${preset.name} ${finalModelName}`,
        provider: providerId,
        providerName: preset.name,
        type: "chat",
        modelName: finalModelName,
        speed: presetModel?.speed || "medium",
        costPer1kInput: presetModel?.costPer1kInput ?? 0,
        costPer1kOutput: presetModel?.costPer1kOutput ?? 0,
        maxTokens: presetModel?.maxTokens || 4096,
        contextWindow: presetModel?.contextWindow || 8192,
        status: "standby",
        // 能力标记随提供商模型自动写入，无需手工配置
        capabilities,
        endpoint: finalBaseUrl,
        authType: preset.authType,
        authHeader: preset.authHeaderName || "Authorization",
        apiKey: apiKey || undefined,
        protocol: finalProtocol,
        customProtocol: customProtocol === true,
        createdAt: now,
        updatedAt: now,
      };

      await addModel(newModel);

      // 回显解析后的真实请求地址，方便确认接入是否正确
      const resolved = resolveUrl(toAccessConfig(newModel));

      return NextResponse.json({
        success: true,
        model: { ...newModel, apiKey: undefined, hasApiKey: !!resolveApiKey(newModel) },
        resolvedUrl: resolved.url,
        resolvedBy: resolved.resolvedBy,
        keyWarning: keyCheck.valid ? undefined : keyCheck.message,
        // 手填的模型名不在预设里时，提示能力标记为参考值
        capabilityNote: knownPreset
          ? undefined
          : `"${finalModelName}" 不在预设清单中，能力标记按 ${preset.name} 通用能力填写，可在模型详情页调整`,
        message: `已接入 ${preset.name} · ${finalModelName}`,
      });
    }

    return NextResponse.json({ success: false, error: "不支持的操作" }, { status: 400 });
  } catch (error: any) {
    console.error("[providers] 操作失败:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "操作失败" },
      { status: 500 }
    );
  }
}
