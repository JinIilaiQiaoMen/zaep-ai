'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';

const CONSENT_KEY = 'zaep-cookie-consent';

type ConsentLevel = 'necessary' | 'analytics' | 'marketing';

interface ConsentState {
  necessary: boolean;
  analytics: boolean;
  marketing: boolean;
  timestamp: string;
  version: string;
}

const CURRENT_VERSION = '1.0.0';

function getDefaultConsent(): ConsentState {
  return {
    necessary: true,
    analytics: false,
    marketing: false,
    timestamp: new Date().toISOString(),
    version: CURRENT_VERSION,
  };
}

function loadConsent(): ConsentState | null {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ConsentState;
    if (parsed.version !== CURRENT_VERSION) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveConsent(consent: ConsentState) {
  localStorage.setItem(CONSENT_KEY, JSON.stringify(consent));
}

export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [consent, setConsent] = useState<ConsentState>(getDefaultConsent());

  useEffect(() => {
    const existing = loadConsent();
    if (!existing) {
      setVisible(true);
    } else {
      setConsent(existing);
    }
  }, []);

  // 横幅是 fixed bottom-0 全宽浮层，会盖住页面底部的按钮和输入框
  // （真实员工首次访问同样会被挡住）。这里给 <body> 打标记，
  // 由全局样式为主内容区补一段底部安全区，保证底部交互可点。
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (visible) {
      document.body.setAttribute("data-cookie-banner", "visible");
    } else {
      document.body.removeAttribute("data-cookie-banner");
    }
    return () => {
      document.body.removeAttribute("data-cookie-banner");
    };
  }, [visible]);

  const handleAcceptAll = () => {
    const updated: ConsentState = {
      necessary: true,
      analytics: true,
      marketing: true,
      timestamp: new Date().toISOString(),
      version: CURRENT_VERSION,
    };
    saveConsent(updated);
    setConsent(updated);
    setVisible(false);
  };

  const handleRejectNonNecessary = () => {
    const updated = getDefaultConsent();
    saveConsent(updated);
    setConsent(updated);
    setVisible(false);
  };

  const handleSavePreferences = () => {
    const updated = { ...consent, timestamp: new Date().toISOString() };
    saveConsent(updated);
    setConsent(updated);
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      data-testid="cookie-consent-banner"
      className="fixed bottom-0 left-0 right-0 z-[100] bg-background/95 backdrop-blur-sm border-t shadow-lg p-4 md:p-6"
    >
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-col gap-4">
          <div>
            <h3 className="text-sm font-semibold mb-1">Cookie 与数据收集同意</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              我们使用 Cookie 和类似技术来提供、保护和改进服务。必要的 Cookie 用于身份验证和安全性，无法禁用。
              分析 Cookie 帮助我们了解服务使用情况，营销 Cookie 用于个性化内容推荐。
              您可以随时在隐私政策页面调整偏好。
              <a href="/privacy" className="underline text-primary ml-1">查看隐私政策</a>
            </p>
          </div>

          {showDetails && (
            <div className="space-y-3 border rounded-lg p-3 bg-muted/30">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent.necessary}
                  disabled
                  className="mt-0.5"
                />
                <div>
                  <span className="text-sm font-medium">必要的 Cookie</span>
                  <p className="text-xs text-muted-foreground">身份验证、安全性和核心功能所必需。无法禁用。</p>
                </div>
              </label>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent.analytics}
                  onChange={(e) => setConsent({ ...consent, analytics: e.target.checked })}
                  className="mt-0.5"
                />
                <div>
                  <span className="text-sm font-medium">分析 Cookie</span>
                  <p className="text-xs text-muted-foreground">收集匿名的使用数据，帮助我们改进服务。</p>
                </div>
              </label>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent.marketing}
                  onChange={(e) => setConsent({ ...consent, marketing: e.target.checked })}
                  className="mt-0.5"
                />
                <div>
                  <span className="text-sm font-medium">营销 Cookie</span>
                  <p className="text-xs text-muted-foreground">用于个性化内容推荐和营销优化。</p>
                </div>
              </label>
            </div>
          )}

          <div className="flex flex-wrap gap-2 justify-end">
            <Button
              variant="ghost"
              size="sm"
              data-testid="cookie-consent-manage"
              onClick={() => setShowDetails(!showDetails)}
            >
              {showDetails ? '收起' : '管理偏好'}
            </Button>
            {/* 「稍后决定」：只保留必要 Cookie 并立即收起横幅，
                避免员工在未做选择前一直被挡住页面底部操作 */}
            <Button
              variant="ghost"
              size="sm"
              data-testid="cookie-consent-later"
              onClick={handleRejectNonNecessary}
            >
              稍后决定
            </Button>
            <Button
              variant="outline"
              size="sm"
              data-testid="cookie-consent-reject"
              onClick={handleRejectNonNecessary}
            >
              拒绝非必要 Cookie
            </Button>
            {showDetails ? (
              <Button size="sm" data-testid="cookie-consent-save" onClick={handleSavePreferences}>保存偏好</Button>
            ) : (
              <Button size="sm" data-testid="cookie-consent-accept" onClick={handleAcceptAll}>接受全部</Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function useCookieConsent() {
  const [consent, setConsentState] = useState<ConsentState | null>(null);

  useEffect(() => {
    setConsentState(loadConsent());
  }, []);

  const isAllowed = (level: ConsentLevel): boolean => {
    if (!consent) return level === 'necessary';
    return consent[level] ?? false;
  };

  return { consent, isAllowed };
}
