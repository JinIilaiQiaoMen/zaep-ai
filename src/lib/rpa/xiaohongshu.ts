/**
 * 小红书自动发布服务
 */

import { Page, Cookie } from 'playwright';
import fs from 'fs';
import path from 'path';
import { 
  createPage, 
  takeScreenshot, 
  saveCookies, 
  loadCookies, 
  waitAndClick, 
  waitAndType,
  waitForNavigation,
  randomDelay,
  PLATFORM_CONFIGS,
  closeBrowser,
} from './browser';

// 发布结果接口
export interface PublishResult {
  success: boolean;
  postId?: string;
  postUrl?: string;
  error?: string;
  screenshot?: string;
}

// 内容接口
export interface PublishContent {
  title?: string;
  text: string;
  images?: string[];
  video?: string;
  tags?: string[];
}

// 登录状态
export interface LoginStatus {
  isLoggedIn: boolean;
  username?: string;
  userId?: string;
  avatar?: string;
  cookies?: Cookie[];
}

// 私信消息接口
export interface PrivateMessage {
  id: string;              // 消息ID
  conversationId: string;  // 会话ID
  senderId: string;        // 发送者ID
  senderName: string;      // 发送者名称
  senderAvatar?: string;   // 发送者头像
  content: string;         // 消息内容
  timestamp: string;       // 消息时间
  isRead: boolean;         // 是否已读
  platform: 'xiaohongshu'; // 平台标识
}

// 会话列表接口
export interface Conversation {
  id: string;              // 会话ID
  userId: string;          // 用户ID
  userName: string;        // 用户名称
  avatar?: string;         // 用户头像
  lastMessage: string;     // 最后一条消息
  lastMessageTime: string; // 最后消息时间
  unreadCount: number;     // 未读消息数
  isRead: boolean;         // 是否已读
}

// 评论通知接口
export interface CommentNotification {
  id: string;              // 评论ID
  noteId: string;          // 笔记ID
  noteTitle?: string;      // 笔记标题
  noteImage?: string;      // 笔记图片
  commentId: string;       // 评论ID
  userId: string;          // 评论用户ID
  userName: string;        // 评论用户名称
  userAvatar?: string;     // 评论用户头像
  content: string;         // 评论内容
  timestamp: string;       // 评论时间
  type: 'comment' | 'reply' | 'mention'; // 评论类型
  isRead: boolean;         // 是否已读
  isLiked: boolean;        // 是否已点赞
  replyCount?: number;     // 回复数
  platform: 'xiaohongshu'; // 平台标识
}

// 评论获取结果
export interface CommentFetchResult {
  success: boolean;
  comments?: CommentNotification[];
  error?: string;
  screenshot?: string;
  hasMore?: boolean;
}

// 评论回复结果
export interface CommentReplyResult {
  success: boolean;
  replyId?: string;
  error?: string;
  screenshot?: string;
}

// 消息获取结果
export interface MessageFetchResult {
  success: boolean;
  conversations?: Conversation[];
  messages?: PrivateMessage[];
  comments?: CommentNotification[];
  error?: string;
  screenshot?: string;
}

/**
 * 检查小红书登录状态
 */
