"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Database, Users, FileText, Shield, Settings, AlertCircle } from "lucide-react";
import { useState } from "react";

const DEMO_GOV = {
  models: 45,
  policies: 128,
  audits: 23,
  compliance: 98,
  dataModels: [
    { name: "用户数据", status: "active", accessLevel: "restricted" },
    { name: "业务数据", status: "active", accessLevel: "internal" },
    { name: "日志数据", status: "active", accessLevel: "admin" },
    { name: "配置数据", status: "active", accessLevel: "admin" },
  ],
};

export default function GovernancePage() {
  const [data] = useState(DEMO_GOV);

  return (
    <MainLayout title="数据治理">
      <div className="space-y-6">
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-blue-600" />
          <p className="text-sm text-blue-700">
            <strong>演示模式</strong> — 当前展示示例数据。接入数据治理系统后可显示真实治理数据。
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{data.models}</p>
                  <p className="text-sm text-muted-foreground">数据模型</p>
                </div>
                <Database className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{data.policies}</p>
                  <p className="text-sm text-muted-foreground">治理策略</p>
                </div>
                <Shield className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{data.audits}</p>
                  <p className="text-sm text-muted-foreground">审计记录</p>
                </div>
                <FileText className="h-8 w-8 text-amber-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-green-600">{data.compliance}%</p>
                  <p className="text-sm text-muted-foreground">合规率</p>
                </div>
                <Settings className="h-8 w-8 text-purple-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader><CardTitle>数据模型概览</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-3">
              {data.dataModels.map((model) => (
                <div key={model.name} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">{model.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{model.accessLevel}</Badge>
                    <Badge className="bg-green-100 text-green-600">{model.status}</Badge>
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
