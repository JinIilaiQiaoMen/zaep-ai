"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Bell,
  Search,
  Settings,
  User,
  ChevronDown,
  Moon,
  Sun,
  ArrowLeft,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { useState, useEffect } from "react";

interface HeaderProps {
  title?: string;
  showBack?: boolean;
}

export function Header({ title, showBack = false }: HeaderProps) {
  const router = useRouter();
  const [isDark, setIsDark] = useState(false);
  const [notifications] = useState([
    { id: 1, title: "新任务已分配", time: "5分钟前", read: false },
    { id: 2, title: "智能体执行完成", time: "10分钟前", read: false },
    { id: 3, title: "系统更新通知", time: "1小时前", read: true },
  ]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    // 检查系统主题偏好
    const darkModeMediaQuery = window.matchMedia(
      "(prefers-color-scheme: dark)"
    );
    setIsDark(darkModeMediaQuery.matches);
  }, []);

  const toggleTheme = () => {
    setIsDark(!isDark);
    document.documentElement.classList.toggle("dark");
  };

  return (
    <header className="sticky top-0 z-50 flex h-16 items-center justify-between border-b border-primary/30 bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/60 px-6 grid-bg">
      {/* Left section - Back button & Title */}
      <div className="flex items-center gap-4">
        {showBack && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
            className="h-8 w-8 transition-all duration-300 hover:bg-primary/10 hover:text-primary hover:neon-glow"
            title="返回"
          >
            <ArrowLeft className="h-4 w-4 transition-colors hover:text-primary" />
          </Button>
        )}
        {title && (
          <h1 className="text-lg font-semibold text-gradient">{title}</h1>
        )}
      </div>

      {/* Center section - Search */}
      <div className="flex-1 max-w-xl mx-8">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-accent" />
          <Input
            type="search"
            placeholder="搜索功能、智能体、任务..."
            className="w-full pl-9 h-9 bg-muted/50 border border-primary/30 transition-all duration-300 focus:border-primary focus:neon-glow focus:outline-none"
          />
          <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 hidden h-5 select-none items-center gap-1 rounded border border-primary/30 bg-muted px-1.5 font-mono text-xs font-medium opacity-100 sm:flex text-accent">
            <span className="text-xs">⌘</span>K
          </kbd>
        </div>
      </div>

      {/* Right section - Actions */}
      <div className="flex items-center gap-2">
        {/* Theme toggle */}
        <Button variant="ghost" size="icon" onClick={toggleTheme} className="transition-all duration-300 hover:bg-primary/10 hover:text-primary hover:neon-glow">
          {isDark ? (
            <Sun className="h-4 w-4 text-accent" />
          ) : (
            <Moon className="h-4 w-4 text-accent" />
          )}
        </Button>

        {/* Notifications */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="relative transition-all duration-300 hover:bg-primary/10 hover:text-primary hover:neon-glow">
              <Bell className="h-4 w-4 transition-colors hover:text-primary" />
              {unreadCount > 0 && (
                <Badge
                  variant="destructive"
                  className="absolute -right-1 -top-1 h-5 min-w-5 rounded-full p-0 flex items-center justify-center text-xs bg-gradient-to-r from-primary to-accent neon-glow-secondary"
                >
                  {unreadCount}
                </Badge>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80 bg-card border border-primary/30">
            <DropdownMenuLabel className="flex items-center justify-between text-gradient">
              通知
              <Badge variant="secondary" className="text-xs bg-primary/20 text-primary">
                {unreadCount} 条未读
              </Badge>
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="border-primary/30" />
            {notifications.map((notification) => (
              <DropdownMenuItem
                key={notification.id}
                className={`flex flex-col items-start gap-1 p-3 transition-all duration-300 hover:bg-primary/10 ${
                  !notification.read ? "bg-primary/20 border-l-2 border-primary" : ""
                }`}
              >
                <span className="font-medium text-sm text-gradient">{notification.title}</span>
                <span className="text-xs text-accent">
                  {notification.time}
                </span>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator className="border-primary/30" />
            <DropdownMenuItem className="justify-center text-primary transition-all duration-300 hover:bg-primary/10 hover:neon-glow">
              查看全部通知
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Settings */}
        <Button variant="ghost" size="icon" className="transition-all duration-300 hover:bg-primary/10 hover:text-primary hover:neon-glow">
          <Settings className="h-4 w-4 transition-colors hover:text-primary" />
        </Button>

        {/* User menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="gap-2 transition-all duration-300 hover:bg-primary/10">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-r from-primary to-accent text-primary-foreground text-sm font-medium neon-glow">
                C
              </div>
              <span className="hidden md:inline-flex text-sm text-gradient">CEO</span>
              <ChevronDown className="h-4 w-4 text-accent" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 bg-card border border-primary/30">
            <DropdownMenuLabel>
              <div className="flex flex-col">
                <span className="text-gradient">CEO</span>
                <span className="text-xs font-normal text-accent">
                  ceo@company.com
                </span>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="border-primary/30" />
            <DropdownMenuItem className="transition-all duration-300 hover:bg-primary/10">
              <User className="mr-2 h-4 w-4 text-accent" />
              个人中心
            </DropdownMenuItem>
            <DropdownMenuItem className="transition-all duration-300 hover:bg-primary/10">
              <Settings className="mr-2 h-4 w-4 text-accent" />
              系统设置
            </DropdownMenuItem>
            <DropdownMenuSeparator className="border-primary/30" />
            <DropdownMenuItem className="text-red-600 transition-all duration-300 hover:bg-destructive/10">
              退出登录
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
