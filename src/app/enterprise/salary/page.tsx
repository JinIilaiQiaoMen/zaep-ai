"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { DollarSign, Users, TrendingUp, Calendar, AlertCircle } from "lucide-react";
import { useState } from "react";

const DEMO_SALARY = {
  totalPayroll: 1560000,
  employees: 152,
  avgSalary: 10300,
  departments: 4,
  monthlyPayroll: [
    { month: "2024年1月", total: 1480000, employees: 148 },
    { month: "2024年2月", total: 1520000, employees: 150 },
    { month: "2024年3月", total: 1560000, employees: 152 },
  ],
};

export default function SalaryPage() {
  const [data] = useState(DEMO_SALARY);

  return (
    <MainLayout title="薪酬管理">
      <div className="space-y-6">
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-blue-600" />
          <p className="text-sm text-blue-700">
            <strong>演示模式</strong> — 当前展示示例数据。接入企业薪酬系统后可显示真实工资数据。
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{(data.totalPayroll / 10000).toFixed(0)}万</p>
                  <p className="text-sm text-muted-foreground">月度薪酬总额</p>
                </div>
                <DollarSign className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{data.employees}</p>
                  <p className="text-sm text-muted-foreground">员工总数</p>
                </div>
                <Users className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">¥{data.avgSalary.toLocaleString()}</p>
                  <p className="text-sm text-muted-foreground">人均薪酬</p>
                </div>
                <TrendingUp className="h-8 w-8 text-purple-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{data.departments}</p>
                  <p className="text-sm text-muted-foreground">部门数</p>
                </div>
                <Calendar className="h-8 w-8 text-amber-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader><CardTitle>月度薪酬趋势</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={data.monthlyPayroll}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="total" fill="#3b82f6" name="薪酬总额" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