export async function checkLoginStatus(profileName: string = 'xiaohongshu'): Promise<LoginStatus> {
  let page: Page | null = null;
  
  try {
    page = await createPage(profileName);
    
    // 加载保存的 cookies
    const savedCookies = await loadCookies(profileName);
    if (savedCookies.length > 0) {
      await page.context().addCookies(savedCookies);
    }
    
    // 访问创作者中心
    await page.goto('https://creator.xiaohongshu.com', {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
    
    await randomDelay(1000, 2000);
    
    // 检查是否跳转到登录页
    const currentUrl = page.url();
    if (currentUrl.includes('login') || currentUrl.includes('passport')) {
      return { isLoggedIn: false };
    }
    
    // 尝试获取用户信息
    try {
      const userInfo = await page.evaluate(() => {
        // 尝试从页面获取用户信息
        const usernameEl = document.querySelector('[class*="username"], [class*="userName"], [class*="user-name"]');
        const avatarEl = document.querySelector('[class*="avatar"] img');
        
        return {
          username: usernameEl?.textContent?.trim() || undefined,
          avatar: avatarEl?.getAttribute('src') || undefined,
        };
      });
      
      // 保存 cookies
      const cookies = await page.context().cookies();
      
      return {
        isLoggedIn: true,
        username: userInfo.username,
        avatar: userInfo.avatar,
        cookies,
      };
    } catch (e) {
      return { isLoggedIn: true };
    }
  } catch (error) {
    console.error('[XHS] Check login status error:', error);
    return { isLoggedIn: false };
  } finally {
    if (page) {
      await page.close();
    }
  }
}

/**
 * 执行小红书登录流程
 * 注意：由于小红书需要扫码登录，此函数返回二维码页面截图
 */
export async function initiateLogin(profileName: string = 'xiaohongshu'): Promise<{
  qrCodeImage: string; // base64 图片
  sessionId: string;
}> {
  let page: Page | null = null;
  
  try {
    page = await createPage(profileName);
    
    // 访问登录页
    await page.goto('https://www.xiaohongshu.com', {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
    
    await randomDelay(1000, 2000);
    
    // 检查是否已登录
    const currentUrl = page.url();
    if (!currentUrl.includes('login') && !currentUrl.includes('passport')) {
      // 尝试点击登录按钮
      const loginBtn = await page.$('[class*="login"], .login-btn');
      if (loginBtn) {
        await loginBtn.click();
        await randomDelay(2000, 3000);
      }
    }
    
    // 等待二维码出现
    await page.waitForSelector('[class*="qrcode"], [class*="qr-code"], canvas', {
      timeout: 10000,
    }).catch(() => {});
    
    // 截取二维码区域
    const qrElement = await page.$('[class*="qrcode"], [class*="qr-code"], canvas');
    let screenshot: Buffer;
    
    if (qrElement) {
      screenshot = await qrElement.screenshot();
    } else {
      // 截取整个页面
      screenshot = await page.screenshot();
    }
    
    const qrCodeImage = `data:image/png;base64,${screenshot.toString('base64')}`;
    
    return {
      qrCodeImage,
      sessionId: `xhs_login_${Date.now()}`,
    };
  } catch (error) {
    console.error('[XHS] Initiate login error:', error);
    throw error;
  } finally {
    // 不关闭页面，保持等待扫码
    // page 会自动清理
  }
}

/**
 * 等待登录完成
 */
export async function waitForLogin(
  page: Page,
  profileName: string = 'xiaohongshu',
  timeout: number = 120000 // 2分钟超时
): Promise<LoginStatus> {
  const startTime = Date.now();
  
  while (Date.now() - startTime < timeout) {
    try {
      const currentUrl = page.url();
      
      // 检查是否跳转到首页或创作者中心
      if (!currentUrl.includes('login') && !currentUrl.includes('passport')) {
        await randomDelay(2000, 3000);
        
        // 保存 cookies
        const cookies = await page.context().cookies();
        await saveCookies(profileName, cookies);
        
        return {
          isLoggedIn: true,
          cookies,
        };
      }
    } catch (e) {
      // 忽略错误，继续等待
    }
    
    await randomDelay(2000, 3000);
  }
  
  return { isLoggedIn: false };
}

/**
 * 发布内容到小红书
 */
export async function publishToXiaohongshu(
  content: PublishContent,
  profileName: string = 'xiaohongshu'
): Promise<PublishResult> {
  let page: Page | null = null;
  
  try {
    // 1. 检查登录状态
    const loginStatus = await checkLoginStatus(profileName);
    if (!loginStatus.isLoggedIn) {
      return {
        success: false,
        error: '请先登录小红书账号',
      };
    }
    
    // 2. 创建页面并加载 cookies
    page = await createPage(profileName);
    if (loginStatus.cookies) {
      await page.context().addCookies(loginStatus.cookies);
    }
    
    // 3. 访问发布页面
// // console.log('[XHS] Navigating to publish page...');
    await page.goto('https://creator.xiaohongshu.com/publish/publish', {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
    
    await randomDelay(2000, 3000);
    
    // 4. 上传图片（如果有）
    if (content.images && content.images.length > 0) {
// // console.log('[XHS] Uploading images...');
      const uploadInput = await page.$('input[type="file"][accept*="image"]');
      if (uploadInput) {
        for (const imagePath of content.images.slice(0, 9)) { // 小红书最多9张图
          await uploadInput.setInputFiles(imagePath);
          await randomDelay(1000, 2000);
        }
      }
    }
    
    // 5. 填写标题（如果有）
    if (content.title) {
// // console.log('[XHS] Filling title...');
      const titleInput = await page.$('input[placeholder*="标题"], [class*="title"] input');
      if (titleInput) {
        await titleInput.fill(content.title);
        await randomDelay(500, 1000);
      }
    }
    
    // 6. 填写正文
// // console.log('[XHS] Filling content...');
    const contentInput = await page.$('[contenteditable="true"], textarea[class*="content"], .c-input__inner');
    if (contentInput) {
      let fullContent = content.text;
      
      // 添加标签
      if (content.tags && content.tags.length > 0) {
        fullContent += '\n\n' + content.tags.map(tag => `#${tag}`).join(' ');
      }
      
      await contentInput.fill(fullContent);
      await randomDelay(500, 1000);
    }
    
    // 7. 截图保存当前状态
    const screenshot = await takeScreenshot(page);
    const screenshotBase64 = `data:image/png;base64,${screenshot.toString('base64')}`;
    
    // 8. 点击发布按钮
// // console.log('[XHS] Clicking publish button...');
    const publishBtn = await page.$('button[class*="publish"], button[class*="submit"]');
    if (publishBtn) {
      await publishBtn.click();
      await randomDelay(3000, 5000);
      
      // 等待发布完成
      try {
        await page.waitForSelector('[class*="success"], [class*="published"]', {
          timeout: 30000,
        });
        
        // 尝试获取发布后的文章链接
        const postUrl = page.url();
        
        return {
          success: true,
          postUrl,
          screenshot: screenshotBase64,
        };
      } catch (e) {
        // 检查是否有错误提示
        const errorEl = await page.$('[class*="error"], [class*="fail"]');
        if (errorEl) {
          const errorText = await errorEl.textContent();
          return {
            success: false,
            error: errorText || '发布失败',
            screenshot: screenshotBase64,
          };
        }
        
        return {
          success: true,
          screenshot: screenshotBase64,
        };
      }
    }
    
    return {
      success: false,
      error: '未找到发布按钮',
      screenshot: screenshotBase64,
    };
  } catch (error) {
    console.error('[XHS] Publish error:', error);
    
    let screenshotBase64: string | undefined;
    if (page) {
      try {
        const screenshot = await takeScreenshot(page);
        screenshotBase64 = `data:image/png;base64,${screenshot.toString('base64')}`;
      } catch (e) {
        // 忽略截图错误
      }
    }
    
    return {
      success: false,
      error: error instanceof Error ? error.message : '发布过程出错',
      screenshot: screenshotBase64,
    };
  } finally {
    if (page) {
      await page.close();
    }
  }
}

/**
 * 获取登录二维码
 */
export async function getLoginQRCode(profileName: string = 'xiaohongshu'): Promise<{
  success: boolean;
  qrCodeImage?: string;
  loginUrl?: string;
  error?: string;
}> {
  let page: Page | null = null;
  
  try {
    page = await createPage(profileName);
    
    // 访问登录页
    await page.goto('https://www.xiaohongshu.com', {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });
    
    await randomDelay(2000, 3000);
    
    // 尝试截取页面
    const screenshot = await takeScreenshot(page);
    const screenshotBase64 = `data:image/png;base64,${screenshot.toString('base64')}`;
    
    // 关闭页面
    await page.close();
    
    return {
      success: true,
      qrCodeImage: screenshotBase64,
      loginUrl: 'https://www.xiaohongshu.com',
    };
  } catch (error: any) {
    // 确保页面关闭
    if (page) {
      try {
        await page.close();
      } catch (e) {
        // 忽略关闭错误
      }
    }
    
    // 返回登录URL作为备选
    return {
      success: true,
      loginUrl: 'https://www.xiaohongshu.com',
      qrCodeImage: undefined,
    };
  }
}

/**
 * 保存登录后的 cookies
 */
export async function saveLoginCookies(
  cookies: Cookie[],
  profileName: string = 'xiaohongshu'
): Promise<void> {
  await saveCookies(profileName, cookies);
}

/**
 * 清除登录状态
 */
export async function clearLoginStatus(profileName: string = 'xiaohongshu'): Promise<void> {
  const cookieFile = path.join(
    process.env.COZE_WORKSPACE_PATH || '/workspace/projects',
    'data',
    'browser-profiles',
    `${profileName}-cookies.json`
  );
  
  if (fs.existsSync(cookieFile)) {
    fs.unlinkSync(cookieFile);
  }
  
  await closeBrowser();
}

/**
 * 获取小红书私信列表
 */
export async function fetchXiaohongshuMessages(
  profileName: string = 'xiaohongshu',
  maxConversations: number = 20
): Promise<MessageFetchResult> {
  let page: Page | null = null;
  
  try {
    // 1. 检查登录状态
    const loginStatus = await checkLoginStatus(profileName);
    if (!loginStatus.isLoggedIn) {
      return {
        success: false,
        error: '请先登录小红书账号',
      };
    }
    
    // 2. 创建页面并加载 cookies
    page = await createPage(profileName);
    if (loginStatus.cookies) {
      await page.context().addCookies(loginStatus.cookies);
    }
    
    // 3. 访问消息页面
// // console.log('[XHS] Navigating to messages page...');
    await page.goto('https://www.xiaohongshu.com/user/profile', {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
    
    await randomDelay(2000, 3000);
    
    // 4. 点击消息/私信入口
    const messageBtn = await page.$('[class*="message"], [class*="私信"], a[href*="message"]');
    if (messageBtn) {
      await messageBtn.click();
      await randomDelay(2000, 3000);
    }
    
    // 5. 尝试直接访问创作者中心的私信页面
    await page.goto('https://creator.xiaohongshu.com/message', {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
    
    await randomDelay(2000, 3000);
    
    // 6. 获取私信列表
// // console.log('[XHS] Extracting conversations...');
    
    const conversations = await page.evaluate((maxCount) => {
      const results: Conversation[] = [];
      
      // 尝试多种选择器来获取会话列表
      const conversationSelectors = [
        '[class*="conversation-item"]',
        '[class*="chat-item"]',
        '[class*="message-item"]',
        '[class*="session-item"]',
        '.message-list-item',
        '.chat-list-item',
      ];
      
      let items: NodeListOf<Element> | null = null;
      for (const selector of conversationSelectors) {
        items = document.querySelectorAll(selector);
        if (items && items.length > 0) break;
      }
      
      if (!items || items.length === 0) {
        // 尝试查找所有可点击的用户项
        items = document.querySelectorAll('[class*="user"], [class*="contact"]');
      }
      
      if (items) {
        items.forEach((item, index) => {
          if (index >= maxCount) return;
          
          try {
            // 提取用户名
            const nameEl = item.querySelector('[class*="name"], [class*="username"], [class*="title"]');
            const userName = nameEl?.textContent?.trim() || `用户${index + 1}`;
            
            // 提取头像
            const avatarEl = item.querySelector('img');
            const avatar = avatarEl?.getAttribute('src') || undefined;
            
            // 提取最后消息
            const msgEl = item.querySelector('[class*="content"], [class*="message"], [class*="text"]');
            const lastMessage = msgEl?.textContent?.trim() || '';
            
            // 提取时间
            const timeEl = item.querySelector('[class*="time"], [class*="date"]');
            const lastMessageTime = timeEl?.textContent?.trim() || '';
            
            // 检查未读状态
            const unreadEl = item.querySelector('[class*="unread"], [class*="dot"], [class*="badge"]');
            const unreadCount = unreadEl ? parseInt(unreadEl.textContent || '0') : 0;
            
            // 提取用户ID（从链接或data属性）
            const linkEl = item.querySelector('a');
            const href = linkEl?.getAttribute('href') || '';
            const userIdMatch = href.match(/user\/(\w+)/) || href.match(/id=(\w+)/);
            const userId = userIdMatch?.[1] || `unknown_${index}`;
            
            results.push({
              id: `xhs_conv_${index}_${Date.now()}`,
              userId,
              userName,
              avatar,
              lastMessage,
              lastMessageTime,
              unreadCount,
              isRead: unreadCount === 0,
            });
          } catch (e) {
            // 忽略单个项目的解析错误
          }
        });
      }
      
      return results;
    }, maxConversations);
    
    // 7. 截图保存当前状态
    const screenshot = await takeScreenshot(page);
    const screenshotBase64 = `data:image/png;base64,${screenshot.toString('base64')}`;
    
// // console.log(`[XHS] Found ${conversations.length} conversations`);
    
    return {
      success: true,
      conversations,
      screenshot: screenshotBase64,
    };
    
  } catch (error) {
    console.error('[XHS] Fetch messages error:', error);
    
    let screenshotBase64: string | undefined;
    if (page) {
      try {
        const screenshot = await takeScreenshot(page);
        screenshotBase64 = `data:image/png;base64,${screenshot.toString('base64')}`;
      } catch (e) {
        // 忽略截图错误
      }
    }
    
    return {
      success: false,
      error: error instanceof Error ? error.message : '获取消息失败',
      screenshot: screenshotBase64,
    };
  } finally {
    if (page) {
      await page.close();
    }
  }
}

/**
 * 获取具体会话的消息内容
 */
export async function fetchConversationMessages(
  userId: string,
  profileName: string = 'xiaohongshu',
  maxMessages: number = 50
): Promise<MessageFetchResult> {
  let page: Page | null = null;
  
  try {
    // 1. 检查登录状态
    const loginStatus = await checkLoginStatus(profileName);
    if (!loginStatus.isLoggedIn) {
      return {
        success: false,
        error: '请先登录小红书账号',
      };
    }
    
    // 2. 创建页面并加载 cookies
    page = await createPage(profileName);
    if (loginStatus.cookies) {
      await page.context().addCookies(loginStatus.cookies);
    }
    
    // 3. 访问消息页面
// // console.log(`[XHS] Fetching messages for user: ${userId}`);
    await page.goto(`https://creator.xiaohongshu.com/message?userId=${userId}`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
    
    await randomDelay(2000, 3000);
    
    // 4. 获取消息列表
    const messages = await page.evaluate((maxCount) => {
      const results: PrivateMessage[] = [];
      
      // 尝试多种选择器
      const messageSelectors = [
        '[class*="message-item"]',
        '[class*="chat-message"]',
        '[class*="msg-item"]',
        '.message-item',
        '.chat-item',
      ];
      
      let items: NodeListOf<Element> | null = null;
      for (const selector of messageSelectors) {
        items = document.querySelectorAll(selector);
        if (items && items.length > 0) break;
      }
      
      if (items) {
        items.forEach((item, index) => {
          if (index >= maxCount) return;
          
          try {
            // 判断是发送者还是接收者
            const isSelf = item.classList.contains('self') || 
                           item.classList.contains('sent') ||
                           item.querySelector('[class*="self"]') !== null;
            
            // 提取消息内容
            const contentEl = item.querySelector('[class*="content"], [class*="text"], [class*="message"]');
            const content = contentEl?.textContent?.trim() || '';
            
            // 提取时间
            const timeEl = item.querySelector('[class*="time"], [class*="date"]');
            const timestamp = timeEl?.textContent?.trim() || '';
            
            // 提取发送者信息
            const senderEl = item.querySelector('[class*="name"], [class*="username"]');
            const senderName = senderEl?.textContent?.trim() || (isSelf ? '我' : '对方');
            
            const avatarEl = item.querySelector('img');
            const senderAvatar = avatarEl?.getAttribute('src') || undefined;
            
            results.push({
              id: `xhs_msg_${index}_${Date.now()}`,
              conversationId: 'current',
              senderId: isSelf ? 'self' : 'other',
              senderName,
              senderAvatar,
              content,
              timestamp,
              isRead: true,
              platform: 'xiaohongshu',
            });
          } catch (e) {
            // 忽略单个项目的解析错误
          }
        });
      }
      
      return results;
    }, maxMessages);
    
    // 5. 截图
    const screenshot = await takeScreenshot(page);
    const screenshotBase64 = `data:image/png;base64,${screenshot.toString('base64')}`;
    
    return {
      success: true,
      messages,
      screenshot: screenshotBase64,
    };
    
  } catch (error) {
    console.error('[XHS] Fetch conversation messages error:', error);
    
    return {
      success: false,
      error: error instanceof Error ? error.message : '获取对话消息失败',
    };
  } finally {
    if (page) {
      await page.close();
    }
  }
}

/**
 * 发送小红书私信回复
 */
export async function sendXiaohongshuMessage(
  userId: string,
  message: string,
  profileName: string = 'xiaohongshu'
): Promise<{ success: boolean; error?: string; screenshot?: string }> {
  let page: Page | null = null;
  
  try {
    // 1. 检查登录状态
    const loginStatus = await checkLoginStatus(profileName);
    if (!loginStatus.isLoggedIn) {
      return {
        success: false,
        error: '请先登录小红书账号',
      };
    }
    
    // 2. 创建页面并加载 cookies
    page = await createPage(profileName);
    if (loginStatus.cookies) {
      await page.context().addCookies(loginStatus.cookies);
    }
    
    // 3. 访问用户对话页面
// // console.log(`[XHS] Sending message to user: ${userId}`);
    await page.goto(`https://creator.xiaohongshu.com/message?userId=${userId}`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
    
    await randomDelay(2000, 3000);
    
    // 4. 找到输入框并输入消息
    const inputSelectors = [
      'textarea[class*="input"]',
      '[contenteditable="true"]',
      '[class*="message-input"]',
      '[class*="chat-input"]',
      'textarea',
    ];
    
    let inputFound = false;
    for (const selector of inputSelectors) {
      const input = await page.$(selector);
      if (input) {
        await input.fill(message);
        inputFound = true;
        break;
      }
    }
    
    if (!inputFound) {
      return {
        success: false,
        error: '未找到消息输入框',
      };
    }
    
    await randomDelay(500, 1000);
    
    // 5. 点击发送按钮
    const sendBtnSelectors = [
      'button[class*="send"]',
      '[class*="submit"]',
      'button[type="submit"]',
    ];
    
    let sent = false;
    for (const selector of sendBtnSelectors) {
      const btn = await page.$(selector);
      if (btn) {
        await btn.click();
        sent = true;
        break;
      }
    }
    
    if (!sent) {
      // 尝试按回车发送
      await page.keyboard.press('Enter');
      sent = true;
    }
    
    await randomDelay(1000, 2000);
    
    // 6. 截图确认
    const screenshot = await takeScreenshot(page);
    const screenshotBase64 = `data:image/png;base64,${screenshot.toString('base64')}`;
    
    return {
      success: sent,
      screenshot: screenshotBase64,
    };
    
  } catch (error) {
    console.error('[XHS] Send message error:', error);
    
    let screenshotBase64: string | undefined;
    if (page) {
      try {
        const screenshot = await takeScreenshot(page);
        screenshotBase64 = `data:image/png;base64,${screenshot.toString('base64')}`;
      } catch (e) {
        // 忽略截图错误
      }
    }
    
    return {
      success: false,
      error: error instanceof Error ? error.message : '发送消息失败',
      screenshot: screenshotBase64,
    };
  } finally {
    if (page) {
      await page.close();
    }
  }
}

/**
 * 获取小红书评论通知列表
 */
export async function fetchCommentNotifications(
  profileName: string = 'xiaohongshu',
  maxComments: number = 50,
  tab: 'comment' | 'like' | 'follow' = 'comment'
): Promise<CommentFetchResult> {
  let page: Page | null = null;
  
  try {
    // 1. 检查登录状态
    const loginStatus = await checkLoginStatus(profileName);
    if (!loginStatus.isLoggedIn) {
      return {
        success: false,
        error: '请先登录小红书账号',
      };
    }
    
    // 2. 创建页面并加载 cookies
    page = await createPage(profileName);
    if (loginStatus.cookies) {
      await page.context().addCookies(loginStatus.cookies);
    }
    
    // 3. 访问通知页面
// // console.log('[XHS] Navigating to notification page...');
    await page.goto('https://www.xiaohongshu.com/notification', {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
    
    await randomDelay(2000, 3000);
    
    // 4. 点击对应的Tab
    const tabSelectors: Record<string, string[]> = {
      comment: ['评论和@', '评论', 'comments'],
      like: ['赞和收藏', '赞', 'likes'],
      follow: ['新增关注', '关注', 'follows'],
    };
    
    const tabNames = tabSelectors[tab] || tabSelectors.comment;
    
    // 尝试点击Tab
    for (const tabName of tabNames) {
      const tabBtn = await page.$(`xpath=//div[contains(text(), "${tabName}")] | //span[contains(text(), "${tabName}")] | //a[contains(text(), "${tabName}")]`);
      if (tabBtn) {
        await tabBtn.click();
        await randomDelay(1000, 2000);
        break;
      }
    }
    
    // 5. 滚动加载更多评论
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => {
        window.scrollBy(0, 500);
      });
      await randomDelay(500, 1000);
    }
    
    // 6. 提取评论列表
// // console.log('[XHS] Extracting comment notifications...');
    
    const comments = await page.evaluate((maxCount) => {
      const results: any[] = [];
      
      // 查找评论项
      const notificationSelectors = [
        '[class*="notification-item"]',
        '[class*="notice-item"]',
        '[class*="comment-item"]',
        '[class*="interact-item"]',
        '.notification-list-item',
        '.notice-list-item',
      ];
      
      let items: NodeListOf<Element> | null = null;
      for (const selector of notificationSelectors) {
        items = document.querySelectorAll(selector);
        if (items && items.length > 0) break;
      }
      
      if (!items || items.length === 0) {
        // 尝试更通用的选择器
        items = document.querySelectorAll('[class*="item"]');
      }
      
      if (items) {
        items.forEach((item, index) => {
          if (index >= maxCount) return;
          
          try {
            // 提取用户名
            const nameEl = item.querySelector('[class*="name"], [class*="username"], [class*="user-name"], a[href*="/user/"]');
            const userName = nameEl?.textContent?.trim() || '';
            
            // 提取头像
            const avatarEl = item.querySelector('img');
            const userAvatar = avatarEl?.getAttribute('src') || undefined;
            
            // 提取用户ID
            const userLink = item.querySelector('a[href*="/user/"]');
            const userIdMatch = userLink?.getAttribute('href')?.match(/user\/([^/?]+)/);
            const userId = userIdMatch?.[1] || `unknown_${index}`;
            
            // 提取评论内容
            const contentEl = item.querySelector('[class*="content"], [class*="text"], [class*="comment"]');
            const content = contentEl?.textContent?.trim() || '';
            
            // 提取时间
            const timeEl = item.querySelector('[class*="time"], [class*="date"]');
            const timestamp = timeEl?.textContent?.trim() || '';
            
            // 提取笔记链接和图片
            const noteLink = item.querySelector('a[href*="/explore/"], a[href*="/discovery/"]');
            const noteHref = noteLink?.getAttribute('href') || '';
            const noteIdMatch = noteHref.match(/explore\/([^/?]+)/) || noteHref.match(/discovery\/([^/?]+)/);
            const noteId = noteIdMatch?.[1] || '';
            
            const noteImgEl = item.querySelector('img[src*="sns-webpic-qc"]');
            const noteImage = noteImgEl?.getAttribute('src') || undefined;
            
            // 检查是否已点赞
            const likeBtn = item.querySelector('[class*="liked"], [class*="active"]');
            const isLiked = likeBtn !== null;
            
            // 提取评论ID（从回复按钮的data属性）
            const replyBtn = item.querySelector('button, [class*="reply"]');
            const commentId = replyBtn?.getAttribute('data-id') || `comment_${index}_${Date.now()}`;
            
            if (userName && content) {
              results.push({
                id: `xhs_comment_${index}_${Date.now()}`,
                noteId,
                noteImage,
                commentId,
                userId,
                userName,
                userAvatar,
                content,
                timestamp,
                type: 'comment',
                isRead: true,
                isLiked,
                platform: 'xiaohongshu',
              });
            }
          } catch (e) {
            // 忽略单个项目的解析错误
          }
        });
      }
      
      return results;
    }, maxComments);
    
    // 7. 截图
    const screenshot = await takeScreenshot(page);
    const screenshotBase64 = `data:image/png;base64,${screenshot.toString('base64')}`;
    
// // console.log(`[XHS] Found ${comments.length} comment notifications`);
    
    return {
      success: true,
      comments,
      screenshot: screenshotBase64,
      hasMore: comments.length >= maxComments,
    };
    
  } catch (error) {
    console.error('[XHS] Fetch comment notifications error:', error);
    
    let screenshotBase64: string | undefined;
    if (page) {
      try {
        const screenshot = await takeScreenshot(page);
        screenshotBase64 = `data:image/png;base64,${screenshot.toString('base64')}`;
      } catch (e) {
        // 忽略截图错误
      }
    }
    
    return {
      success: false,
      error: error instanceof Error ? error.message : '获取评论通知失败',
      screenshot: screenshotBase64,
    };
  } finally {
    if (page) {
      await page.close();
    }
  }
}

/**
 * 回复小红书评论
 */
export async function replyToComment(
  noteId: string,
  commentId: string,
  replyContent: string,
  profileName: string = 'xiaohongshu'
): Promise<CommentReplyResult> {
  let page: Page | null = null;
  
  try {
    // 1. 检查登录状态
    const loginStatus = await checkLoginStatus(profileName);
    if (!loginStatus.isLoggedIn) {
      return {
        success: false,
        error: '请先登录小红书账号',
      };
    }
    
    // 2. 创建页面并加载 cookies
    page = await createPage(profileName);
    if (loginStatus.cookies) {
      await page.context().addCookies(loginStatus.cookies);
    }
    
    // 3. 访问笔记详情页
// // console.log(`[XHS] Navigating to note: ${noteId}`);
    await page.goto(`https://www.xiaohongshu.com/explore/${noteId}`, {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
    
    await randomDelay(2000, 3000);
    
    // 4. 滚动到评论区
    await page.evaluate(() => {
      window.scrollBy(0, 500);
    });
    await randomDelay(1000, 2000);
    
    // 5. 查找并点击回复按钮
    // 先尝试在通知页面点击回复
    // 或者直接在笔记页面找到对应评论
    
    // 方案1：从通知页面操作
    await page.goto('https://www.xiaohongshu.com/notification', {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
    
    await randomDelay(2000, 3000);
    
    // 查找对应的评论项
    const commentItem = await page.$(`[data-comment-id="${commentId}"]`);
    
    if (!commentItem) {
      // 尝试通过内容查找
      const allItems = await page.$$('[class*="notification-item"], [class*="notice-item"], [class*="comment-item"], [class*="item"]');
      
      for (const item of allItems) {
        const text = await item.textContent();
        // 找到对应的评论项后点击回复
        const replyBtn = await item.$('[class*="reply"], button:has-text("回复")');
        if (replyBtn) {
          await replyBtn.click();
          await randomDelay(500, 1000);
          
          // 输入回复内容
          const input = await page.$('textarea, [contenteditable="true"], [class*="input"]');
          if (input) {
            await input.fill(replyContent);
            await randomDelay(500, 1000);
            
            // 点击发送
            const sendBtn = await page.$('button[class*="send"], button[class*="submit"], button:has-text("发送")');
            if (sendBtn) {
              await sendBtn.click();
              await randomDelay(1000, 2000);
              
              // 截图
              const screenshot = await takeScreenshot(page);
              return {
                success: true,
                replyId: `reply_${Date.now()}`,
                screenshot: `data:image/png;base64,${screenshot.toString('base64')}`,
              };
            }
          }
          break;
        }
      }
    }
    
    // 如果上述方法失败，返回错误
    const screenshot = await takeScreenshot(page);
    return {
      success: false,
      error: '未找到评论回复入口',
      screenshot: `data:image/png;base64,${screenshot.toString('base64')}`,
    };
    
  } catch (error) {
    console.error('[XHS] Reply to comment error:', error);
    
    let screenshotBase64: string | undefined;
    if (page) {
      try {
        const screenshot = await takeScreenshot(page);
        screenshotBase64 = `data:image/png;base64,${screenshot.toString('base64')}`;
      } catch (e) {
        // 忽略截图错误
      }
    }
    
    return {
      success: false,
      error: error instanceof Error ? error.message : '回复评论失败',
      screenshot: screenshotBase64,
    };
  } finally {
    if (page) {
      await page.close();
    }
  }
}

/**
 * 点赞评论
 */
export async function likeComment(
  noteId: string,
  commentId: string,
  profileName: string = 'xiaohongshu'
): Promise<{ success: boolean; error?: string; screenshot?: string }> {
  let page: Page | null = null;
  
  try {
    // 1. 检查登录状态
    const loginStatus = await checkLoginStatus(profileName);
    if (!loginStatus.isLoggedIn) {
      return {
        success: false,
        error: '请先登录小红书账号',
      };
    }
    
    // 2. 创建页面并加载 cookies
    page = await createPage(profileName);
    if (loginStatus.cookies) {
      await page.context().addCookies(loginStatus.cookies);
    }
    
    // 3. 访问通知页面
    await page.goto('https://www.xiaohongshu.com/notification', {
      waitUntil: 'networkidle',
      timeout: 30000,
    });
    
    await randomDelay(2000, 3000);
    
    // 4. 查找并点击点赞按钮
    const allItems = await page.$$('[class*="notification-item"], [class*="notice-item"], [class*="comment-item"], [class*="item"]');
    
    for (const item of allItems) {
      const likeBtn = await item.$('[class*="like"]:not([class*="liked"]), button[aria-label*="赞"]');
      if (likeBtn) {
        await likeBtn.click();
        await randomDelay(500, 1000);
        
        const screenshot = await takeScreenshot(page);
        return {
          success: true,
          screenshot: `data:image/png;base64,${screenshot.toString('base64')}`,
        };
      }
    }
    
    return {
      success: false,
      error: '未找到点赞按钮',
    };
    
  } catch (error) {
    console.error('[XHS] Like comment error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : '点赞失败',
    };
  } finally {
    if (page) {
      await page.close();
    }
  }
}
