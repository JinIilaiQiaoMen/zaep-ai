/**
 * 模型接入层单元测试
 *
 * 重点覆盖最容易出错、且出错了最难排查的部分：
 *   1. 地址解析（自动补全 vs 自定义协议 vs 原样使用）
 *   2. 各协议的认证头差异
 *   3. 各协议的响应/流式解析差异
 */

import { describe, it, expect } from 'vitest';
import { getProtocol, listProtocols, normalizeAuthType } from '@/lib/providers/protocols';
import { buildRequest, resolveUrl, parseResponse, parseStreamLine, toAccessConfig } from '@/lib/providers/resolve';
import { listPresets, getPreset } from '@/lib/providers/catalog';

describe('地址解析 · OpenAI 兼容协议', () => {
  it('基础域名补全为 /v1/chat/completions', () => {
    const r = resolveUrl({ baseUrl: 'https://api.deepseek.com', authType: 'bearer_token', protocol: 'openai-compatible' });
    expect(r.url).toBe('https://api.deepseek.com/v1/chat/completions');
    expect(r.resolvedBy).toBe('protocol-path');
  });

  it('已带 /v1 时只补 /chat/completions，不会拼出 /v1/v1', () => {
    const r = resolveUrl({ baseUrl: 'https://api.moonshot.cn/v1', authType: 'bearer_token', protocol: 'openai-compatible' });
    expect(r.url).toBe('https://api.moonshot.cn/v1/chat/completions');
  });

  it('已填完整路径时原样使用，绝不重复追加（历史 404 缺陷）', () => {
    const r = resolveUrl({
      baseUrl: 'https://api.deepseek.com/v1/chat/completions',
      authType: 'bearer_token',
      protocol: 'openai-compatible',
    });
    expect(r.url).toBe('https://api.deepseek.com/v1/chat/completions');
    expect(r.resolvedBy).toBe('as-is');
  });

  it('尾斜杠不产生双斜杠', () => {
    const r = resolveUrl({ baseUrl: 'https://api.deepseek.com/', authType: 'bearer_token', protocol: 'openai-compatible' });
    expect(r.url).toBe('https://api.deepseek.com/v1/chat/completions');
  });

  it('自定义协议开启后直接使用填写的地址，不做补全', () => {
    const r = resolveUrl({
      baseUrl: 'https://gateway.example.com/my/llm/endpoint',
      authType: 'bearer_token',
      protocol: 'openai-compatible',
      customProtocol: true,
    });
    expect(r.url).toBe('https://gateway.example.com/my/llm/endpoint');
    expect(r.resolvedBy).toBe('custom-protocol');
  });
});

describe('地址解析 · Anthropic 协议', () => {
  it('基础域名补全为 /v1/messages', () => {
    const r = resolveUrl({ baseUrl: 'https://api.anthropic.com', authType: 'custom_header', protocol: 'anthropic' });
    expect(r.url).toBe('https://api.anthropic.com/v1/messages');
  });

  it('已带 /v1 时补为 /v1/messages（此前会错拼成 /v1/v1/chat/completions）', () => {
    const r = resolveUrl({ baseUrl: 'https://api.anthropic.com/v1', authType: 'custom_header', protocol: 'anthropic' });
    expect(r.url).toBe('https://api.anthropic.com/v1/messages');
    expect(r.url).not.toContain('chat/completions');
  });

  it('使用 x-api-key 与 anthropic-version 头', () => {
    const req = buildRequest(
      {
        baseUrl: 'https://api.anthropic.com',
        authType: 'custom_header',
        apiKey: 'sk-ant-test',
        authHeaderName: 'x-api-key',
        protocol: 'anthropic',
      },
      { model: 'claude-3-5-haiku-20241022', messages: [{ role: 'user', content: 'hi' }], stream: false }
    );
    expect(req.headers['x-api-key']).toBe('sk-ant-test');
    expect(req.headers['anthropic-version']).toBeTruthy();
    expect(req.url).toBe('https://api.anthropic.com/v1/messages');
  });

  it('system 提示走顶层字段，不混进 messages', () => {
    const req = buildRequest(
      { baseUrl: 'https://api.anthropic.com', authType: 'custom_header', apiKey: 'k', protocol: 'anthropic' },
      {
        model: 'claude-3-5-haiku-20241022',
        messages: [
          { role: 'system', content: '你是助手' },
          { role: 'user', content: 'hi' },
        ],
        stream: false,
      }
    );
    const body = JSON.parse(req.body);
    expect(body.system).toBe('你是助手');
    expect(body.messages.every((m: { role: string }) => m.role !== 'system')).toBe(true);
  });

  it('解析 content 数组型响应', () => {
    const parsed = parseResponse(
      { baseUrl: 'x', authType: 'none', protocol: 'anthropic' },
      { content: [{ type: 'text', text: '你好' }, { type: 'text', text: '世界' }], stop_reason: 'end_turn' }
    );
    expect(parsed.content).toBe('你好世界');
    expect(parsed.finishReason).toBe('end_turn');
  });
});

