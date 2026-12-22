"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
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
import { NotificationCenter } from "@/components/NotificationCenter";
import { useAuth } from "@/components/AuthProvider";

const ROLE_LABELS: Record<string, string> = {
  super_admin: "超级管理员",
  admin: "管理员",
  manager: "管理者",
  user: "普通用户",
  viewer: "访客",
  service: "服务账号",
};

interface HeaderProps {
  title?: string;
  showBack?: boolean;
}

export function Header({ title, showBack = false }: HeaderProps) {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const darkModeMediaQuery = window.matchMedia(
      "(prefers-color-scheme: dark)"
    );
    setIsDark(darkModeMediaQuery.matches);
  }, []);

  const toggleTheme = () => {
    setIsDark(!isDark);
    document.documentElement.classList.toggle("dark");
  };

  const displayName = user?.name || user?.email?.split("@")[0] || "未登录";
  const roleLabel = user ? ROLE_LABELS[user.role] || user.role : "";
  const initial = (user?.name || user?.email || "?").charAt(0).toUpperCase();
  const canManage = user?.role === "super_admin" || user?.role === "admin";

  const handleLogout = () => {
    logout();
    router.replace("/login");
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
        <NotificationCenter userId={user?.id || "default"} />

        {/* Settings */}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => router.push("/system-monitor")}
          className="transition-all duration-300 hover:bg-primary/10 hover:text-primary hover:neon-glow"
          title="系统设置"
        >
          <Settings className="h-4 w-4 transition-colors hover:text-primary" />
        </Button>

        {/* User menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="gap-2 transition-all duration-300 hover:bg-primary/10">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-r from-primary to-accent text-primary-foreground text-sm font-medium neon-glow">
                {initial}
              </div>
              <span className="hidden md:inline-flex text-sm text-gradient">{displayName}</span>
              <ChevronDown className="h-4 w-4 text-accent" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 bg-card border border-primary/30">
            <DropdownMenuLabel>
              <div className="flex flex-col">
                <span className="text-gradient">{displayName}</span>
                <span className="text-xs font-normal text-accent">
                  {user?.email ?? "未登录"}
                </span>
                {roleLabel && (
                  <span className="mt-1 text-xs font-normal text-muted-foreground">
                    {roleLabel}
                  </span>
                )}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="border-primary/30" />
            {canManage && (
              <>
                <DropdownMenuItem
                  onClick={() => router.push("/admin")}
                  className="transition-all duration-300 hover:bg-primary/10"
                >
                  <User className="mr-2 h-4 w-4 text-accent" />
                  个人中心
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => router.push("/system-monitor")}
                  className="transition-all duration-300 hover:bg-primary/10"
                >
                  <Settings className="mr-2 h-4 w-4 text-accent" />
                  系统设置
                </DropdownMenuItem>
                <DropdownMenuSeparator className="border-primary/30" />
              </>
            )}
            <DropdownMenuItem
              onClick={handleLogout}
              className="text-red-600 transition-all duration-300 hover:bg-destructive/10"
            >
              退出登录
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
