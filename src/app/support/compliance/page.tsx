"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Shield, AlertTriangle, CheckCircle, Clock, FileText } from "lucide-react";

export default function CompliancePage() {
  return (
    <MainLayout title="合规审核">
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-4">
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">156</p><p className="text-sm text-muted-foreground">审核总数</p></div><FileText className="h-8 w-8 text-muted-foreground" /></div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">142</p><p className="text-sm text-muted-foreground">已通过</p></div><CheckCircle className="h-8 w-8 text-green-500" /></div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">8</p><p className="text-sm text-muted-foreground">待审核</p></div><Clock className="h-8 w-8 text-amber-500" /></div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">6</p><p className="text-sm text-muted-foreground">风险内容</p></div><AlertTriangle className="h-8 w-8 text-red-500" /></div></CardContent></Card>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>待审核内容</CardTitle>
              <Button variant="outline">查看全部</Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {["营销文案 #123", "产品描述 #456", "社媒帖子 #789"].map((content) => (
                <div key={content} className="flex items-center justify-between p-4 rounded-lg border">
                  <div><h3 className="font-medium">{content}</h3><p className="text-sm text-muted-foreground">需要人工审核</p></div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm">驳回</Button>
                    <Button size="sm">通过</Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
