/**
 * 页面头部组件
 * 
 * 功能：
 * - 页面标题
 * - 面包屑导航
 * - 操作按钮
 * - 通知中心
 */

'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { NotificationCenter } from '@/components/ui/notification';
import { cn } from '@/lib/utils';
import {
  ChevronRight,
  Home,
  Menu,
  Bell,
  Plus,
  Settings,
  User,
} from 'lucide-react';

// ==================== 类型定义 ====================

interface Breadcrumb {
  label: string;
  href?: string;
}

interface HeaderProps {
  title?: string;
  breadcrumbs?: Breadcrumb[];
  actions?: React.ReactNode;
  showNotification?: boolean;
  userId?: string;
}

// ==================== 面包屑组件 ====================

interface BreadcrumbsProps {
  items: Breadcrumb[];
}

function Breadcrumbs({ items }: BreadcrumbsProps) {
  return (
    <nav className="flex items-center gap-1 text-sm text-muted-foreground">
      <Link
        href="/"
        className="hover:text-foreground transition-colors"
      >
        <Home className="w-4 h-4" />
      </Link>
      
      {items.map((item, index) => (
        <span key={index} className="flex items-center gap-1">
          <ChevronRight className="w-4 h-4" />
          {item.href ? (
            <Link
              href={item.href}
              className="hover:text-foreground transition-colors"
            >
              {item.label}
            </Link>
          ) : (
            <span className="text-foreground font-medium">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

// ==================== 主组件 ====================

export function Header({
  title,
  breadcrumbs = [],
  actions,
  showNotification = true,
  userId = 'default',
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex h-14 items-center gap-4 px-4">
        {/* 左侧：面包屑 */}
        <div className="flex-1 min-w-0">
          {breadcrumbs.length > 0 ? (
            <Breadcrumbs items={breadcrumbs} />
          ) : title ? (
            <h1 className="text-lg font-semibold truncate">{title}</h1>
          ) : null}
        </div>

        {/* 右侧：操作按钮 */}
        <div className="flex items-center gap-2">
          {/* 通知中心 */}
          {showNotification && (
            <NotificationCenter userId={userId} />
          )}

          {/* 自定义操作 */}
          {actions}

          {/* 快捷操作 */}
          <Button size="sm" className="hidden sm:flex">
            <Plus className="w-4 h-4 mr-1" />
            新建
          </Button>

          {/* 用户菜单 */}
          <Button variant="ghost" size="icon">
            <User className="w-5 h-5" />
          </Button>

          {/* 设置 */}
          <Button variant="ghost" size="icon">
            <Settings className="w-5 h-5" />
          </Button>
        </div>
      </div>
    </header>
  );
}

// ==================== 页面标题组件 ====================

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  breadcrumbs?: Breadcrumb[];
}

export function PageHeader({
  title,
  description,
  actions,
  breadcrumbs,
}: PageHeaderProps) {
  return (
    <div className="space-y-4">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <Breadcrumbs items={breadcrumbs} />
      )}
      
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          {description && (
            <p className="text-sm text-muted-foreground mt-1">{description}</p>
          )}
        </div>
        
        {actions && (
          <div className="flex items-center gap-2">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}

// ==================== 导出 ====================
// 组件在定义时已导出
