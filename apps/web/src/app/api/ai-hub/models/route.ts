/**
 * AI 模型管理 API
 * 
 * GET /api/ai-hub/models - 获取模型列表
 * GET /api/ai-hub/models/templates - 获取模型模板列表
 * GET /api/ai-hub/models/providers - 获取提供商列表
 * POST /api/ai-hub/models - 添加新模型（支持模板自动匹配）
 * POST /api/ai-hub/models/from-template - 从模板创建模型
 * PUT /api/ai-hub/models - 更新模型配置
 * DELETE /api/ai-hub/models - 删除模型
 */

import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from 'next/server';
import {
  MODEL_TEMPLATES,
  PROVIDERS,
  getTemplatesByProvider,
  getProviderList,
  getTemplateById,
  validateApiKey,
  buildModelConfig,
  type ModelTemplate,
  type ProviderInfo,
  type ModelProvider,
} from '@/lib/model-templates';
import {
  hydrateAiModelStore,
  loadModels,
  addModel as storeAddModel,
  updateModel as storeUpdateModel,
  deleteModel as storeDeleteModel,
  getModelStats,
  demoteOtherActiveModels,
  resolveApiKey,
  type AIModel,
} from '@/lib/ai-model-store';
import { getPreset } from '@/lib/providers/catalog';
import { resolveUrl, toAccessConfig } from '@/lib/providers/resolve';
import type { ProtocolId } from '@/lib/providers/types';

/** 按提供商推断接入协议（历史模板数据没有协议字段） */
function inferProtocol(provider: string): ProtocolId {
  const preset = getPreset(provider);
  return preset?.protocol || 'openai-compatible';
}

/**
 * GET /api/ai-hub/models
 */
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const action = searchParams.get('action');
  
  // 获取模板列表
  if (action === 'templates') {
    const provider = searchParams.get('provider') as ModelProvider | null;
    const query = searchParams.get('q');
    
    let templates: ModelTemplate[];
    
    if (provider && PROVIDERS[provider]) {
      templates = MODEL_TEMPLATES.filter(t => t.provider === provider);
    } else if (query) {
      const lowerQuery = query.toLowerCase();
      templates = MODEL_TEMPLATES.filter(t => 
        t.name.toLowerCase().includes(lowerQuery) ||
        t.providerName.toLowerCase().includes(lowerQuery) ||
        t.description.toLowerCase().includes(lowerQuery) ||
        t.tags.some(tag => tag.toLowerCase().includes(lowerQuery))
      );
    } else {
      templates = MODEL_TEMPLATES;
    }
    
    // 按提供商分组
    const grouped = getTemplatesByProvider();
    
    return NextResponse.json({
      success: true,
      templates,
      grouped,
      total: templates.length,
    });
  }
  
  // 获取提供商列表
  if (action === 'providers') {
    const providers = getProviderList();
    
    // 统计每个提供商的模板数量
    const providerStats = providers.map(p => ({
      ...p,
      templateCount: MODEL_TEMPLATES.filter(t => t.provider === p.id).length,
    }));
    
    return NextResponse.json({
      success: true,
      providers: providerStats,
    });
  }
  
  // 获取单个模板
  if (action === 'template') {
    const templateId = searchParams.get('id');
    if (!templateId) {
      return NextResponse.json(
        { success: false, error: '缺少模板 ID' },
        { status: 400 }
      );
    }
    
    const template = getTemplateById(templateId);
    if (!template) {
      return NextResponse.json(
        { success: false, error: '模板不存在' },
        { status: 404 }
      );
    }
    
    const provider = PROVIDERS[template.provider];
    
    return NextResponse.json({
      success: true,
      template,
      provider,
    });
  }
  
  // 获取模型列表（从持久化存储读取）
  const status = searchParams.get('status');
  const provider = searchParams.get('provider');
  
  await hydrateAiModelStore();
  const allModels = loadModels();
  let filteredModels = [...allModels];
  
  if (status) {
    filteredModels = filteredModels.filter(m => m.status === status);
  }
  
  if (provider) {
    filteredModels = filteredModels.filter(m => m.provider === provider);
  }
  
  const stats = getModelStats();
  
  return NextResponse.json({
    success: true,
    models: filteredModels.map(m => {
      const resolved = resolveUrl(toAccessConfig(m));
      return {
        ...m,
        apiKey: undefined, // 不返回 API Key
        hasApiKey: !!resolveApiKey(m),
        // 回显解析后的真实请求地址，便于确认接入配置是否正确
        resolvedUrl: resolved.url,
        resolvedBy: resolved.resolvedBy,
      };
    }),
    stats: {
      ...stats,
      totalCost: 1250,
      monthlyCalls: 1250000,
      cacheHitRate: 0.85,
    },
  });
}