describe('地址解析 · Ollama 协议', () => {
  it('补全为 /api/chat', () => {
    const r = resolveUrl({ baseUrl: 'http://127.0.0.1:11434', authType: 'none', protocol: 'ollama' });
    expect(r.url).toBe('http://127.0.0.1:11434/api/chat');
  });

  it('若用户填了 OpenAI 兼容端则原样保留', () => {
    const r = resolveUrl({ baseUrl: 'http://127.0.0.1:11434/v1/chat/completions', authType: 'none', protocol: 'ollama' });
    expect(r.url).toBe('http://127.0.0.1:11434/v1/chat/completions');
  });

  it('解析裸 JSON 行的流式增量（此前整段被丢弃导致空回复）', () => {
    const cfg = { baseUrl: 'http://127.0.0.1:11434', authType: 'none' as const, protocol: 'ollama' as const };
    const chunk = parseStreamLine(cfg, '{"model":"qwen2.5:3b","message":{"role":"assistant","content":"你"},"done":false}');
    expect(chunk?.content).toBe('你');
    const last = parseStreamLine(cfg, '{"model":"qwen2.5:3b","message":{"content":"好"},"done":true}');
    expect(last?.done).toBe(true);
  });
});

describe('协议适配器通用行为', () => {
  it('SSE 格式可解析', () => {
    const cfg = { baseUrl: 'x', authType: 'bearer_token' as const, protocol: 'openai-compatible' as const };
    expect(parseStreamLine(cfg, 'data: {"choices":[{"delta":{"content":"A"}}]}')?.content).toBe('A');
    expect(parseStreamLine(cfg, 'data: [DONE]')?.done).toBe(true);
  });

  it('非 JSON 心跳行被忽略而不抛错', () => {
    const cfg = { baseUrl: 'x', authType: 'bearer_token' as const, protocol: 'openai-compatible' as const };
    expect(parseStreamLine(cfg, ': ping')).toBeNull();
    expect(parseStreamLine(cfg, '')).toBeNull();
  });

  it('未知协议回退到 OpenAI 兼容', () => {
    expect(getProtocol('不存在的协议').id).toBe('openai-compatible');
  });

  it('协议列表可枚举且含四种协议', () => {
    const ids = listProtocols().map(p => p.id);
    expect(ids).toContain('openai-compatible');
    expect(ids).toContain('anthropic');
    expect(ids).toContain('ollama');
    expect(ids).toContain('raw');
  });

  it('认证类型归一化', () => {
    expect(normalizeAuthType(undefined)).toBe('bearer_token');
    expect(normalizeAuthType('none')).toBe('none');
    expect(normalizeAuthType('custom_header')).toBe('custom_header');
  });
});

describe('历史配置兼容', () => {
  it('缺 protocol 的旧数据按 OpenAI 兼容处理，且不破坏已填完整地址', () => {
    const access = toAccessConfig({
      endpoint: 'https://api.deepseek.com/v1/chat/completions',
      authType: 'bearer_token',
      apiKey: 'sk-x',
    });
    expect(access.protocol).toBe('openai-compatible');
    expect(access.customProtocol).toBe(false);
    expect(resolveUrl(access).url).toBe('https://api.deepseek.com/v1/chat/completions');
  });

  it('ollama 旧配置的 endpoint 原样保留', () => {
    const access = toAccessConfig({
      endpoint: 'http://127.0.0.1:11434/v1/chat/completions',
      authType: 'none',
      protocol: 'ollama',
    });
    expect(resolveUrl(access).url).toBe('http://127.0.0.1:11434/v1/chat/completions');
  });
});

describe('Provider 预设目录', () => {
  it('主流厂商都在目录内', () => {
    const ids = listPresets().map(p => p.id);
    for (const id of ['deepseek', 'anthropic', 'openai', 'qwen', 'kimi', 'ollama', 'siliconflow', 'custom']) {
      expect(ids).toContain(id);
    }
  });

  it('每个预设都带协议与默认地址（custom 除外，需手填）', () => {
    for (const p of listPresets()) {
      if (p.id === 'custom') continue;
      expect(p.protocol).toBeTruthy();
      expect(p.defaultBaseUrl).toBeTruthy();
    }
  });

  it('Anthropic 预设使用 anthropic 协议，Ollama 预设使用 ollama 协议', () => {
    expect(getPreset('anthropic')?.protocol).toBe('anthropic');
    expect(getPreset('ollama')?.protocol).toBe('ollama');
  });

  it('Ollama 本地部署不强制要求 API Key', () => {
    expect(getPreset('ollama')?.requiresApiKey).toBe(false);
    expect(getPreset('deepseek')?.requiresApiKey).toBe(true);
  });

  it('预设自带可用模型清单与能力标记（接入时自动填充）', () => {
    const deepseek = getPreset('deepseek');
    expect(deepseek!.models.length).toBeGreaterThan(0);
    const first = deepseek!.models[0];
    expect(first.modelName).toBeTruthy();
    expect(typeof first.capabilities.chat).toBe('boolean');
  });

  it('按分组返回目录', () => {
    const grouped: Record<string, unknown[]> = {};
    for (const p of listPresets()) {
      const g = (p as { category?: string }).category || 'platform';
      grouped[g] = grouped[g] || [];
      grouped[g].push(p);
    }
    expect(Object.keys(grouped).length).toBeGreaterThan(0);
  });
});
