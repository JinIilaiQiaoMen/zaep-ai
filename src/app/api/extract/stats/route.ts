/**
 * 内容提取统计 API
 * 从数据库获取真实的文档统计信息
 */

import { NextResponse } from 'next/server';
import { DocumentManager } from '@/storage/database/documentManager';

const documentManager = new DocumentManager();

export async function GET() {
  try {
    // 获取所有文档
    const documents = await documentManager.getAllDocuments();
    
    // 按类型统计
    const stats = {
      total: documents.length,
      byType: {
        article: 0,    // 文章
        image: 0,      // 图片
        video: 0,      // 视频
        table: 0,      // 表格
        pdf: 0,        // PDF
        other: 0,      // 其他
      },
      byStatus: {
        pending: 0,
        processing: 0,
        completed: 0,
        failed: 0,
      },
      recentDocuments: [] as Array<{
        id: string;
        title: string;
        type: string;
        status: string;
        createdAt: Date | null;
      }>,
    };

    // 遍历文档进行统计
    documents.forEach((doc) => {
      // 按类型统计
      const fileType = doc.fileType?.toLowerCase() || '';
      if (fileType.includes('pdf')) {
        stats.byType.pdf++;
      } else if (fileType.includes('image') || fileType.match(/\.(jpg|jpeg|png|gif|webp|svg)$/i)) {
        stats.byType.image++;
      } else if (fileType.includes('video') || fileType.match(/\.(mp4|avi|mov|mkv)$/i)) {
        stats.byType.video++;
      } else if (fileType.includes('table') || fileType.includes('excel') || fileType.includes('csv') || fileType.match(/\.(xlsx|xls|csv)$/i)) {
        stats.byType.table++;
      } else if (fileType.includes('text') || fileType.includes('markdown') || fileType.includes('html')) {
        stats.byType.article++;
      } else {
        stats.byType.other++;
      }

      // 按状态统计
      const status = doc.status?.toLowerCase() || 'pending';
      if (status === 'pending') stats.byStatus.pending++;
      else if (status === 'processing') stats.byStatus.processing++;
      else if (status === 'completed' || status === 'ready') stats.byStatus.completed++;
      else if (status === 'failed' || status === 'error') stats.byStatus.failed++;
    });

    // 获取最近的文档（最多10个）
    stats.recentDocuments = documents.slice(0, 10).map((doc) => ({
      id: doc.id,
      title: (doc as any).title || doc.fileName || '未命名文档',
      type: doc.fileType || 'unknown',
      status: doc.status || 'pending',
      createdAt: doc.createdAt,
    }));

    return NextResponse.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error('获取内容提取统计失败:', error);
    return NextResponse.json(
      { success: false, error: '获取统计数据失败' },
      { status: 500 }
    );
  }
}
