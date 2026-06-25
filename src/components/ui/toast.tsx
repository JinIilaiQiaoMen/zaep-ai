'use client';

import { useCallback, useState, useEffect } from 'react';

// Toast 类型定义
export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
  id: string;
  type: ToastType;
  message: string;
  duration?: number;
}

// Toast Context
let toastListeners: ((toasts: Toast[]) => void)[] = [];
let toasts: Toast[] = [];

function notifyListeners() {
  toastListeners.forEach(listener => listener([...toasts]));
}

function addToast(toast: Omit<Toast, 'id'>) {
  const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const newToast: Toast = { ...toast, id };
  toasts = [...toasts, newToast];
  notifyListeners();
  
  // 自动移除
  const duration = toast.duration ?? 3000;
  if (duration > 0) {
    setTimeout(() => {
      removeToast(id);
    }, duration);
  }
  
  return id;
}

function removeToast(id: string) {
  toasts = toasts.filter(t => t.id !== id);
  notifyListeners();
}

function clearToasts() {
  toasts = [];
  notifyListeners();
}

// 全局 toast 函数（可在非组件中使用）
export const toast = {
  success: (message: string, duration?: number) => 
    addToast({ type: 'success', message, duration }),
  error: (message: string, duration?: number) => 
    addToast({ type: 'error', message, duration: duration ?? 5000 }),
  warning: (message: string, duration?: number) => 
    addToast({ type: 'warning', message, duration }),
  info: (message: string, duration?: number) => 
    addToast({ type: 'info', message, duration }),
};

// React Hook
export function useToast() {
  const [toastList, setToastList] = useState<Toast[]>([]);
  
  useEffect(() => {
    const listener = (newToasts: Toast[]) => setToastList(newToasts);
    toastListeners.push(listener);
    setToastList([...toasts]);
    
    return () => {
      toastListeners = toastListeners.filter(l => l !== listener);
    };
  }, []);
  
  const showToast = useCallback((type: ToastType, message: string, duration?: number) => {
    addToast({ type, message, duration });
  }, []);
  
  const success = useCallback((message: string, duration?: number) => 
    showToast('success', message, duration), [showToast]);
  
  const error = useCallback((message: string, duration?: number) => 
    showToast('error', message, duration ?? 5000), [showToast]);
  
  const warning = useCallback((message: string, duration?: number) => 
    showToast('warning', message, duration), [showToast]);
  
  const info = useCallback((message: string, duration?: number) => 
    showToast('info', message, duration), [showToast]);
  
  const remove = useCallback((id: string) => removeToast(id), []);
  const clear = useCallback(() => clearToasts(), []);
  
  return {
    toasts: toastList,
    success,
    error,
    warning,
    info,
    remove,
    clear,
  };
}

// Toast 显示组件
export function ToastContainer() {
  const { toasts, remove } = useToast();
  
  if (toasts.length === 0) return null;
  
  return (
    <div
      style={{
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        maxWidth: '400px',
      }}
    >
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onRemove={() => remove(t.id)} />
      ))}
    </div>
  );
}

function ToastItem({ toast, onRemove }: { toast: Toast; onRemove: () => void }) {
  const colors = {
    success: { bg: '#10b981', border: '#059669' },
    error: { bg: '#ef4444', border: '#dc2626' },
    warning: { bg: '#f59e0b', border: '#d97706' },
    info: { bg: '#3b82f6', border: '#2563eb' },
  };
  
  const icons = {
    success: '✓',
    error: '✕',
    warning: '⚠',
    info: 'ℹ',
  };
  
  return (
    <div
      style={{
        backgroundColor: colors[toast.type].bg,
        color: 'white',
        padding: '12px 16px',
        borderRadius: '8px',
        boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        animation: 'slideIn 0.3s ease-out',
        borderLeft: `4px solid ${colors[toast.type].border}`,
      }}
    >
      <span style={{ fontSize: '18px', fontWeight: 'bold' }}>
        {icons[toast.type]}
      </span>
      <span style={{ flex: 1, fontSize: '14px' }}>{toast.message}</span>
      <button
        onClick={onRemove}
        style={{
          background: 'none',
          border: 'none',
          color: 'white',
          cursor: 'pointer',
          fontSize: '18px',
          opacity: 0.8,
        }}
      >
        ×
      </button>
    </div>
  );
}

/**
 * 安全的 alert 替代品
 * 
 * 在生产环境中，优先使用 toast 组件
 * 在无法使用 React Context 的场景下，使用浏览器原生 alert
 * 
 * @deprecated 推荐使用 toast() 或 useToast() hook
 */
export function safeAlert(message: string) {
  if (process.env.NODE_ENV === 'production') {
    // 生产环境使用 toast
    toast.warning(message);
  } else {
    // 开发环境保留 console 警告
    console.warn('[Deprecated] alert() 被调用:', message);
  }
}
