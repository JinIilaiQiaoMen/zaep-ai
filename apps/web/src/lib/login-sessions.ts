/**
 * 登录会话存储
 * 
 * 使用全局变量存储登录会话状态
 * 生产环境应使用Redis或其他持久化存储
 */

export interface LoginSession {
  id: string;
  platform: string;
  status: "pending" | "scanning" | "success" | "failed" | "expired";
  qrcodeUrl?: string;
  qrcodeExpiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

// 使用全局变量避免在热重载时丢失状态
declare global {
   
  var __loginSessions: Map<string, LoginSession> | undefined;
}

export const getLoginSessions = (): Map<string, LoginSession> => {
  if (!global.__loginSessions) {
    global.__loginSessions = new Map<string, LoginSession>();
  }
  return global.__loginSessions;
};
