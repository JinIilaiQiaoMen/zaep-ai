"use client";

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { logger } from "@/lib/logger";
import { apiGet, apiPost, ApiResponse } from "@/lib/api-client";
import { useChatStore } from "@/stores/chatStore";

// ============================================
// 类型定义
// ============================================

export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  permissions: string[];
  avatar?: string;
}

export interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}

export interface AuthContextType extends AuthState {
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  refreshToken: () => Promise<boolean>;
  hasPermission: (permission: string) => boolean;
  hasRole: (roles: string[]) => boolean;
}

// ============================================
// Context 创建
// ============================================

const AuthContext = createContext<AuthContextType | null>(null);

// ============================================
// Provider 组件
// ============================================

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 令牌存放于 HttpOnly Cookie（不落 localStorage），此处仅缓存非敏感用户信息。
  // 挂载时始终以服务端会话为准：Cookie 决定是否已登录，localStorage 只作离线回退展示。
  useEffect(() => {
    let cancelled = false;
    apiGet<User>("/auth")
      .then((res) => {
        if (cancelled) return;
        if (res.success && res.data) {
          const currentUser = res.data as unknown as User;
          setUser(currentUser);
          localStorage.setItem("user", JSON.stringify(res.data));
          // 刷新后恢复会话缓存归属，供对话页判断缓存属于哪个账号
          useChatStore.getState().setActiveUserId(currentUser.id);
        } else {
          // 会话无效：清理本地缓存，视为未登录
          localStorage.removeItem("user");
          useChatStore.getState().setActiveUserId(null);
          setUser(null);
        }
      })
      .catch(() => {
        // 网络异常：保留本地缓存（若有），避免离线/抖动时被误登出
        const storedUser = localStorage.getItem("user");
        if (storedUser) {
          try {
            setUser(JSON.parse(storedUser));
          } catch {
            localStorage.removeItem("user");
          }
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // 登录函数
  const login = useCallback(async (email: string, password: string): Promise<boolean> => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await apiPost<{ user: User }>("/auth", {
        action: "login",
        email,
        password,
      });

      if (!response.success) {
        setError(typeof response.error === "string" ? response.error : "登录失败");
        setIsLoading(false);
        return false;
      }

      const userData = response.data!.user;

      // 仅缓存用户展示信息；访问/刷新令牌由服务端写入 HttpOnly Cookie
      localStorage.setItem("user", JSON.stringify(userData));

      // 绑定会话缓存归属：账号变化时会丢弃上一个账号的本地会话
      useChatStore.getState().setActiveUserId(userData.id);

      setUser(userData);
      setIsLoading(false);
      return true;
    } catch {
      setError("登录失败，请检查网络连接");
      setIsLoading(false);
      return false;
    }
  }, []);

  // 登出函数
  const logout = useCallback(() => {
    // 清除服务端 HttpOnly Cookie（忽略失败，本地状态照常清理）
    void apiPost("/auth", { action: "logout" }).catch(() => undefined);

    localStorage.removeItem("user");
    // 清空会话缓存，避免下一位登录者看到上一位账号的对话
    useChatStore.getState().setActiveUserId(null);
    setUser(null);
  }, []);

  // 刷新令牌（Cookie 模式，无需前端携带 refreshToken）
  const refreshToken = useCallback(async (): Promise<boolean> => {
    try {
      const response = await apiPost<{ user: User }>("/auth", { action: "refresh" });

      if (!response.success) {
        logout();
        return false;
      }

      const userData = response.data!.user;
      localStorage.setItem("user", JSON.stringify(userData));
      setUser(userData);
      return true;
    } catch {
      logout();
      return false;
    }
  }, [logout]);

  // 权限检查
  const hasPermission = useCallback((permission: string): boolean => {
    if (!user) return false;
    if (user.permissions.includes("*")) return true;
    return user.permissions.includes(permission);
  }, [user]);

  // 角色检查
  const hasRole = useCallback((roles: string[]): boolean => {
    if (!user) return false;
    return roles.includes(user.role);
  }, [user]);

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    error,
    login,
    logout,
    refreshToken,
    hasPermission,
    hasRole,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// ============================================
// Hook
// ============================================

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

// ============================================
// 登录状态守卫组件
// ============================================

interface ProtectedRouteProps {
  children: ReactNode;
  redirectTo?: string;
  requiredRole?: string;
  requiredPermission?: string;
}

export function ProtectedRoute({
  children,
  redirectTo = "/login",
  requiredRole,
  requiredPermission,
}: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, hasRole, hasPermission, user } = useAuth();
  const router = useRouter();

  // 加载中显示加载状态
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-muted-foreground">加载中...</div>
      </div>
    );
  }

  // 未登录重定向到登录页（使用 router 而非 window.location 避免整页刷新）
  if (!isAuthenticated) {
    // 使用 useEffect 在渲染后执行导航，避免渲染期间的副作用警告
    if (typeof window !== "undefined") {
      router.push(redirectTo);
    }
    return null;
  }

  // 角色检查
  if (requiredRole && !hasRole([requiredRole])) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-medium">权限不足</h1>
          <p className="mt-2 text-muted-foreground">
            您需要 {requiredRole} 角色才能访问此页面
          </p>
        </div>
      </div>
    );
  }

  // 权限检查
  if (requiredPermission && !hasPermission(requiredPermission)) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-medium">权限不足</h1>
          <p className="mt-2 text-muted-foreground">
            您需要 {requiredPermission} 权限才能访问此页面
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

// ============================================
// 公共路由（未登录可访问）
// ============================================

interface PublicRouteProps {
  children: ReactNode;
  redirectTo?: string;
  onlyGuest?: boolean;
}

export function PublicRoute({
  children,
  redirectTo = "/",
  onlyGuest = false,
}: PublicRouteProps) {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-muted-foreground">加载中...</div>
      </div>
    );
  }

  // 如果是仅访客访问的页面，已登录用户重定向（使用 router 避免整页刷新）
  if (onlyGuest && isAuthenticated) {
    if (typeof window !== "undefined") {
      router.push(redirectTo);
    }
    return null;
  }

  return <>{children}</>;
}

// ============================================
// 权限要求组件
// ============================================

interface RequirePermissionProps {
  permission: string;
  children: ReactNode;
  fallback?: ReactNode;
}

export function RequirePermission({
  permission,
  children,
  fallback,
}: RequirePermissionProps) {
  const { hasPermission } = useAuth();

  if (!hasPermission(permission)) {
    return fallback || (
      <div className="flex items-center justify-center h-16 text-muted-foreground">
        权限不足
      </div>
    );
  }

  return <>{children}</>;
}

interface RequireRoleProps {
  roles: string[];
  children: ReactNode;
  fallback?: ReactNode;
}

export function RequireRole({ roles, children, fallback }: RequireRoleProps) {
  const { hasRole } = useAuth();

  if (!hasRole(roles)) {
    return fallback || (
      <div className="flex items-center justify-center h-16 text-muted-foreground">
        角色不匹配
      </div>
    );
  }

  return <>{children}</>;
}
