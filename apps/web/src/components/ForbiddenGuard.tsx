"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Lock, X } from "lucide-react";
import {
  installForbiddenInterceptor,
  subscribeForbidden,
  type ForbiddenInfo,
} from "@/lib/forbidden";

/**
 * 全局 403 守卫
 *
 * 挂在根 layout 上：安装 fetch 拦截器，任何同源接口返回 403 时
 * 都会弹一条「无权限」提示（而不是让页面静默变空白）。
 */
export function ForbiddenGuard() {
  const [items, setItems] = useState<ForbiddenInfo[]>([]);

  useEffect(() => {
    installForbiddenInterceptor();
    return subscribeForbidden((info) => {
      setItems((prev) =>
        prev.some((p) => p.url === info.url && p.method === info.method) ? prev : [...prev, info]
      );
      let pathname = info.url;
      try {
        pathname = new URL(info.url, window.location.origin).pathname;
      } catch {
        /* 保持原始 url */
      }
      toast.error("无权限访问", {
        description: `${info.method} ${pathname} — ${info.message}`,
      });
    });
  }, []);

  const dismiss = useCallback((url: string) => {
    setItems((prev) => prev.filter((i) => i.url !== url));
  }, []);

  if (items.length === 0) return null;

  return (
    <div
      data-testid="forbidden-guard"
      role="alert"
      aria-live="polite"
      className="fixed right-4 top-4 z-[200] w-[380px] max-w-[calc(100vw-2rem)] space-y-2"
    >
      {items.map((item) => {
        let pathname = item.url;
        try {
          pathname = new URL(item.url, window.location.origin).pathname;
        } catch {
          /* 保持原始 url */
        }
        return (
          <div
            key={`${item.method}:${item.url}`}
            data-testid="forbidden-guard-item"
            className="rounded-lg border border-amber-200 bg-amber-50 p-3 shadow-lg dark:border-amber-900 dark:bg-amber-950/80"
          >
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-amber-900 dark:text-amber-100">
                  无权限访问
                </p>
                <p className="mt-0.5 break-all text-xs text-amber-800/80 dark:text-amber-200/80">
                  {item.method} {pathname}
                </p>
                <p className="mt-1 text-xs text-amber-800/70 dark:text-amber-200/70">
                  {item.message}
                </p>
                {item.required && (
                  <p className="mt-1 text-xs text-amber-800/70 dark:text-amber-200/70">
                    所需权限：
                    <code className="rounded bg-amber-100 px-1 py-0.5 dark:bg-amber-900/60">
                      {item.required}
                    </code>
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="关闭"
                data-testid="forbidden-guard-close"
                onClick={() => dismiss(item.url)}
                className="shrink-0 rounded p-1 text-amber-700/70 hover:bg-amber-100 hover:text-amber-900 dark:text-amber-300/70 dark:hover:bg-amber-900/60"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
