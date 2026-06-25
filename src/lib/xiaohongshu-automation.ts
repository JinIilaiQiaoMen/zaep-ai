/**
 * 小红书浏览器自动化服务
 * 使用Playwright实现全自动操作：读取通知、自动回复、自动点赞
 */

import { chromium, Browser, Page, BrowserContext } from 'playwright';

/**
 * 评论通知信息
 */
export interface CommentNotification {
  id: string;
  noteId: string;
  noteTitle: string;
  noteImage?: string;
  commentId: string;
  commentContent: string;
  commentTime: string;
  userId: string;
  userName: string;
  userAvatar?: string;
  isRead: boolean;
  isReplied: boolean;
}

/**
 * 自动化操作结果
 */
export interface AutomationResult {
  success: boolean;
  message: string;
  data?: any;
  error?: string;
}

/**
 * 小红书自动化服务类
 */
export class XiaohongshuAutomation {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private cookies: string;

  constructor(cookies: string) {
    this.cookies = cookies;
  }

  /**
   * 初始化浏览器
   */
  async init(): Promise<void> {
    // 启动浏览器，添加更多反检测参数
    this.browser = await chromium.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-web-security',
        '--disable-features=IsolateOrigins,site-per-process',
        '--disable-blink-features=AutomationControlled',
        '--disable-infobars',
        '--window-size=1920,1080',
        '--start-maximized',
        '--disable-gpu',
        '--disable-software-rasterizer',
      ],
    });

    // 解析Cookie字符串
    const cookieArray = this.parseCookies(this.cookies);

    // 创建浏览器上下文并设置Cookie
    this.context = await this.browser.newContext({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      viewport: { width: 1920, height: 1080 },
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai',
      // 添加更多浏览器特征
      extraHTTPHeaders: {
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Encoding': 'gzip, deflate, br',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1',
      },
    });

    // 添加Cookie
    await this.context.addCookies(cookieArray);

    // 创建页面
    this.page = await this.context.newPage();

    // 隐藏webdriver特征（必须在页面加载前设置）
    await this.page.addInitScript(() => {
      // 隐藏webdriver属性
      Object.defineProperty(navigator, 'webdriver', {
        get: () => undefined,
      });
      
      // 修改plugins长度
      Object.defineProperty(navigator, 'plugins', {
        get: () => [1, 2, 3, 4, 5],
      });
      
      // 修改languages
      Object.defineProperty(navigator, 'languages', {
        get: () => ['zh-CN', 'zh', 'en'],
      });
      
      // 隐藏chrome属性
      // @ts-expect-error
      window.chrome = {
        runtime: {},
      };
      
      // 修改permissions
      const originalQuery = window.navigator.permissions.query;
      window.navigator.permissions.query = (parameters: any) => (
        parameters.name === 'notifications' ?
          Promise.resolve({ state: Notification.permission } as PermissionStatus) :
          originalQuery(parameters)
      );
    });
  }

  /**
   * 解析Cookie字符串为Playwright格式
   */
  private parseCookies(cookieString: string): any[] {
    const cookies: any[] = [];
    
    // 清理Cookie字符串，移除换行符和多余空格
    const cleanCookieString = cookieString
      .replace(/\n/g, '')
      .replace(/\r/g, '')
      .trim();
    
    const pairs = cleanCookieString.split(';').map(s => s.trim()).filter(s => s);
    
    for (const pair of pairs) {
      const equalIndex = pair.indexOf('=');
      if (equalIndex === -1) continue;
      
      const name = pair.substring(0, equalIndex).trim();
      const value = pair.substring(equalIndex + 1).trim();
      
      if (name && value) {
        cookies.push({
          name,
          value,
          domain: '.xiaohongshu.com',
          path: '/',
          secure: true,
          httpOnly: false,
          sameSite: 'Lax' as const,
        });
      }
    }
    
// // console.log(`[XHS] 解析到 ${cookies.length} 个Cookie`);
    return cookies;
  }

  /**
   * 关闭浏览器
   */
  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
      this.context = null;
      this.page = null;
    }
  }

  /**
   * 检查登录状态
   */
  async checkLogin(): Promise<boolean> {
    if (!this.page) throw new Error('浏览器未初始化');

    try {
// // console.log('[XHS] 正在检查登录状态...');
      
      // 访问小红书主页（不是创作者中心，更容易访问）
      await this.page.goto('https://www.xiaohongshu.com/', {
        waitUntil: 'domcontentloaded', // 改用domcontentloaded，更快
        timeout: 20000, // 缩短超时时间
      });

      // 等待页面基本加载
      await this.page.waitForTimeout(2000);

      // 方法1：检查URL是否被重定向到登录页
      const currentUrl = this.page.url();
// // console.log('[XHS] 当前URL:', currentUrl);
      
      if (currentUrl.includes('login') || currentUrl.includes('passport')) {
// // console.log('[XHS] 被重定向到登录页，Cookie无效');
        return false;
      }

      // 方法2：检查是否存在登录按钮（如果存在则未登录）
      const loginBtn = await this.page.$('[class*="login-btn"], .login-btn, button[class*="login"]');
      if (loginBtn) {
        const btnText = await loginBtn.textContent();
        if (btnText?.includes('登录')) {
// // console.log('[XHS] 检测到登录按钮，未登录');
          return false;
        }
      }

      // 方法3：检查是否存在用户头像（登录后会有）
      const userAvatar = await this.page.$('.user-info, .avatar-wrapper, [class*="userAvatar"], [class*="user-avatar"]');
      if (userAvatar) {
// // console.log('[XHS] 检测到用户头像，登录有效');
        return true;
      }

      // 方法4：检查Cookie中是否有登录态的关键Cookie
      const cookies = await this.context?.cookies();
      const hasSession = cookies?.some(c => 
        c.name === 'web_session' || 
        c.name === 'a1' || 
        c.name === 'webId'
      );
      
      if (hasSession) {
// // console.log('[XHS] 检测到登录态Cookie，假设登录有效');
        return true;
      }

      // 默认认为未登录
// // console.log('[XHS] 未检测到明确的登录状态');
      return false;
    } catch (error: any) {
      console.error('[XHS] 检查登录状态失败:', error.message);
      
      // 如果是超时错误，尝试检查Cookie是否存在来判断
      if (error.message?.includes('Timeout') || error.message?.includes('timeout')) {
        const cookies = await this.context?.cookies();
        const hasSession = cookies?.some(c => 
          c.name === 'web_session' || 
          c.name === 'a1'
        );
        if (hasSession) {
// // console.log('[XHS] 页面加载超时，但检测到登录Cookie，假设登录有效');
          return true;
        }
      }
      
      return false;
    }
  }

  /**
   * 获取评论通知列表
   */
  async fetchCommentNotifications(): Promise<CommentNotification[]> {
    if (!this.page) throw new Error('浏览器未初始化');

    const notifications: CommentNotification[] = [];

    try {
// // console.log('[XHS] 正在获取评论通知...');
      
      // 方法1：使用小红书API获取通知
      const apiNotifications = await this.fetchNotificationsViaAPI();
      if (apiNotifications.length > 0) {
        return apiNotifications;
      }
      
      // 方法2：如果API失败，尝试解析页面
// // console.log('[XHS] API获取失败，尝试解析通知页面...');
      
      // 访问通知页面
      await this.page.goto('https://www.xiaohongshu.com/notification', {
        waitUntil: 'domcontentloaded',
        timeout: 20000,
      });

      // 等待页面加载
      await this.page.waitForTimeout(3000);

      // 尝试获取页面上的通知数据
      const pageNotifications = await this.page.evaluate(() => {
        const results: Array<{
          userName: string;
          content: string;
          time: string;
        }> = [];
        
        // 尝试找到每条通知的容器
        const selectors = [
          '.notification-item',
          '[class*="NotificationItem"]',
          '[class*="notice-item"]',
          '[class*="comment-item"]',
          '.message-item',
          '[class*="MessageItem"]',
        ];
        
        let items: NodeListOf<Element> | null = null;
        for (const selector of selectors) {
          const found = document.querySelectorAll(selector);
          if (found.length > 0) {
            items = found;
            break;
          }
        }
        
        // 如果找不到特定容器，尝试通过内容特征提取
        if (!items || items.length === 0) {
          // 查找包含"评论了你的笔记"的元素
          const allElements = document.querySelectorAll('div, section, article, li, a');
          const seenTexts = new Set<string>();
          
          allElements.forEach((el: Element) => {
            const text = el.textContent || '';
            
            // 检查是否包含评论关键字
            if (text.includes('评论了你的笔记') && text.length < 400 && text.length > 10) {
              // 提取用户名（通常在开头）
              let userName = '';
              const match = text.match(/^([^\s]+)\s*评论了你的笔记/);
              if (match) {
                userName = match[1];
              }
              
              // 提取时间 - 支持多种格式
              let time = '';
              const timeMatch = text.match(/(\d+天前|\d+小时前|\d+分钟前|\d{2}-\d{2}|昨天|前天)/);
              if (timeMatch) {
                time = timeMatch[1];
              }
              
              // 提取评论内容
              let content = '';
              
              // 方法1：在时间之后，"回复"之前
              if (time) {
                const timeIndex = text.indexOf(time);
                if (timeIndex > -1) {
                  const afterTime = text.substring(timeIndex + time.length);
                  const replyIndex = afterTime.indexOf('回复');
                  content = replyIndex > -1 ? afterTime.substring(0, replyIndex).trim() : afterTime.trim();
                }
              }
              
              // 方法2：直接提取
              if (!content) {
                const contentMatch = text.match(/评论了你的笔记[^\d]*(\d+[天小时分钟前]+|\d{2}-\d{2})\s*(.+?)(?:\s*回复|\s*取消|$)/);
                if (contentMatch) {
                  content = contentMatch[2]?.trim() || '';
                }
              }
              
              // 清理内容
              content = content.replace(/\s+/g, ' ').trim();
              
              // 过滤异常用户名（包含特殊字符或过长）
              const isValidUserName = userName && 
                userName.length < 20 && 
                !userName.includes('赞和收藏') && 
                !userName.includes('新增关注') &&
                !userName.includes('评论和@');
              
              // 避免重复
              const key = `${userName}-${content}`;
              if (isValidUserName && content && content.length > 0 && content.length < 100 && !seenTexts.has(key)) {
                seenTexts.add(key);
                results.push({ userName, content, time });
              }
            }
          });
        } else {
          // 解析找到的通知项
          items.forEach((item: Element) => {
            const text = item.textContent || '';
            const match = text.match(/^([^\s]+)\s*评论了你的笔记/);
            const userName = match ? match[1] : '';
            
            const timeMatch = text.match(/(\d+天前|\d+小时前|\d+分钟前|\d{2}-\d{2})/);
            const time = timeMatch ? timeMatch[1] : '';
            
            let content = '';
            const timeIndex = text.indexOf(time);
            if (timeIndex > -1) {
              const afterTime = text.substring(timeIndex + time.length);
              const replyIndex = afterTime.indexOf('回复');
              content = replyIndex > -1 ? afterTime.substring(0, replyIndex).trim() : afterTime.trim();
            }
            
            if (userName && content) {
              results.push({ userName, content, time });
            }
          });
        }
        
        return results;
      });
      
      for (const item of pageNotifications) {
        if (item.userName && item.content) {
          notifications.push({
            id: `xhs_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            noteId: '',
            noteTitle: '',
            commentId: '',
            commentContent: item.content,
            commentTime: item.time,
            userId: '',
            userName: item.userName,
            isRead: false,
            isReplied: false,
          });
        }
      }

// // console.log(`[XHS] 通过页面解析获取 ${notifications.length} 条通知`);
      return notifications;
    } catch (error) {
      console.error('[XHS] 获取评论通知失败:', error);
      throw error;
    }
  }

  /**
   * 通过API获取通知
   */
  private async fetchNotificationsViaAPI(): Promise<CommentNotification[]> {
    if (!this.page) return [];

    try {
      // 先访问主页获取必要的cookie和token
      await this.page.goto('https://www.xiaohongshu.com/', {
        waitUntil: 'domcontentloaded',
        timeout: 15000,
      });
      
      await this.page.waitForTimeout(2000);

      // 获取签名所需的参数
      const signData = await this.page.evaluate(() => {
        try {
          // 尝试从小红书页面获取签名参数
          const scripts = document.querySelectorAll('script');
          let xsecToken = '';
          let a1 = '';
          
          // 从cookie中提取
          const cookies = document.cookie.split(';');
          cookies.forEach(c => {
            const [name, value] = c.trim().split('=');
            if (name === 'a1') a1 = value;
            if (name === 'websectiga') xsecToken = value;
          });
          
          return { a1, xsecToken };
        } catch (e) {
          return { a1: '', xsecToken: '' };
        }
      });

      // 调用小红书通知API
      const response = await this.page.evaluate(async () => {
        try {
          const res = await fetch('https://edith.xiaohongshu.com/api/sns/web/v2/notification/system', {
            method: 'GET',
            credentials: 'include',
            headers: {
              'Accept': 'application/json, text/plain, */*',
              'Accept-Language': 'zh-CN,zh;q=0.9',
            },
          });
          return await res.json();
        } catch (e) {
          return null;
        }
      });

      if (response?.data?.notifications) {
        const notifications: CommentNotification[] = [];
        
        for (const item of response.data.notifications) {
          if (item.type === 'comment' || item.type === 'comment_reply') {
            notifications.push({
              id: item.id || `xhs_${Date.now()}`,
              noteId: item.noteId || '',
              noteTitle: item.noteTitle || '',
              commentId: item.commentId || '',
              commentContent: item.content || item.text || '',
              commentTime: item.createTime || item.time || '',
              userId: item.userId || '',
              userName: item.userName || item.nickname || '',
              userAvatar: item.userAvatar || '',
              isRead: item.isRead || false,
              isReplied: item.isReplied || false,
            });
          }
        }
        
// // console.log(`[XHS] 通过API获取 ${notifications.length} 条评论通知`);
        return notifications;
      }

      // 尝试另一个API端点
      const response2 = await this.page.evaluate(async () => {
        try {
          const res = await fetch('https://edith.xiaohongshu.com/api/sns/web/v1/notification/comments', {
            method: 'GET',
            credentials: 'include',
            headers: {
              'Accept': 'application/json, text/plain, */*',
            },
          });
          return await res.json();
        } catch (e) {
          return null;
        }
      });

      if (response2?.data?.comments) {
        const notifications: CommentNotification[] = [];
        
        for (const item of response2.data.comments) {
          notifications.push({
            id: item.id || `xhs_${Date.now()}`,
            noteId: item.noteId || item.targetId || '',
            noteTitle: item.noteTitle || item.targetTitle || '',
            commentId: item.id || '',
            commentContent: item.content || item.text || '',
            commentTime: item.createTime || item.time || '',
            userId: item.userId || item.user?.id || '',
            userName: item.userName || item.user?.nickname || '',
            userAvatar: item.userAvatar || item.user?.avatar || '',
            isRead: item.isRead || false,
            isReplied: false,
          });
        }
        
// // console.log(`[XHS] 通过评论API获取 ${notifications.length} 条评论通知`);
        return notifications;
      }

      return [];
    } catch (error) {
      console.error('[XHS] API获取通知失败:', error);
      return [];
    }
  }

  /**
   * 滚动页面加载更多内容
   */
  private async scrollAndLoadMore(times: number): Promise<void> {
    if (!this.page) return;

    for (let i = 0; i < times; i++) {
      await this.page.evaluate(() => {
        window.scrollTo(0, document.body.scrollHeight);
      });
      await this.page.waitForTimeout(1000);
    }
  }

  /**
   * 解析单个通知项
   */
  private async parseNotificationItem(item: any): Promise<CommentNotification | null> {
    if (!this.page) return null;

    try {
      // 获取通知内容
      const text = await item.textContent() || '';
      const html = await item.innerHTML() || '';
      
      // 尝试提取链接
      const link = await item.$('a');
      let noteId = '';
      if (link) {
        const href = await link.getAttribute('href') || '';
        const match = href.match(/explore\/([^/?]+)/);
        noteId = match ? match[1] : '';
      }

      // 简单解析
      return {
        id: `xhs_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        noteId,
        noteTitle: '',
        commentId: '',
        commentContent: text.trim().substring(0, 200),
        commentTime: '',
        userId: '',
        userName: '',
        isRead: false,
        isReplied: false,
      };
    } catch (e) {
      return null;
    }
  }

  /**
   * 回复评论
   * @param noteId 笔记ID
   * @param commentId 评论ID
   * @param replyContent 回复内容
   */
  async replyToComment(noteId: string, commentId: string, replyContent: string): Promise<AutomationResult> {
    if (!this.page) throw new Error('浏览器未初始化');

    try {
      // 访问笔记页面
      const noteUrl = `https://www.xiaohongshu.com/explore/${noteId}`;
// // console.log(`[XHS] 正在访问笔记页面: ${noteUrl}`);
      
      await this.page.goto(noteUrl, {
        waitUntil: 'networkidle',
        timeout: 30000,
      });

      // 等待页面加载
      await this.page.waitForTimeout(2000);

      // 尝试多种选择器找到评论区域
      const commentSelectors = [
        '[class*="comment"]',
        '.comments-container',
        '.note-comments',
        '[class*="CommentItem"]',
      ];

      let commentSection = null;
      for (const selector of commentSelectors) {
        commentSection = await this.page.$(selector);
        if (commentSection) break;
      }

      if (!commentSection) {
        return {
          success: false,
          message: '未找到评论区域',
        };
      }

      // 滚动到评论区域
      await commentSection.scrollIntoViewIfNeeded();
      await this.page.waitForTimeout(1000);

      // 尝试找到回复按钮并点击
      const replyButtonSelectors = [
        'button:has-text("回复")',
        '[class*="reply"]:not([class*="reply-container"])',
        '.reply-btn',
        '[class*="ReplyButton"]',
      ];

      let replyClicked = false;
      for (const selector of replyButtonSelectors) {
        const replyBtn = await this.page.$(selector);
        if (replyBtn) {
          await replyBtn.click();
          replyClicked = true;
          break;
        }
      }

      if (!replyClicked) {
        return {
          success: false,
          message: '未找到回复按钮',
        };
      }

      await this.page.waitForTimeout(500);

      // 找到输入框并输入回复内容
      const inputSelectors = [
        'textarea[placeholder*="回复"]',
        'textarea[class*="input"]',
        '.reply-input textarea',
        '[class*="ReplyInput"] textarea',
      ];

      let inputFound = false;
      for (const selector of inputSelectors) {
        const input = await this.page.$(selector);
        if (input) {
          await input.fill(replyContent);
          inputFound = true;
          break;
        }
      }

      if (!inputFound) {
        return {
          success: false,
          message: '未找到回复输入框',
        };
      }

      await this.page.waitForTimeout(500);

      // 点击发送按钮
      const sendButtonSelectors = [
        'button:has-text("发送")',
        'button:has-text("提交")',
        '.send-btn',
        '[class*="SendButton"]',
      ];

      let sendClicked = false;
      for (const selector of sendButtonSelectors) {
        const sendBtn = await this.page.$(selector);
        if (sendBtn) {
          await sendBtn.click();
          sendClicked = true;
          break;
        }
      }

      if (!sendClicked) {
        return {
          success: false,
          message: '未找到发送按钮',
        };
      }

      // 等待发送完成
      await this.page.waitForTimeout(2000);

      return {
        success: true,
        message: '回复成功',
        data: { noteId, commentId, replyContent },
      };
    } catch (error: any) {
      console.error('[XHS] 回复评论失败:', error);
      return {
        success: false,
        message: '回复失败',
        error: error.message,
      };
    }
  }

  /**
   * 点赞评论
   * @param noteId 笔记ID
   * @param commentId 评论ID
   */
  async likeComment(noteId: string, commentId: string): Promise<AutomationResult> {
    if (!this.page) throw new Error('浏览器未初始化');

    try {
      // 访问笔记页面
      const noteUrl = `https://www.xiaohongshu.com/explore/${noteId}`;
// // console.log(`[XHS] 正在访问笔记页面进行点赞: ${noteUrl}`);
      
      await this.page.goto(noteUrl, {
        waitUntil: 'networkidle',
        timeout: 30000,
      });

      await this.page.waitForTimeout(2000);

      // 尝试找到点赞按钮
      const likeButtonSelectors = [
        '[class*="like"]:not([class*="liked"])',
        '.like-btn:not(.liked)',
        '[class*="LikeButton"]',
        'button[class*="like"]',
      ];

      for (const selector of likeButtonSelectors) {
        const likeBtn = await this.page.$(selector);
        if (likeBtn) {
          await likeBtn.click();
          await this.page.waitForTimeout(500);
          return {
            success: true,
            message: '点赞成功',
          };
        }
      }

      return {
        success: false,
        message: '未找到点赞按钮或已点赞',
      };
    } catch (error: any) {
      console.error('[XHS] 点赞失败:', error);
      return {
        success: false,
        message: '点赞失败',
        error: error.message,
      };
    }
  }

  /**
   * 点赞笔记
   * @param noteId 笔记ID
   */
  async likeNote(noteId: string): Promise<AutomationResult> {
    if (!this.page) throw new Error('浏览器未初始化');

    try {
      const noteUrl = `https://www.xiaohongshu.com/explore/${noteId}`;
      await this.page.goto(noteUrl, {
        waitUntil: 'networkidle',
        timeout: 30000,
      });

      await this.page.waitForTimeout(2000);

      // 笔记点赞按钮通常在右下角
      const likeBtn = await this.page.$('.like-wrapper, [class*="LikeButton"], .note-action like');
      if (likeBtn) {
        await likeBtn.click();
        await this.page.waitForTimeout(500);
        return {
          success: true,
          message: '笔记点赞成功',
        };
      }

      return {
        success: false,
        message: '未找到笔记点赞按钮',
      };
    } catch (error: any) {
      return {
        success: false,
        message: '笔记点赞失败',
        error: error.message,
      };
    }
  }
}

/**
 * 便捷函数：获取评论通知
 */
export async function fetchXHSComments(cookieString: string): Promise<CommentNotification[]> {
  const automation = new XiaohongshuAutomation(cookieString);
  try {
    await automation.init();
    const isLoggedIn = await automation.checkLogin();
    if (!isLoggedIn) {
      throw new Error('Cookie无效或已过期');
    }
    return await automation.fetchCommentNotifications();
  } finally {
    await automation.close();
  }
}

/**
 * 便捷函数：回复评论
 */
export async function replyXHSComment(
  cookieString: string,
  noteId: string,
  commentId: string,
  replyContent: string
): Promise<AutomationResult> {
  const automation = new XiaohongshuAutomation(cookieString);
  try {
    await automation.init();
    return await automation.replyToComment(noteId, commentId, replyContent);
  } finally {
    await automation.close();
  }
}

/**
 * 便捷函数：点赞评论
 */
export async function likeXHSComment(
  cookieString: string,
  noteId: string,
  commentId: string
): Promise<AutomationResult> {
  const automation = new XiaohongshuAutomation(cookieString);
  try {
    await automation.init();
    return await automation.likeComment(noteId, commentId);
  } finally {
    await automation.close();
  }
}
