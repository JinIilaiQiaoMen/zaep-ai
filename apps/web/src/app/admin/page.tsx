"use client";

import { useState, useEffect, useCallback } from "react";
import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Users,
  Building2,
  Shield,
  Activity,
  Search,
  UserCheck,
  UserX,
  RefreshCw,
  Settings,
  BarChart3,
  AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface UserItem {
  id: string;
  email: string;
  name: string;
  role: string;
  organizationId?: string;
  status: string;
  createdAt: string;
  lastLoginAt?: string;
}

interface AdminStats {
  totalUsers: number;
  activeUsers: number;
  disabledUsers: number;
  totalOrganizations: number;
  usersByRole: Record<string, number>;
  recentRegistrations: { id: string; email: string; name: string; createdAt: string }[];
}

const ROLE_MAP: Record<string, { label: string; variant: "default" | "secondary" | "outline" }> = {
  super_admin: { label: "超级管理员", variant: "default" },
  admin: { label: "管理员", variant: "default" },
  manager: { label: "经理", variant: "secondary" },
  user: { label: "用户", variant: "outline" },
  viewer: { label: "观察者", variant: "outline" },
};

const STATUS_MAP: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  active: { label: "活跃", variant: "default" },
  disabled: { label: "已禁用", variant: "destructive" },
  deleted: { label: "已删除", variant: "outline" },
};

