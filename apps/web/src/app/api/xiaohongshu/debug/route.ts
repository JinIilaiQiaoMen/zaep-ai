import { NextRequest, NextResponse } from 'next/server';
import { getFirstPlatformAccount } from '@/lib/account-service';

const endpoints = [
  'https://edith.xiaohongshu.com/api/sns/web/v1/notification/comments',
  'https://edith.xiaohongshu.com/api/sns/web/v1/notifications/messages',
  'https://www.xiaohongshu.com/api/sns/web/v1/notification/list',
  'https://edith.xiaohongshu.com/api/sns/web/v1/user/notes',
];

export async function POST(request: NextRequest) {
  try {
    const account = await getFirstPlatformAccount('xiaohongshu');
    if (!account) {
      return NextResponse.json({ success: false, error: '未找到小红书账号' });
    }

    const cookies = typeof account.cookies === 'string' ? account.cookies : '';
    
    const results: any[] = [];
    
    for (const endpoint of endpoints) {
      try {
        const response = await fetch(endpoint, {
          method: 'GET',
          headers: {
            'Cookie': cookies,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'application/json, text/plain, */*',
            'X-Xsrf-Token': '',
          },
        });

        const text = await response.text();
        
        results.push({
          endpoint,
          status: response.status,
          length: text.length,
          preview: text.substring(0, 300),
        });
      } catch (e: any) {
        results.push({
          endpoint,
          error: e.message,
        });
      }
    }
    
    return NextResponse.json({
      success: true,
      results,
      cookieLength: cookies.length,
    });
  } catch (error: any) {
    return NextResponse.json({
      success: false,
      error: error.message,
    });
  }
}