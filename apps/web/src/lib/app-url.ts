/**
 * 应用自身 Base URL 的统一解析。
 *
 * 背景：代码中曾分散使用 NEXT_PUBLIC_APP_URL / NEXT_PUBLIC_BASE_URL 两个变量名，
 * 且默认端口在 5000 / 5002 之间摇摆，导致自引用内部调用随部署端口变化而失效。
 * 统一从此处获取，保证命名与默认值一致。
 *
 * 优先级：NEXT_PUBLIC_APP_URL > APP_URL > NEXT_PUBLIC_BASE_URL > http://localhost:${PORT}
 */
export function getAppBaseUrl(): string {
  // 浏览器环境优先用当前页面 origin。
  // 背景：此前无条件回退 `http://localhost:${PORT}`，当页面实际跑在 127.0.0.1
  // （或任何与配置不一致的域名）时，前端自引用请求 /api/ws 会被浏览器判定为跨源，
  // 直接被 CORS 拦截，实时推送静默失效。用页面自身 origin 可保证同源。
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, "");
  }

  const configured =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_BASE_URL;

  if (configured) {
    return configured.replace(/\/+$/, '');
  }

  const port = process.env.PORT || '5002';
  return `http://localhost:${port}`;
}

/** 拼接应用内部 API 绝对地址，如 getAppUrl('/api/ws?userId=1') */
export function getAppUrl(path: string): string {
  const base = getAppBaseUrl();
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalized}`;
}
