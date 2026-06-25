"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Database, Table, Link2, Shield } from "lucide-react";

export default function GovernancePage() {
  return (
    <MainLayout title="数据治理">
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-4">
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">45</p><p className="text-sm text-muted-foreground">数据表</p></div><Table className="h-8 w-8 text-muted-foreground" /></div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">128</p><p className="text-sm text-muted-foreground">字段数</p></div><Database className="h-8 w-8 text-blue-500" /></div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">23</p><p className="text-sm text-muted-foreground">API接口</p></div><Link2 className="h-8 w-8 text-green-500" /></div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">98%</p><p className="text-sm text-muted-foreground">规范覆盖率</p></div><Shield className="h-8 w-8 text-amber-500" /></div></CardContent></Card>
        </div>

        <Card>
          <CardHeader><CardTitle>数据模型</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-3">
              {["用户数据", "业务数据", "日志数据", "配置数据"].map((model) => (
                <div key={model} className="flex items-center justify-between p-4 rounded-lg border">
                  <span className="font-medium">{model}</span>
                  <Badge variant="outline">已规范</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
