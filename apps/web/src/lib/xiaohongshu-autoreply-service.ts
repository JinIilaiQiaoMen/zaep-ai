import { getPlatformAccounts } from '@/lib/account-service';
import { getActiveLLMConfig } from '@/lib/model-registry';
import { LLMClient } from '@/lib/llm-client';

interface XhsNotification {
  id: string;
  type: 'comment' | 'like' | 'follow' | 'mention';
  userId: string;
  userName: string;
  noteId?: string;
  noteTitle?: string;
  content?: string;
  createdAt: string;
  isRead: boolean;
  isReplied?: boolean;
}

interface AutoReplyConfig {
  enabled: boolean;
  useAI: boolean;
  personality: 'friendly' | 'professional' | 'humorous' | 'warm' | 'concise';
  customInstructions: string;
  replyInterval: number;
  dailyLimit: number;
  keywords?: string[];
  blacklistKeywords?: string[];
}

const DEFAULT_CONFIG: AutoReplyConfig = {
  enabled: true,
  useAI: true,
  personality: 'friendly',
  customInstructions: '',
  replyInterval: 3000,
  dailyLimit: 50,
};

let isRunning = false;
let todayRepliedCount = 0;
let lastResetDate = '';

function resetDailyCount() {
  const today = new Date().toDateString();
  if (today !== lastResetDate) {
    todayRepliedCount = 0;
    lastResetDate = today;
    console.log('[XHS AutoReply] 每日回复计数已重置');
  }
}

async function fetchXiaohongshuNotifications(cookies: string): Promise<XhsNotification[]> {
  try {
    const res = await fetch('https://edith.xiaohongshu.com/api/sns/web/v1/notifications/messages', {
      headers: {
        'Cookie': cookies,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://www.xiaohongshu.com/',
      },
    });

    if (!res.ok) {
      console.warn(`[XHS AutoReply] 获取通知失败: ${res.status}`);
      return [];
    }

    const data = await res.json();
    const notifications: XhsNotification[] = [];

    if (data?.data?.messages) {
      for (const msg of data.data.messages) {
        notifications.push({
          id: msg.id || msg.notice_id || String(Date.now()),
          type: msg.type || 'comment',
          userId: msg.user_id || msg.sender_id || '',
          userName: msg.user_nickname || msg.nickname || '用户',
          noteId: msg.note_id || msg.xsec_note_id || '',
          noteTitle: msg.note_title || '',
          content: msg.content || msg.text || '',
          createdAt: msg.create_time ? new Date(msg.create_time).toISOString() : new Date().toISOString(),
          isRead: msg.read_status === 1 || msg.is_read === true,
          isReplied: msg.replied === true,
        });
      }
    }

    return notifications;
  } catch (error) {
    console.error('[XHS AutoReply] 获取通知异常:', error);
    return [];
  }
}

async function replyToComment(cookies: string, noteId: string, commentId: string, content: string): Promise<boolean> {
  try {
    const res = await fetch('https://edith.xiaohongshu.com/api/sns/web/v2/comment/post', {
      method: 'POST',
      headers: {
        'Cookie': cookies,
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': `https://www.xiaohongshu.com/explore/${noteId}`,
      },
      body: JSON.stringify({
        note_id: noteId,
        parent_comment_id: commentId || '',
        content: content,
      }),
    });

    const data = await res.json();
    return res.ok && data?.success !== false;
  } catch (error) {
    console.error('[XHS AutoReply] 回复评论失败:', error);
    return false;
  }
}

async function generateAIReply(
  llmClient: LLMClient,
  notification: XhsNotification,
  config: AutoReplyConfig
): Promise<string> {
  const personalityPrompts: Record<string, string> = {
    friendly: '亲切友好，像朋友一样聊天，适当使用表情符号',
    professional: '专业正式，提供有价值的信息和建议',
    humorous: '幽默风趣，轻松活泼',
    warm: '温暖贴心，关心用户感受',
    concise: '简洁明了，直击要点',
  };

  const systemPrompt = `你是小红书账号的智能客服助手，负责回复用户的评论和私信。

回复要求：
1. 风格：${personalityPrompts[config.personality] || personalityPrompts.friendly}
2. 字数：控制在30-80字之间
3. 语言：自然流畅的中文，符合小红书社区氛围
4. 禁止：不要提及你是AI，不要暴露助手身份
5. 目的：增强用户互动，提升用户体验，引导进一步交流

${config.customInstructions ? `额外要求：${config.customInstructions}` : ''}

请根据用户评论内容，生成一条自然、合适的回复。只输出回复内容，不要输出其他解释。`;

  const userPrompt = `笔记标题：${notification.noteTitle || '未知'}
用户名：${notification.userName}
用户评论：${notification.content || '无内容'}

请生成一条回复：`;

  const response = await llmClient.chat([
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt },
  ]);

  let reply = response.content.trim();
  reply = reply.replace(/^["'「」""']|["'「」""']$/g, '');
  
  if (reply.length > 100) {
    reply = reply.substring(0, 97) + '...';
  }
  
  return reply || '感谢您的评论！';
}

