"use client";

import { useState, useEffect, useCallback, ReactNode } from "react";
import {
  Loader2,
  AlertCircle,
  RefreshCw,
  FileQuestion,
  Wifi,
  Clock,
  Lock,
  ArrowLeft,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { isForbiddenError } from "@/lib/forbidden";

// ============================================
// 类型定义
// ============================================

export type PageStatus = "loading" | "loaded" | "error" | "empty" | "forbidden";

export interface PageError {
  code?: string;
  message: string;
  details?: string;
  type?: "network" | "timeout" | "server" | "validation" | "auth" | "forbidden" | "unknown";
  /** RBAC 场景下服务端声明所需的权限，如 "workflow:write" */
  required?: string;
}

export interface PageStateProps {
  status: PageStatus;
  error?: PageError;
  loadingText?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: {
    label: string;
    onClick: () => void;
  };
  /** 无权限场景：被拒绝的资源（一般是接口路径） */
  forbiddenResource?: string;
  forbiddenAction?: {
    label: string;
    onClick: () => void;
  };
  onRetry?: () => void;
  className?: string;
  children: ReactNode;
}

// ============================================
// 无权限状态组件（可单独使用）
// ============================================

export interface NoPermissionProps {
  /** 被拒绝的资源，通常是接口路径 */
  resource?: string;
  message?: string;
  /** 所需权限，如 "workflow:write" */
  required?: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
}

/**
 * 无权限（403）提示组件
 * 用于替代 403 之后的空白页 / 无限 loading
 */
export function NoPermission({
  resource,
  message = "无权限访问该资源",
  required,
  action,
  className,
}: NoPermissionProps) {
  const goBack = useCallback(() => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
    }
  }, []);

  return (
    <div
      data-testid="no-permission"
      className={cn("flex min-h-[400px] items-center justify-center", className)}
    >
      <div className="flex flex-col items-center gap-4 text-center max-w-md">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-50 dark:bg-amber-950/30">
          <Lock className="h-10 w-10 text-amber-500" />
        </div>
        <div>
          <h3 className="text-lg font-medium text-foreground">{message}</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            当前账号没有访问该资源的权限，请联系管理员开通后再试。
          </p>
          {required && (
            <p className="mt-2 text-xs text-muted-foreground">
              所需权限：<code className="rounded bg-muted px-1.5 py-0.5">{required}</code>
            </p>
          )}
          {resource && (
            <p className="mt-1 text-xs text-muted-foreground">
              被拒绝的资源：<code className="rounded bg-muted px-1.5 py-0.5">{resource}</code>
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {action ? (
            <button
              data-testid="no-permission-action"
              onClick={action.onClick}
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              {action.label}
            </button>
          ) : (
            <button
              data-testid="no-permission-back"
              onClick={goBack}
              className="flex items-center gap-2 rounded-md border px-4 py-2 text-sm font-medium hover:bg-muted transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              返回上一页
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================
// 状态组件
// ============================================

/**
 * 统一页面状态组件
 * 用于管理页面的加载、错误、空数据和正常状态
 * 
 * @example
 * ```tsx
 * <PageState 
 *   status={status} 
 *   error={error}
 *   onRetry={fetchData}
 * >
 *   <YourContent />
 * </PageState>
 * ```
 */
export function PageState({
  status,
  error,
  loadingText = "加载中...",
  emptyTitle = "暂无数据",
  emptyDescription,
  emptyAction,
  forbiddenResource,
  forbiddenAction,
  onRetry,
  className,
  children,
}: PageStateProps) {
  const [isRetrying, setIsRetrying] = useState(false);

  const handleRetry = useCallback(async () => {
    if (!onRetry || isRetrying) return;
    setIsRetrying(true);
    try {
      await onRetry();
    } finally {
      setIsRetrying(false);
    }
  }, [onRetry, isRetrying]);

  // 渲染加载状态
  if (status === "loading") {
    return (
      <div className={cn("flex min-h-[400px] items-center justify-center", className)}>
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground animate-pulse">
            {loadingText}
          </p>
        </div>
      </div>
    );
  }

  // 渲染无权限状态（403）
  if (status === "forbidden") {
    return (
      <NoPermission
        resource={forbiddenResource}
        message={error?.message || "无权限访问该资源"}
        required={error?.required}
        action={forbiddenAction}
        className={className}
      />
    );
  }

  // 渲染错误状态
  if (status === "error") {
    const errorIcon = {
      network: <Wifi className="h-12 w-12 text-red-500" />,
      timeout: <Clock className="h-12 w-12 text-yellow-500" />,
      server: <AlertCircle className="h-12 w-12 text-orange-500" />,
      validation: <AlertCircle className="h-12 w-12 text-blue-500" />,
      auth: <AlertCircle className="h-12 w-12 text-purple-500" />,
      forbidden: <Lock className="h-12 w-12 text-amber-500" />,
      unknown: <AlertCircle className="h-12 w-12 text-gray-500" />,
    };

    return (
      <div className={cn("flex min-h-[400px] items-center justify-center", className)}>
        <div className="flex flex-col items-center gap-4 text-center max-w-md">
          {errorIcon[error?.type || "unknown"]}
          <div>
            <h3 className="text-lg font-medium text-foreground">
              {error?.message || "加载失败"}
            </h3>
            {error?.details && (
              <p className="mt-2 text-sm text-muted-foreground">
                {error.details}
              </p>
            )}
            {error?.code && (
              <p className="mt-1 text-xs text-muted-foreground">
                错误码: {error.code}
              </p>
            )}
          </div>
          {onRetry && (
            <button
              onClick={handleRetry}
              disabled={isRetrying}
              className={cn(
                "flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors",
                isRetrying && "opacity-50 cursor-not-allowed"
              )}
            >
              {isRetrying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              {isRetrying ? "重试中..." : "重试"}
            </button>
          )}
        </div>
      </div>
    );
  }

  // 渲染空状态
  if (status === "empty") {
    return (
      <div className={cn("flex min-h-[400px] items-center justify-center", className)}>
        <div className="flex flex-col items-center gap-4 text-center max-w-md">
          <FileQuestion className="h-12 w-12 text-muted-foreground opacity-50" />
          <div>
            <h3 className="text-lg font-medium text-foreground">{emptyTitle}</h3>
            {emptyDescription && (
              <p className="mt-2 text-sm text-muted-foreground">
                {emptyDescription}
              </p>
            )}
          </div>
          {emptyAction && (
            <button
              onClick={emptyAction.onClick}
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              {emptyAction.label}
            </button>
          )}
        </div>
      </div>
    );
  }

  // 渲染正常内容
  return <div className={className}>{children}</div>;
}

// ============================================
// Hook - 简化状态管理
// ============================================

export interface UsePageStateReturn {
  status: PageStatus;
  error: PageError | null;
  setLoading: () => void;
  setLoaded: () => void;
  setError: (error: PageError) => void;
  setEmpty: () => void;
  /** 切到「无权限」状态，可传入服务端返回的提示与所需权限 */
  setForbidden: (error?: Partial<PageError>) => void;
  reset: () => void;
}

/**
 * 页面状态管理Hook
 * 提供便捷的状态切换方法
 */
export function usePageState(initialStatus: PageStatus = "loading"): UsePageStateReturn {
  const [status, setStatus] = useState<PageStatus>(initialStatus);
  const [error, setError] = useState<PageError | null>(null);

  const setLoading = useCallback(() => {
    setStatus("loading");
    setError(null);
  }, []);

  const setLoaded = useCallback(() => {
    setStatus("loaded");
    setError(null);
  }, []);

  const setErrorState = useCallback((error: PageError) => {
    setStatus("error");
    setError(error);
  }, []);

  const setEmpty = useCallback(() => {
    setStatus("empty");
    setError(null);
  }, []);

  const setForbidden = useCallback((err?: Partial<PageError>) => {
    setStatus("forbidden");
    setError({
      message: err?.message || "无权限访问该资源",
      details: err?.details,
      code: err?.code || "FORBIDDEN",
      required: err?.required,
      type: "forbidden",
    });
  }, []);

  const reset = useCallback(() => {
    setStatus(initialStatus);
    setError(null);
  }, [initialStatus]);

  return {
    status,
    error,
    setLoading,
    setLoaded,
    setError: setErrorState,
    setEmpty,
    setForbidden,
    reset,
  };
}

// ============================================
// 数据加载Hook
// ============================================

export interface UseDataLoaderOptions<T> {
  fetchData: () => Promise<T>;
  initialData?: T;
  autoLoad?: boolean;
  onError?: (error: PageError) => void;
}

export interface UseDataLoaderReturn<T> {
  data: T | null;
  status: PageStatus;
  error: PageError | null;
  load: () => Promise<void>;
  reload: () => Promise<void>;
}

/**
 * 数据加载Hook
 * 自动处理加载状态和错误处理
 * 
 * @example
 * ```tsx
 * const { data, status, error, load } = useDataLoader({
 *   fetchData: fetchUsers,
 *   autoLoad: true,
 * });
 * 
 * <PageState status={status} error={error} onRetry={load}>
 *   {data && <UserList data={data} />}
 * </PageState>
 * ```
 */
export function useDataLoader<T>({
  fetchData,
  initialData,
  autoLoad = true,
  onError,
}: UseDataLoaderOptions<T>): UseDataLoaderReturn<T> {
  const [data, setData] = useState<T | null>(initialData || null);
  const { status, error, setLoading, setLoaded, setError, setEmpty, setForbidden } = usePageState(
    initialData ? "loaded" : "loading"
  );

  const load = useCallback(async () => {
    setLoading();
    try {
      const result = await fetchData();
      if (Array.isArray(result) && result.length === 0) {
        setEmpty();
        setData(null);
      } else if (result === null || result === undefined) {
        setEmpty();
        setData(null);
      } else {
        setData(result);
        setLoaded();
      }
    } catch (err) {
      // 403 单独归类为「无权限」，不要混在普通加载失败里
      if (isForbiddenError(err)) {
        setForbidden({
          message: err.message,
          required: err.required,
          details: err.url,
        });
        onError?.({
          message: err.message,
          type: "forbidden",
          required: err.required,
        });
        return;
      }

      const pageError: PageError = {
        message: err instanceof Error ? err.message : "加载失败",
        type: "unknown",
      };

      if (err instanceof Error) {
        if (err.message.includes("fetch") || err.message.includes("network")) {
          pageError.type = "network";
          pageError.message = "网络连接异常，请检查网络后重试";
        } else if (err.message.includes("timeout")) {
          pageError.type = "timeout";
          pageError.message = "请求超时，请稍后重试";
        } else if (err.message.includes("Unauthorized")) {
          pageError.type = "auth";
          pageError.message = "登录已过期，请重新登录";
        }
      }

      setError(pageError);
      onError?.(pageError);
    }
  }, [fetchData, setLoading, setLoaded, setError, setEmpty, setForbidden, onError]);

  useEffect(() => {
    if (autoLoad) {
      load();
    }
  }, [autoLoad, load]);

  return {
    data,
    status,
    error,
    load,
    reload: load,
  };
}

// ============================================
// 异步操作状态组件
// ============================================

export interface AsyncButtonProps {
  isLoading?: boolean;
  loadingText?: string;
  children: ReactNode;
  className?: string;
  onClick?: () => void | Promise<void>;
  [key: string]: any;
}

/**
 * 异步按钮组件
 * 自动处理加载状态
 */
export function AsyncButton({
  isLoading,
  loadingText = "处理中...",
  children,
  className,
  onClick,
  ...props
}: AsyncButtonProps) {
  const [isProcessing, setIsProcessing] = useState(false);

  const handleClick = useCallback(async () => {
    if (!onClick || isProcessing) return;
    setIsProcessing(true);
    try {
      await onClick();
    } finally {
      setIsProcessing(false);
    }
  }, [onClick, isProcessing]);

  const isDisabled = isLoading || isProcessing;

  return (
    <button
      onClick={handleClick}
      disabled={isDisabled}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
        className
      )}
      {...props}
    >
      {(isLoading || isProcessing) && (
        <Loader2 className="h-4 w-4 animate-spin" />
      )}
      {isLoading || isProcessing ? loadingText : children}
    </button>
  );
}
