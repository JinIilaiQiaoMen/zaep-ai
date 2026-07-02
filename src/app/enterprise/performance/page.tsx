"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from "recharts";
import { TrendingUp, TrendingDown, Award, Target, Users, AlertCircle } from "lucide-react";
import { useState, useEffect } from "react";

const DEMO_PERF_DATA = {
  completionRate: 92,
  topPerformers: 8,
  avgScore: 87.5,
  reviewPending: 5,
  departments: [
    { name: "技术部", score: 95, employees: 12 },
    { name: "销售部", score: 92, employees: 10 },
    { name: "产品部", score: 88, employees: 8 },
    { name: "运营部", score: 85, employees: 6 },
  ],
  monthlyScores: [
    { month: "1月", avg: 86 },
    { month: "2月", avg: 88 },
    { month: "3月", avg: 85 },
    { month: "4月", avg: 89 },
    { month: "5月", avg: 91 },
    { month: "6月", avg: 87 },
  ],
};

export default function PerformancePage() {
  const [data] = useState(DEMO_PERF_DATA);

  return (
    <MainLayout title="绩效管理">
      <div className="space-y-6">
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-blue-600" />
          <p className="text-sm text-blue-700">
            <strong>演示模式</strong> — 当前展示示例数据。接入企业HR系统后可显示真实绩效考核数据。
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-green-600">{data.completionRate}%</p>
                  <p className="text-sm text-muted-foreground">考核完成率</p>
                </div>
                <TrendingUp className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{data.topPerformers}</p>
                  <p className="text-sm text-muted-foreground">优秀员工</p>
                </div>
                <Award className="h-8 w-8 text-yellow-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-blue-600">{data.avgScore}</p>
                  <p className="text-sm text-muted-foreground">平均分数</p>
                </div>
                <Target className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-amber-600">{data.reviewPending}</p>
                  <p className="text-sm text-muted-foreground">待审核</p>
                </div>
                <Users className="h-8 w-8 text-amber-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>部门考核分数</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-4">
                {data.departments.map((dept) => (
                  <div key={dept.name} className="space-y-1">
                    <div className="flex justify-between text-sm">
                      <span>{dept.name}</span>
                      <span className="font-medium">{dept.score}分</span>
                    </div>
                    <Progress value={dept.score} className="h-2" />
                    <p className="text-xs text-muted-foreground">{dept.employees} 人</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>月度平均分趋势</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={data.monthlyScores}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis domain={[80, 100]} />
                  <Tooltip />
                  <Line type="monotone" dataKey="avg" stroke="#3b82f6" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      </div>
    </MainLayout>
  );
}
