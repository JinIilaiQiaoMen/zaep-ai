"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle, Shield, FileCheck, AlertTriangle, AlertCircle } from "lucide-react";
import { useState } from "react";

const DEMO_COMPLIANCE = {
  totalPolicies: 156,
  activePolicies: 142,
  pendingReview: 8,
  violations: 6,
  reviewItems: ["营销文案 #123", "产品描述 #456", "社媒帖子 #789"],
};

export default function CompliancePage() {
  const [data] = useState(DEMO_COMPLIANCE);

  return (
    <MainLayout title="合规管理">
      <div className="space-y-6">
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-blue-600" />
          <p className="text-sm text-blue-700">
            <strong>演示模式</strong> — 当前展示示例数据。接入合规管理系统后可显示真实合规数据。
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{data.totalPolicies}</p>
                  <p className="text-sm text-muted-foreground">总策略数</p>
                </div>
                <Shield className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-green-600">{data.activePolicies}</p>
                  <p className="text-sm text-muted-foreground">有效策略</p>
                </div>
                <CheckCircle className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-amber-600">{data.pendingReview}</p>
                  <p className="text-sm text-muted-foreground">待审核</p>
                </div>
                <FileCheck className="h-8 w-8 text-amber-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-red-600">{data.violations}</p>
                  <p className="text-sm text-muted-foreground">违规数</p>
                </div>
                <AlertTriangle className="h-8 w-8 text-red-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader><CardTitle>待审核内容</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {data.reviewItems.map((item, i) => (
                <div key={i} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                  <span>{item}</span>
                  <Badge variant="outline" className="border-amber-500 text-amber-600">待审核</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
