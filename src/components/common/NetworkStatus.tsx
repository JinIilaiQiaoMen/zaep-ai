"use client";

import { useState, useEffect } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { WifiOff, RefreshCw, AlertTriangle } from "lucide-react";

/**
 * 网络状态监控组件
 * M4-2.3: 断网、弱网、请求失败的处理
 */

interface NetworkStatusProps {
  /** 自定义离线提示内容 */
  offlineMessage?: string;
  /** 恢复在线后的回调 */
  onOnline?: () => void;
  /** 离线后的回调 */
  onOffline?: () => void;
}

export function NetworkStatusMonitor({
  offlineMessage = "网络连接已断开，部分功能可能无法正常使用",
  onOnline,
  onOffline,
}: NetworkStatusProps) {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    // 初始检测
    setIsOffline(!navigator.onLine);

    const handleOnline = () => {
      setIsOffline(false);
      onOnline?.();
    };

    const handleOffline = () => {
      setIsOffline(true);
      onOffline?.();
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [onOnline, onOffline]);

  if (!isOffline) return null;

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 animate-in slide-in-from-bottom-2">
      <Alert
        className="max-w-md border-red-500/30 bg-red-950/90 text-red-300 shadow-lg"
      >
        <WifiOff className="h-4 w-4" />
        <AlertTitle className="text-red-400">网络异常</AlertTitle>
        <AlertDescription className="text-red-400/80 text-sm">
          {offlineMessage}
        </AlertDescription>
        <Button
          size="sm"
          variant="outline"
          onClick={() => window.location.reload()}
          className="mt-2 gap-1 text-red-400 border-red-500/30 hover:bg-red-900/50"
        >
          <RefreshCw className="h-3 w-3" />
          重新加载
        </Button>
      </Alert>
    </div>
  );
}

/**
 * API 错误处理 Hook
 * 封装 fetch 请求，统一处理网络错误、超时、重试
 */
export function useApiRequest() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const request = async <T = any>(
    url: string,
    options?: RequestInit & {
      /** 最大重试次数 */
      maxRetries?: number;
      /** 重试间隔(ms) */
      retryDelay?: number;
      /** 超时时间(ms) */
      timeout?: number;
    }
  ): Promise<T | null> => {
    setLoading(true);
    setError(null);

    const maxRetries = options?.maxRetries ?? 3;
    const retryDelay = options?.retryDelay ?? 1000;
    const timeout = options?.timeout ?? 30000;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        // 超时控制
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeout);

        const response = await fetch(url, {
          ...options,
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorMsg = getFriendlyErrorMessage(response.status);
          if (
            response.status >= 500 &&
            attempt < maxRetries - 1
          ) {
            // 服务器错误，重试
            await sleep(retryDelay * (attempt + 1)); // 指数退避
            continue;
          }
          setError(errorMsg);
          setLoading(false);
          return null;
        }

        const data = await response.json();
        setLoading(false);
        return data as T;
      } catch (err: any) {
        if (err.name === "AbortError") {
          setError("请求超时，请检查网络连接后重试");
        } else if (
          err.message?.includes("fetch") ||
          err.message?.includes("network") ||
          err.message?.includes("Failed to fetch")
        ) {
          if (attempt < maxRetries - 1) {
            await sleep(retryDelay * (attempt + 1));
            continue;
          }
          setError("网络连接异常，请检查你的网络设置");
        } else {
          setError(`请求失败: ${err.message}`);
        }
      }
    }

    setLoading(false);
    return null;
  };

  const clearError = () => setError(null);

  return { loading, error, request, clearError };
}

/** 根据 HTTP 状态码返回友好错误消息 */
function getFriendlyErrorMessage(status: number): string {
  const messages: Record<number, string> = {
    400: "请求参数有误，请检查输入内容",
    401: "需要登录才能访问，请先登录",
    403: "没有权限执行此操作",
    404: "请求的资源不存在",
    409: "操作冲突，可能数据已被其他操作修改",
    429: "操作过于频繁，请稍后再试",
    500: "服务器暂时异常，请稍后重试",
    502: "服务正在维护中，请稍后重试",
    503: "服务暂时不可用，请稍后重试",
  };
  return messages[status] || `请求失败（错误码: ${status}）`;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * API 错误展示组件
 */
export function ApiErrorAlert({
  error,
  onRetry,
  onDismiss,
}: {
  error: string | null;
  onRetry?: () => void;
  onDismiss?: () => void;
}) {
  if (!error) return null;

  return (
    <Alert className="border-yellow-500/30 bg-yellow-950/10 text-yellow-300">
      <AlertTriangle className="h-4 w-4" />
      <AlertTitle className="text-yellow-400">操作失败</AlertTitle>
      <AlertDescription className="text-yellow-400/80 text-sm">
        {error}
      </AlertDescription>
      <div className="flex gap-2 mt-2">
        {onRetry && (
          <Button
            size="sm"
            variant="outline"
            onClick={onRetry}
            className="gap-1 text-yellow-400 border-yellow-500/30 hover:bg-yellow-900/50"
          >
            <RefreshCw className="h-3 w-3" />
            重试
          </Button>
        )}
        {onDismiss && (
          <Button
            size="sm"
            variant="ghost"
            onClick={onDismiss}
            className="text-yellow-400/60 hover:text-yellow-400"
          >
            关闭
          </Button>
        )}
      </div>
    </Alert>
  );
}

export default NetworkStatusMonitor;
