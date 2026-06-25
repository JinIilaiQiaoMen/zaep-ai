"use client";

const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "";
const BAIDU_TONGJI_ID = process.env.NEXT_PUBLIC_BAIDU_TONGJI_ID || "";

export function initAnalytics(): void {
  if (typeof window === "undefined") return;

  if (GA_MEASUREMENT_ID) {
    const script = document.createElement("script");
    script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
    script.async = true;
    document.head.appendChild(script);

    (window as any).dataLayer = (window as any).dataLayer || [];
    function gtag(...args: any[]) {
      (window as any).dataLayer.push(args);
    }
    gtag("js", new Date());
    gtag("config", GA_MEASUREMENT_ID, {
      page_path: window.location.pathname,
    });
    (window as any).gtag = gtag;
  }

  if (BAIDU_TONGJI_ID) {
    const script = document.createElement("script");
    script.innerHTML = `
      var _hmt = _hmt || [];
      (function() {
        var hm = document.createElement("script");
        hm.src = "https://hm.baidu.com/hm.js?${BAIDU_TONGJI_ID}";
        var s = document.getElementsByTagName("script")[0];
        s.parentNode.insertBefore(hm, s);
      })();
    `;
    document.head.appendChild(script);
  }
}

export function trackPageView(url: string): void {
  if (typeof window === "undefined") return;

  if (GA_MEASUREMENT_ID && (window as any).gtag) {
    (window as any).gtag("config", GA_MEASUREMENT_ID, {
      page_path: url,
    });
  }

  if (BAIDU_TONGJI_ID && (window as any)._hmt) {
    (window as any)._hmt.push(["_trackPageview", url]);
  }
}

export function trackEvent(
  category: string,
  action: string,
  label?: string,
  value?: number
): void {
  if (typeof window === "undefined") return;

  if (GA_MEASUREMENT_ID && (window as any).gtag) {
    (window as any).gtag("event", action, {
      event_category: category,
      event_label: label,
      value,
    });
  }

  if (BAIDU_TONGJI_ID && (window as any)._hmt) {
    (window as any)._hmt.push(["_trackEvent", category, action, label, value]);
  }
}

export function trackConversion(conversionName: string, params?: Record<string, any>): void {
  if (typeof window === "undefined") return;

  if (GA_MEASUREMENT_ID && (window as any).gtag) {
    (window as any).gtag("event", conversionName, {
      send_to: GA_MEASUREMENT_ID,
      ...params,
    });
  }
}

export const AnalyticsEvents = {
  SIGN_UP: "sign_up",
  LOGIN: "login",
  SUBSCRIPTION_START: "subscription_start",
  SUBSCRIPTION_UPGRADE: "subscription_upgrade",
  SUBSCRIPTION_CANCEL: "subscription_cancel",
  PAYMENT_SUCCESS: "payment_success",
  PAYMENT_FAILED: "payment_failed",
  AGENT_CREATE: "agent_create",
  AGENT_CHAT: "agent_chat",
  KNOWLEDGE_BASE_CREATE: "knowledge_base_create",
  DOCUMENT_UPLOAD: "document_upload",
  WORKFLOW_CREATE: "workflow_create",
  WORKFLOW_EXECUTE: "workflow_execute",
  HELP_VIEW: "help_view",
  TICKET_CREATE: "ticket_create",
  ONBOARDING_START: "onboarding_start",
  ONBOARDING_COMPLETE: "onboarding_complete",
} as const;

export function trackSignUp(method: string = "email"): void {
  trackEvent("engagement", AnalyticsEvents.SIGN_UP, method);
  trackConversion(AnalyticsEvents.SIGN_UP, { method });
}

export function trackLogin(method: string = "email"): void {
  trackEvent("engagement", AnalyticsEvents.LOGIN, method);
}

export function trackSubscription(planId: string, action: "start" | "upgrade" | "cancel"): void {
  const eventMap = {
    start: AnalyticsEvents.SUBSCRIPTION_START,
    upgrade: AnalyticsEvents.SUBSCRIPTION_UPGRADE,
    cancel: AnalyticsEvents.SUBSCRIPTION_CANCEL,
  };
  trackEvent("subscription", eventMap[action], planId);
  trackConversion(eventMap[action], { plan_id: planId });
}

export function trackPayment(amount: number, currency: string = "CNY", success: boolean = true): void {
  trackEvent(
    "payment",
    success ? AnalyticsEvents.PAYMENT_SUCCESS : AnalyticsEvents.PAYMENT_FAILED,
    currency,
    amount
  );
  if (success) {
    trackConversion(AnalyticsEvents.PAYMENT_SUCCESS, { value: amount, currency });
  }
}

export function trackAgentAction(action: "create" | "chat"): void {
  trackEvent("agent", action === "create" ? AnalyticsEvents.AGENT_CREATE : AnalyticsEvents.AGENT_CHAT);
}

export function trackOnboarding(step: "start" | "complete"): void {
  trackEvent(
    "onboarding",
    step === "start" ? AnalyticsEvents.ONBOARDING_START : AnalyticsEvents.ONBOARDING_COMPLETE
  );
}
