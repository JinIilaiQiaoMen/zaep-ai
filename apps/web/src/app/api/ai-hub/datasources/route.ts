/**
 * 数据源配置管理 API
 *
 * GET  /api/ai-hub/datasources         - 获取所有数据源配置（脱敏）
 * PUT  /api/ai-hub/datasources          - 更新数据源配置（apiKey、启用状态等）
 */

import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from 'next/server';
import {
  hydrateDataSourceStore,
  getDataSourceConfigsWithMaskedKeys,
  updateDataSourceConfig,
  getDataSourceStats,
} from '@/lib/datasource-store';

/**
 * GET - 获取所有数据源配置（API Key 脱敏）
 */
export async function GET(request: NextRequest) {
  try {
    await hydrateDataSourceStore();
    const searchParams = request.nextUrl.searchParams;
    const action = searchParams.get('action');

    // 获取统计信息
    if (action === 'stats') {
      const stats = getDataSourceStats();
      return NextResponse.json({ success: true, ...stats });
    }

    // 获取所有配置（脱敏）
    const configs = getDataSourceConfigsWithMaskedKeys();
    return NextResponse.json({ success: true, data: configs });
  } catch (error) {
    console.error('[DataSources API] GET error:', error);
    return NextResponse.json(
      { success: false, error: '获取数据源配置失败' },
      { status: 500 }
    );
  }
}

/**
 * PUT - 更新数据源配置
 *
 * body: {
 *   id: string;
 *   config?: Record<string, string>;  // 配置值（apiKey 等）
 *   enabled?: boolean;                 // 启用/禁用
 * }
 */
export async function PUT(request: NextRequest) {
  try {
    await hydrateDataSourceStore();
    const body = await parseBody(request);
    const { id, config, enabled } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, error: '缺少数据源 ID' },
        { status: 400 }
      );
    }

    const updates: { config?: Record<string, string>; enabled?: boolean } = {};

    if (config !== undefined) {
      // 如果 config 中的值是 **** 开头，说明用户没有修改，保留原值
      const currentConfigs = getDataSourceConfigsWithMaskedKeys();
      const current = currentConfigs.find(c => c.id === id);

      const mergedConfig: Record<string, string> = {};
      if (current) {
        // 保留原有的未修改值
        for (const [key, value] of Object.entries(current.config)) {
          mergedConfig[key] = value;
        }
      }
      // 应用新值（跳过脱敏的占位符）
      for (const [key, value] of Object.entries(config)) {
        if (typeof value === 'string' && value && !value.includes('****')) {
          mergedConfig[key] = value;
        }
      }
      updates.config = mergedConfig;
    }

    if (enabled !== undefined) {
      updates.enabled = enabled;
    }

    const result = await updateDataSourceConfig(id, updates);
    if (!result) {
      return NextResponse.json(
        { success: false, error: '数据源不存在' },
        { status: 404 }
      );
    }

    // 返回脱敏结果
    const masked = getDataSourceConfigsWithMaskedKeys().find(c => c.id === id);
    return NextResponse.json({
      success: true,
      data: masked,
      message: '配置已保存',
    });
  } catch (error) {
    console.error('[DataSources API] PUT error:', error);
    return NextResponse.json(
      { success: false, error: '更新数据源配置失败' },
      { status: 500 }
    );
  }
}