/**
 * POST /api/ai-hub/models
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action } = body;
    
    // 验证 API Key
    if (action === 'validate-key') {
      const { templateId, apiKey } = body;
      
      if (!templateId) {
        return NextResponse.json(
          { success: false, error: '缺少模板 ID' },
          { status: 400 }
        );
      }
      
      const template = getTemplateById(templateId);
      if (!template) {
        return NextResponse.json(
          { success: false, error: '模板不存在' },
          { status: 404 }
        );
      }
      
      const validation = validateApiKey(template, apiKey);
      
      return NextResponse.json({
        success: true,
        valid: validation.valid,
        message: validation.message,
      });
    }
    
    // 从模板创建模型
    if (action === 'from-template' || body.templateId) {
      const { templateId, apiKey, customEndpoint, customModelName, name, customProtocol } = body;
      
      if (!templateId) {
        return NextResponse.json(
          { success: false, error: '请选择模型模板' },
          { status: 400 }
        );
      }
      
      const template = getTemplateById(templateId);
      if (!template) {
        return NextResponse.json(
          { success: false, error: '模板不存在' },
          { status: 404 }
        );
      }
      
      // 验证 API Key
      if (template.requiresApiKey) {
        if (!apiKey || apiKey.trim() === '') {
          return NextResponse.json(
            { success: false, error: '请输入 API Key' },
            { status: 400 }
          );
        }
        
        const validation = validateApiKey(template, apiKey);
        if (!validation.valid) {
          return NextResponse.json(
            { success: false, error: validation.message },
            { status: 400 }
          );
        }
      }
      
      const config = buildModelConfig(template, apiKey, customEndpoint, customModelName);
      
      const newModel: AIModel = {
        id: config.id,
        name: name || template.name,
        provider: template.provider,
        providerName: template.providerName,
        type: template.type,
        modelName: config.modelName,
        speed: template.speed,
        costPer1kInput: template.costPer1kInput,
        costPer1kOutput: template.costPer1kOutput,
        maxTokens: template.maxTokens,
        contextWindow: template.contextWindow,
        status: 'standby',
        capabilities: template.capabilities,
        endpoint: config.endpoint,
        authType: template.authType,
        authHeader: config.authHeader,
        apiKey: apiKey || undefined,
        extraConfig: template.extraConfig,
        templateId: template.id,
        protocol: inferProtocol(template.provider),
        customProtocol: customProtocol === true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      
      await storeAddModel(newModel);
      
      return NextResponse.json({
        success: true,
        model: {
          ...newModel,
          apiKey: undefined,
          hasApiKey: !!resolveApiKey(newModel),
        },
        message: `模型 "${newModel.name}" 已成功添加`,
      });
    }
    
    // 自定义模型添加（完全手动配置）
    if (action === 'custom-model') {
      const {
        name, provider, providerName, type, modelName, endpoint,
        authType, authHeader, apiKey, maxTokens, contextWindow,
        speed, costPer1kInput, costPer1kOutput, capabilities,
        extraConfig, protocol, customProtocol,
      } = body;
      
      // 验证必填字段
      if (!name || !name.trim()) {
        return NextResponse.json(
          { success: false, error: '模型名称不能为空' },
          { status: 400 }
        );
      }
      if (!endpoint || !endpoint.trim()) {
        return NextResponse.json(
          { success: false, error: '端点 URL 不能为空' },
          { status: 400 }
        );
      }
      if (!endpoint.startsWith('http://') && !endpoint.startsWith('https://')) {
        return NextResponse.json(
          { success: false, error: '端点 URL 必须以 http:// 或 https:// 开头' },
          { status: 400 }
        );
      }
      if (!modelName || !modelName.trim()) {
        return NextResponse.json(
          { success: false, error: '模型名称（API 调用名）不能为空' },
          { status: 400 }
        );
      }
      
      // 验证 extraConfig 是否为合法 JSON（如果提供）
      let parsedExtraConfig: Record<string, any> | undefined;
      if (extraConfig) {
        if (typeof extraConfig === 'string') {
          try {
            parsedExtraConfig = JSON.parse(extraConfig);
          } catch {
            return NextResponse.json(
              { success: false, error: '额外配置 JSON 格式无效' },
              { status: 400 }
            );
          }
        } else if (typeof extraConfig === 'object') {
          parsedExtraConfig = extraConfig;
        }
      }
      
      const now = new Date().toISOString();
      const id = `model-custom-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      
      const newModel: AIModel = {
        id,
        name: name.trim(),
        provider: (provider || 'custom').trim(),
        providerName: (providerName || '自定义').trim(),
        type: type || 'chat',
        modelName: modelName.trim(),
        speed: speed || 'medium',
        costPer1kInput: typeof costPer1kInput === 'number' ? costPer1kInput : 0,
        costPer1kOutput: typeof costPer1kOutput === 'number' ? costPer1kOutput : 0,
        maxTokens: typeof maxTokens === 'number' ? maxTokens : 4096,
        contextWindow: typeof contextWindow === 'number' ? contextWindow : 8192,
        status: 'standby',
        capabilities: capabilities || {
          chat: true,
          streaming: true,
          functionCalling: false,
          vision: false,
          codeGeneration: false,
          longContext: false,
          reasoning: false,
          jsonMode: false,
        },
        endpoint: endpoint.trim(),
        authType: authType || 'bearer_token',
        authHeader: authHeader || 'Authorization',
        apiKey: apiKey || undefined,
        extraConfig: parsedExtraConfig,
        protocol: (protocol as ProtocolId) || inferProtocol(provider || 'custom'),
        customProtocol: customProtocol === true,
        createdAt: now,
        updatedAt: now,
      };
      
      await storeAddModel(newModel);
      
      return NextResponse.json({
        success: true,
        model: {
          ...newModel,
          apiKey: undefined,
          hasApiKey: !!resolveApiKey(newModel),
        },
        message: `自定义模型 "${newModel.name}" 已成功添加`,
      });
    }
    
    // 传统方式添加模型
    const { name, provider, type, speed, costPerToken, maxTokens, capabilities, config: modelConfig } = body;
    
    if (!name || !provider || !type) {
      return NextResponse.json(
        { success: false, error: '缺少必填字段: name, provider, type' },
        { status: 400 }
      );
    }
    
    const providerInfo = PROVIDERS[provider as ModelProvider];
    
    const newModel: AIModel = {
      id: `model-${Date.now()}`,
      name,
      provider,
      providerName: providerInfo?.name || provider,
      type: type || 'chat',
      modelName: modelConfig?.modelName || name,
      speed: speed || 'medium',
      costPer1kInput: modelConfig?.costPer1kInput || 0.01,
      costPer1kOutput: modelConfig?.costPer1kOutput || 0.01,
      maxTokens: maxTokens || 32000,
      contextWindow: modelConfig?.contextWindow || 8192,
      status: 'standby',
      capabilities: capabilities || {
        chat: true,
        streaming: true,
        functionCalling: false,
        vision: false,
        codeGeneration: false,
        longContext: false,
        reasoning: false,
        jsonMode: true,
      },
      endpoint: modelConfig?.endpoint || PROVIDERS[provider as ModelProvider]?.defaultEndpoint || '',
      authType: providerInfo?.authType || 'bearer_token',
      authHeader: providerInfo?.authHeaderName || 'Authorization',
      apiKey: modelConfig?.apiKey,
      protocol: inferProtocol(provider),
      customProtocol: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    
    await storeAddModel(newModel);
    
    return NextResponse.json({
      success: true,
      model: {
        ...newModel,
        apiKey: undefined,
        hasApiKey: !!resolveApiKey(newModel),
      },
      message: `模型 "${name}" 已成功添加`,
    });
  } catch (error) {
    console.error('Add model error:', error);
    return NextResponse.json(
      { success: false, error: '添加模型失败' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/ai-hub/models
 */
