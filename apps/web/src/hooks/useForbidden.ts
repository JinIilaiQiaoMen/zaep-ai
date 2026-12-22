"use client";

import { useCallback, useEffect, useState } from "react";
import {
  installForbiddenInterceptor,
  subscribeForbidden,
  type ForbiddenInfo,
} from "@/lib/forbidden";

export interface UseForbiddenReturn {
  /** 本页面发生过的 403（按 url+method 去重） */
  forbidden: ForbiddenInfo[];
  /** 最近一次 403 */
  latest: ForbiddenInfo | null;
  /** 是否发生过 403 */
  hasForbidden: boolean;
  /** 清除某一条 */
  dismiss: (url: string) => void;
  /** 清空 */
  clear: () => void;
}

/**
 * 订阅全局 403 事件。
 * 页面可据此渲染「无权限」状态，避免 403 后页面空白或一直转圈。
 *
 * @example
 * ```tsx
 * const { hasForbidden, latest } = useForbidden();
 * if (hasForbidden) return <NoPermission resource={latest?.url} />;
 * ```
 */
export function useForbidden(): UseForbiddenReturn {
  const [forbidden, setForbidden] = useState<ForbiddenInfo[]>([]);

  useEffect(() => {
    installForbiddenInterceptor();
    return subscribeForbidden((info) => {
      setForbidden((prev) =>
        prev.some((p) => p.url === info.url && p.method === info.method) ? prev : [...prev, info]
      );
    });
  }, []);

  const dismiss = useCallback((url: string) => {
    setForbidden((prev) => prev.filter((f) => f.url !== url));
  }, []);

  const clear = useCallback(() => setForbidden([]), []);

  return {
    forbidden,
    latest: forbidden.length > 0 ? forbidden[forbidden.length - 1] : null,
    hasForbidden: forbidden.length > 0,
    dismiss,
    clear,
  };
}
