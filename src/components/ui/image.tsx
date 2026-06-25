"use client";

import { cn } from "@/lib/utils";
import Image from "next/image";
import { useState } from "react";
import { ImageOff } from "lucide-react";

interface OptimizedImageProps {
  /** 图片地址 */
  src: string;
  /** 图片描述 */
  alt: string;
  /** 图片类名 */
  className?: string;
  /** 图片容器类名 */
  wrapperClassName?: string;
  /** 宽度 */
  width?: number;
  /** 高度 */
  height?: number;
  /** 是否启用懒加载 */
  lazy?: boolean;
  /** 占位符类型 */
  placeholder?: "blur" | "empty";
  /** 模糊效果的数据URL */
  blurDataURL?: string;
  /** 图片加载失败时的备用图标 */
  showErrorIcon?: boolean;
  /** 填充模式 */
  fill?: boolean;
  /** 优先级加载（禁用懒加载） */
  priority?: boolean;
}

/**
 * 优化图片组件
 * 
 * 功能：
 * - 自动懒加载
 * - 加载状态显示
 * - 错误状态处理
 * - 模糊占位符
 * 
 * @example
 * ```tsx
 * // 基础用法
 * <OptimizedImage src="/logo.png" alt="Logo" />
 * 
 * // 带占位符
 * <OptimizedImage 
 *   src="/logo.png" 
 *   alt="Logo"
 *   placeholder="blur"
 *   blurDataURL="data:image/jpeg;base64,..."
 * />
 * 
 * // 填充模式
 * <OptimizedImage 
 *   src="/bg.jpg" 
 *   alt="背景"
 *   fill
 *   className="object-cover"
 * />
 * ```
 */
export function OptimizedImage({
  src,
  alt,
  className,
  wrapperClassName,
  width,
  height,
  lazy = true,
  placeholder = "empty",
  blurDataURL,
  showErrorIcon = true,
  fill = false,
  priority = false,
}: OptimizedImageProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  // 生成简单的模糊占位符
  const defaultBlurDataURL =
    blurDataURL ||
    "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiB2aWV3Qm94PSIwIDAgMTAwIDEwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSIjZjBmMGYwIi8+PC9zdmc+";

  const imageProps = {
    src: hasError ? "/placeholder-error.svg" : src,
    alt: hasError ? "加载失败" : alt,
    width: fill ? undefined : width,
    height: fill ? undefined : height,
    className: cn(
      "transition-opacity duration-300",
      isLoading && "opacity-0",
      !isLoading && "opacity-100",
      hasError && "grayscale",
      className
    ),
    onLoad: () => setIsLoading(false),
    onError: () => {
      setHasError(true);
      setIsLoading(false);
    },
    loading: priority ? "eager" : lazy ? "lazy" : "eager",
    placeholder: placeholder === "blur" ? "empty" : undefined,
    blurDataURL: placeholder === "blur" ? defaultBlurDataURL : undefined,
    priority: priority,
  };

  return (
    <div
      className={cn(
        "relative overflow-hidden bg-muted",
        fill && "absolute inset-0",
        wrapperClassName
      )}
    >
      {/* 加载中占位符 */}
      {isLoading && !hasError && (
        <div className="absolute inset-0 flex items-center justify-center bg-muted animate-pulse">
          {placeholder === "blur" && blurDataURL && (
            <Image
              src={blurDataURL}
              alt=""
              fill
              className="object-cover opacity-50"
              aria-hidden="true"
            />
          )}
        </div>
      )}

      {/* 错误状态 */}
      {hasError && showErrorIcon && (
        <div className="absolute inset-0 flex items-center justify-center bg-muted">
          <ImageOff className="h-8 w-8 text-muted-foreground opacity-50" />
        </div>
      )}

      {/* 实际图片 */}
      {fill ? (
        priority ? (
          <Image
            src={hasError ? "/placeholder-error.svg" : src}
            alt={hasError ? "加载失败" : alt}
            fill
            className={cn(
              "transition-opacity duration-300",
              isLoading && "opacity-0",
              !isLoading && "opacity-100",
              hasError && "grayscale",
              "object-cover",
              className
            )}
            onLoad={() => setIsLoading(false)}
            onError={() => {
              setHasError(true);
              setIsLoading(false);
            }}
          />
        ) : (
          <Image
            src={hasError ? "/placeholder-error.svg" : src}
            alt={hasError ? "加载失败" : alt}
            fill
            className={cn(
              "transition-opacity duration-300",
              isLoading && "opacity-0",
              !isLoading && "opacity-100",
              hasError && "grayscale",
              "object-cover",
              className
            )}
            onLoad={() => setIsLoading(false)}
            onError={() => {
              setHasError(true);
              setIsLoading(false);
            }}
            loading="lazy"
          />
        )
      ) : priority ? (
        <Image
          src={hasError ? "/placeholder-error.svg" : src}
          alt={hasError ? "加载失败" : alt}
          width={width}
          height={height}
          className={cn(
            "transition-opacity duration-300",
            isLoading && "opacity-0",
            !isLoading && "opacity-100",
            hasError && "grayscale",
            className
          )}
          onLoad={() => setIsLoading(false)}
          onError={() => {
            setHasError(true);
            setIsLoading(false);
          }}
        />
      ) : (
        <Image
          src={hasError ? "/placeholder-error.svg" : src}
          alt={hasError ? "加载失败" : alt}
          width={width}
          height={height}
          className={cn(
            "transition-opacity duration-300",
            isLoading && "opacity-0",
            !isLoading && "opacity-100",
            hasError && "grayscale",
            className
          )}
          onLoad={() => setIsLoading(false)}
          onError={() => {
            setHasError(true);
            setIsLoading(false);
          }}
          loading="lazy"
        />
      )}
    </div>
  );
}

/**
 * 头像组件
 */
export function Avatar({
  src,
  alt,
  size = "md",
  className,
}: {
  src?: string;
  alt?: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const sizeClasses = {
    sm: "h-8 w-8",
    md: "h-10 w-10",
    lg: "h-12 w-12",
    xl: "h-16 w-16",
  };

  const initials = alt
    ?.split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2) || "?";

  if (!src) {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-full bg-primary/10 text-primary font-medium",
          sizeClasses[size],
          className
        )}
      >
        {initials}
      </div>
    );
  }

  return (
    <OptimizedImage
      src={src}
      alt={alt || "头像"}
      className={cn("rounded-full object-cover", className)}
      wrapperClassName={cn("rounded-full", sizeClasses[size], className)}
      width={size === "sm" ? 32 : size === "md" ? 40 : size === "lg" ? 48 : 64}
      height={size === "sm" ? 32 : size === "md" ? 40 : size === "lg" ? 48 : 64}
    />
  );
}

/**
 * 图片网格组件
 */
export function ImageGrid({
  images,
  columns = 3,
  gap = 4,
  className,
}: {
  images: Array<{ src: string; alt: string }>;
  columns?: 2 | 3 | 4;
  gap?: 2 | 4 | 6;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid",
        columns === 2 && "grid-cols-2",
        columns === 3 && "grid-cols-3",
        columns === 4 && "grid-cols-4",
        gap === 2 && "gap-2",
        gap === 4 && "gap-4",
        gap === 6 && "gap-6",
        className
      )}
    >
      {images.map((image, index) => (
        <OptimizedImage
          key={index}
          src={image.src}
          alt={image.alt}
          className="aspect-square w-full rounded-lg object-cover"
        />
      ))}
    </div>
  );
}