export async function PUT(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { id, ...updates } = body;
    
    if (!id) {
      return NextResponse.json(
        { success: false, error: '缺少模型 ID' },
        { status: 400 }
      );
    }
    
    const updated = await storeUpdateModel(id, updates);
    if (!updated) {
      return NextResponse.json(
        { success: false, error: '模型不存在' },
        { status: 404 }
      );
    }

    // 单活约束：启用某个模型时，把其余 active 模型降级为备用，
    // 确保对话页“当前生效模型”与用户最后一次启用的选择一致。
    if (updates.status === 'active') {
      await demoteOtherActiveModels(id);
    }

    return NextResponse.json({
      success: true,
      model: {
        ...updated,
        apiKey: undefined,
        hasApiKey: !!resolveApiKey(updated),
      },
      message: '模型配置已更新',
    });
  } catch (error) {
    console.error('Update model error:', error);
    return NextResponse.json(
      { success: false, error: '更新模型失败' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/ai-hub/models
 */
export async function DELETE(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { id } = body;
    
    if (!id) {
      return NextResponse.json(
        { success: false, error: '缺少模型 ID' },
        { status: 400 }
      );
    }
    
    const deleted = await storeDeleteModel(id);
    if (!deleted) {
      return NextResponse.json(
        { success: false, error: '模型不存在' },
        { status: 404 }
      );
    }
    
    return NextResponse.json({
      success: true,
      message: `模型 "${deleted.name}" 已删除`,
    });
  } catch (error) {
    console.error('Delete model error:', error);
    return NextResponse.json(
      { success: false, error: '删除模型失败' },
      { status: 500 }
    );
  }
}
