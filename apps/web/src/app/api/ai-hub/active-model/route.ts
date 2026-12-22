/**
 * 获取当前生效的模型配置
 * GET /api/ai-hub/active-model
 * 
 * 返回当前活跃的 AI 模型信息，供前端和各业务模块使用
 */

import { NextResponse } from 'next/server';
import { getActiveModelInfo, listAvailableModels } from '@/lib/model-registry';
import { resolveApiKey } from '@/lib/ai-model-store';

export async function GET() {
  const model = getActiveModelInfo();
  const availableModels = listAvailableModels();
  
  return NextResponse.json({
    success: true,
    activeModel: model ? {
      id: model.id,
      name: model.name,
      provider: model.provider,
      providerName: model.providerName,
      modelName: model.modelName,
      endpoint: model.endpoint,
      status: model.status,
      type: model.type,
      hasApiKey: !!resolveApiKey(model),
    } : null,
    availableModels,
    hasAvailableModel: !!model,
  });
}