export default function AdminPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<UserItem[]>([]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");

  const loadStats = useCallback(async () => {
    try {
      const res = await fetch("/api/admin?action=stats");
      if (res.ok) {
        const data = await res.json();
        if (data.success) setStats(data.data);
      }
    } catch {}
  }, []);

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        action: "users",
        page: String(page),
        limit: "20",
        search,
      });
      const res = await fetch(`/api/admin?${params}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setUsers(data.data.users);
          setTotalUsers(data.data.total);
        }
      }
    } catch {} finally {
      setIsLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleUserAction = async (userId: string, action: string) => {
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, userId }),
      });
      if (res.ok) {
        await loadUsers();
        await loadStats();
      }
    } catch {}
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "-";
    return new Date(dateStr).toLocaleDateString("zh-CN");
  };

  const renderOverview = () => (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">总用户数</p>
                <p className="text-2xl font-bold">{stats?.totalUsers || 0}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-green-100 text-green-600 flex items-center justify-center">
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">活跃用户</p>
                <p className="text-2xl font-bold">{stats?.activeUsers || 0}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-red-100 text-red-600 flex items-center justify-center">
                <UserX className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">已禁用</p>
                <p className="text-2xl font-bold">{stats?.disabledUsers || 0}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">组织数</p>
                <p className="text-2xl font-bold">{stats?.totalOrganizations || 0}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {stats?.usersByRole && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Shield className="h-5 w-5" />
              角色分布
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {Object.entries(stats.usersByRole).map(([role, count]) => (
                <div key={role} className="text-center p-3 rounded-lg border">
                  <Badge variant={ROLE_MAP[role]?.variant || "outline"} className="mb-2">
                    {ROLE_MAP[role]?.label || role}
                  </Badge>
                  <p className="text-xl font-bold">{count}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {stats?.recentRegistrations && stats.recentRegistrations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Activity className="h-5 w-5" />
              最近注册
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {stats.recentRegistrations.map((user) => (
                <div key={user.id} className="flex items-center justify-between py-2 border-b last:border-0">
                  <div>
                    <p className="font-medium text-sm">{user.name || user.email}</p>
                    <p className="text-xs text-muted-foreground">{user.email}</p>
                  </div>
                  <span className="text-xs text-muted-foreground">{formatDate(user.createdAt)}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );

  const renderUsers = () => (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="搜索用户（邮箱/姓名）"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="pl-9"
          />
        </div>
        <Button variant="outline" size="sm" onClick={loadUsers} disabled={isLoading}>
          <RefreshCw className={cn("h-3.5 w-3.5 mr-1", isLoading && "animate-spin")} />
          刷新
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="text-left p-3 font-medium">用户</th>
                  <th className="text-left p-3 font-medium">角色</th>
                  <th className="text-left p-3 font-medium">状态</th>
                  <th className="text-left p-3 font-medium">注册时间</th>
                  <th className="text-left p-3 font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-8 text-muted-foreground">
                      暂无用户数据
                    </td>
                  </tr>
                ) : (
                  users.map((user) => (
                    <tr key={user.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="p-3">
                        <div>
                          <p className="font-medium">{user.name || "-"}</p>
                          <p className="text-xs text-muted-foreground">{user.email}</p>
                        </div>
                      </td>
                      <td className="p-3">
                        <Badge variant={ROLE_MAP[user.role]?.variant || "outline"} className="text-xs">
                          {ROLE_MAP[user.role]?.label || user.role}
                        </Badge>
                      </td>
                      <td className="p-3">
                        <Badge variant={STATUS_MAP[user.status]?.variant || "outline"} className="text-xs">
                          {STATUS_MAP[user.status]?.label || user.status}
                        </Badge>
                      </td>
                      <td className="p-3 text-muted-foreground">{formatDate(user.createdAt)}</td>
                      <td className="p-3">
                        <div className="flex items-center gap-1">
                          {user.status === "active" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-xs text-red-600 hover:text-red-700"
                              onClick={() => handleUserAction(user.id, "disable-user")}
                            >
                              禁用
                            </Button>
                          )}
                          {user.status === "disabled" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 text-xs text-green-600 hover:text-green-700"
                              onClick={() => handleUserAction(user.id, "enable-user")}
                            >
                              启用
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>共 {totalUsers} 个用户</span>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            上一页
          </Button>
          <span>第 {page} 页</span>
          <Button variant="outline" size="sm" disabled={users.length < 20} onClick={() => setPage(page + 1)}>
            下一页
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <MainLayout title="管理后台">
      <div className="max-w-6xl mx-auto space-y-6 p-6">
        <div>
          <h1 className="text-2xl font-bold">管理后台</h1>
          <p className="text-muted-foreground">用户管理、系统设置与运维监控</p>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="overview">
              <BarChart3 className="h-4 w-4 mr-1" />
              概览
            </TabsTrigger>
            <TabsTrigger value="users">
              <Users className="h-4 w-4 mr-1" />
              用户管理
            </TabsTrigger>
            <TabsTrigger value="system">
              <Settings className="h-4 w-4 mr-1" />
              系统设置
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-6">
            {renderOverview()}
          </TabsContent>

          <TabsContent value="users" className="mt-6">
            {renderUsers()}
          </TabsContent>

          <TabsContent value="system" className="mt-6">
            <SystemSettings />
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}

function SystemSettings() {
  const [maintenanceEnabled, setMaintenanceEnabled] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState("");

  useEffect(() => {
    fetch("/api/status?action=maintenance")
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setMaintenanceEnabled(data.data.enabled);
          setMaintenanceMessage(data.data.message);
        }
      })
      .catch(() => {});
  }, []);

  const toggleMaintenance = async () => {
    const newState = !maintenanceEnabled;
    try {
      const res = await fetch("/api/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set-maintenance",
          enabled: newState,
          message: maintenanceMessage,
          updatedBy: "admin",
        }),
      });
      if (res.ok) {
        setMaintenanceEnabled(newState);
      }
    } catch {}
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <AlertTriangle className="h-5 w-5" />
            维护模式
          </CardTitle>
          <CardDescription>启用维护模式后，普通用户将看到维护页面</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            <Badge variant={maintenanceEnabled ? "destructive" : "secondary"}>
              {maintenanceEnabled ? "维护中" : "正常运行"}
            </Badge>
            <Button
              variant={maintenanceEnabled ? "default" : "outline"}
              size="sm"
              onClick={toggleMaintenance}
            >
              {maintenanceEnabled ? "关闭维护模式" : "启用维护模式"}
            </Button>
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">维护公告消息</label>
            <Input
              value={maintenanceMessage}
              onChange={(e) => setMaintenanceMessage(e.target.value)}
              placeholder="系统正在维护中，请稍后再试"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Settings className="h-5 w-5" />
            系统信息
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-muted-foreground">系统版本</span>
              <p className="font-medium">0.1.0</p>
            </div>
            <div>
              <span className="text-muted-foreground">运行环境</span>
              <p className="font-medium">{process.env.NODE_ENV || "development"}</p>
            </div>
            <div>
              <span className="text-muted-foreground">技术栈</span>
              <p className="font-medium">Next.js 16 + React 19</p>
            </div>
            <div>
              <span className="text-muted-foreground">数据库</span>
              <p className="font-medium">PostgreSQL / SQLite</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
