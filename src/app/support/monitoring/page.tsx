"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Activity, Cpu, Database, Wifi, Server, AlertTriangle } from "lucide-react";

export default function MonitoringPage() {
  return (
    <MainLayout title="系统监控">
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-4">
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">45%</p><p className="text-sm text-muted-foreground">CPU使用率</p></div><Cpu className="h-8 w-8 text-green-500" /></div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">62%</p><p className="text-sm text-muted-foreground">内存使用</p></div><Database className="h-8 w-8 text-amber-500" /></div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">89%</p><p className="text-sm text-muted-foreground">磁盘空间</p></div><Server className="h-8 w-8 text-green-500" /></div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">12ms</p><p className="text-sm text-muted-foreground">网络延迟</p></div><Wifi className="h-8 w-8 text-green-500" /></div></CardContent></Card>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>服务状态</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-3">
                {["API服务", "数据库", "缓存服务", "消息队列"].map((service) => (
                  <div key={service} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                    <span className="font-medium">{service}</span>
                    <Badge className="bg-green-100 text-green-600">运行中</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>告警信息</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex items-center gap-3 p-3 rounded-lg bg-amber-50 border border-amber-200">
                  <AlertTriangle className="h-5 w-5 text-amber-500" />
                  <div><p className="font-medium">内存使用率超过60%</p><p className="text-sm text-muted-foreground">2024-03-05 14:30</p></div>
                </div>
                <div className="flex items-center gap-3 p-3 rounded-lg bg-green-50 border border-green-200">
                  <Activity className="h-5 w-5 text-green-500" />
                  <div><p className="font-medium">系统运行正常</p><p className="text-sm text-muted-foreground">最近24小时无异常</p></div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </MainLayout>
  );
}
