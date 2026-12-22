import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from 'next/server';
import { runXhsAutoReplyTask, getXhsAutoReplyStatus } from '@/lib/xiaohongshu-autoreply-service';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const status = getXhsAutoReplyStatus();
    return NextResponse.json({
      success: true,
      ...status,
    });
  } catch (error: any) {
    return NextResponse.json({
      success: false,
      error: error.message || '获取状态失败',
    }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action } = body;

    if (action === 'run') {
      const result = await runXhsAutoReplyTask();
      return NextResponse.json({
        success: result.success,
        checked: result.checked,
        replied: result.replied,
        error: result.error,
      });
    }

    if (action === 'status') {
      const status = getXhsAutoReplyStatus();
      return NextResponse.json({
        success: true,
        ...status,
      });
    }

    return NextResponse.json({
      success: false,
      error: '不支持的操作',
    }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({
      success: false,
      error: error.message || '操作失败',
    }, { status: 500 });
  }
}