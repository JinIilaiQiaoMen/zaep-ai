"use client";

import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

interface LoadingProps {
  /** 自定义类名 */
  className?: string;
  /** 加载文案 */
  text?: string;
  /** 加载点大小 */
  size?: "sm" | "md" | "lg";
  /** 是否全屏覆盖 */
  fullscreen?: boolean;
}

/**
 * 统一加载状态组件
 * 
 * @example
 * ```tsx
 * // 基础用法
 * <Loading />
 * 
 * // 带文案
 * <Loading text="加载中..." />
 * 
 * // 全屏加载
 * <Loading fullscreen text="提交中..." />
 * 
 * // 内联加载
 * <Loading size="sm" text="处理中" />
 * ```
 */
export function Loading({
  className,
  text,
  size = "md",
  fullscreen = false,
}: LoadingProps) {
  const sizeClasses = {
    sm: "h-4 w-4",
    md: "h-6 w-6",
    lg: "h-8 w-8",
  };

  const textSizes = {
    sm: "text-xs",
    md: "text-sm",
    lg: "text-base",
  };

  const spinner = (
    <Loader2 className={cn(sizeClasses[size], "animate-spin text-muted-foreground")} />
  );

  const content = (
    <div className="flex flex-col items-center justify-center gap-3">
      {spinner}
      {text && (
        <p className={cn(textSizes[size], "text-muted-foreground animate-pulse")}>
          {text}
        </p>
      )}
    </div>
  );

  if (fullscreen) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
        <div className={className}>{content}</div>
      </div>
    );
  }

  return (
    <div className={cn("flex items-center justify-center p-4", className)}>
      {content}
    </div>
  );
}

/**
 * 内联加载状态
 * 用于按钮内或列表项中的加载状态
 */
export function InlineLoading({ className }: { className?: string }) {
  return (
    <Loader2
      className={cn("h-4 w-4 animate-spin text-current", className)}
    />
  );
}

/**
 * 骨架屏加载状态
 * 用于内容区域的占位加载
 */
export function Skeleton({
  className,
  lines = 1,
}: {
  className?: string;
  lines?: number;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <div
          key={i}
          className="h-4 w-full animate-pulse rounded bg-muted"
          style={{
            width: i === lines - 1 ? "70%" : "100%",
          }}
        />
      ))}
    </div>
  );
}

/**
 * 错误状态组件
 */
export function ErrorState({
  message = "加载失败",
  onRetry,
  className,
}: {
  message?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-4 p-8", className)}>
      <div className="text-center">
        <p className="text-muted-foreground">{message}</p>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          重试
        </button>
      )}
    </div>
  );
}

/**
 * 空状态组件
 */
export function EmptyState({
  title = "暂无数据",
  description,
  icon,
  action,
  className,
}: {
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  action?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-4 p-8", className)}>
      {icon && <div className="text-muted-foreground opacity-50">{icon}</div>}
      <div className="text-center">
        <h3 className="text-lg font-medium">{title}</h3>
        {description && (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {action && (
        <button
          onClick={action.onClick}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