function shouldReply(notification: XhsNotification, config: AutoReplyConfig): boolean {
  if (notification.type !== 'comment' && notification.type !== 'mention') {
    return false;
  }

  if (notification.isReplied) {
    return false;
  }

  if (notification.isRead) {
    return false;
  }

  if (config.keywords && config.keywords.length > 0) {
    const hasKeyword = config.keywords.some(kw => 
      notification.content?.toLowerCase().includes(kw.toLowerCase())
    );
    if (!hasKeyword) return false;
  }

  if (config.blacklistKeywords && config.blacklistKeywords.length > 0) {
    const hasBlacklist = config.blacklistKeywords.some(kw => 
      notification.content?.toLowerCase().includes(kw.toLowerCase())
    );
    if (hasBlacklist) return false;
  }

  return true;
}

export async function runXhsAutoReplyTask(): Promise<{
  success: boolean;
  checked: number;
  replied: number;
  error?: string;
}> {
  resetDailyCount();

  if (isRunning) {
    return { success: false, checked: 0, replied: 0, error: '任务正在执行中' };
  }

  isRunning = true;
  let checked = 0;
  let replied = 0;

  try {
    const accounts = await getPlatformAccounts('xiaohongshu');
    
    if (accounts.length === 0) {
      return { success: false, checked: 0, replied: 0, error: '没有可用的小红书账号' };
    }

    const config = DEFAULT_CONFIG;
    let llmClient: LLMClient | null = null;

    if (config.useAI) {
      try {
        const llmConfig = getActiveLLMConfig();
        llmClient = new LLMClient(llmConfig);
      } catch (e) {
        console.warn('[XHS AutoReply] LLM初始化失败，使用模板回复:', e);
      }
    }

    for (const account of accounts) {
      if (todayRepliedCount >= config.dailyLimit) {
        console.log('[XHS AutoReply] 已达到每日回复上限');
        break;
      }

      const cookies = account.cookies || '';
      if (!cookies) continue;

      console.log(`[XHS AutoReply] 检查账号: ${account.accountName}`);
      
      const notifications = await fetchXiaohongshuNotifications(cookies);
      checked += notifications.length;

      for (const notification of notifications) {
        if (todayRepliedCount >= config.dailyLimit) break;
        if (!shouldReply(notification, config)) continue;

        let replyContent = '';
        
        if (config.useAI && llmClient && notification.content) {
          try {
            replyContent = await generateAIReply(llmClient, notification, config);
          } catch (aiError) {
            console.warn('[XHS AutoReply] AI生成回复失败，使用模板回复:', aiError);
            replyContent = '感谢您的评论！有任何问题欢迎随时交流～';
          }
        } else {
          replyContent = '感谢您的评论！有任何问题欢迎随时交流～';
        }

        if (notification.noteId) {
          const success = await replyToComment(cookies, notification.noteId, notification.id, replyContent);
          if (success) {
            replied++;
            todayRepliedCount++;
            console.log(`[XHS AutoReply] 已回复: ${notification.userName} - ${replyContent.substring(0, 30)}...`);
          }
        }

        await new Promise(resolve => setTimeout(resolve, config.replyInterval + Math.random() * 1000));
      }
    }

    console.log(`[XHS AutoReply] 任务完成: 检查 ${checked} 条，回复 ${replied} 条`);
    return { success: true, checked, replied };
  } catch (error: any) {
    console.error('[XHS AutoReply] 任务执行失败:', error);
    return { success: false, checked, replied, error: error.message };
  } finally {
    isRunning = false;
  }
}

export function getXhsAutoReplyStatus() {
  return {
    isRunning,
    todayRepliedCount,
    lastResetDate,
  };
}