"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DollarSign, FileText, CheckCircle, Clock, Download } from "lucide-react";

export default function SalaryPage() {
  return (
    <MainLayout title="薪资管理">
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-4">
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">¥156万</p><p className="text-sm text-muted-foreground">本月薪资总额</p></div><DollarSign className="h-8 w-8 text-muted-foreground" /></div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">152</p><p className="text-sm text-muted-foreground">已发放</p></div><CheckCircle className="h-8 w-8 text-green-500" /></div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">4</p><p className="text-sm text-muted-foreground">待审批</p></div><Clock className="h-8 w-8 text-amber-500" /></div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">12</p><p className="text-sm text-muted-foreground">异常提醒</p></div><FileText className="h-8 w-8 text-red-500" /></div></CardContent></Card>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>薪资发放记录</CardTitle>
              <Button variant="outline" className="gap-2"><Download className="h-4 w-4" />导出报表</Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {["2024年3月", "2024年2月", "2024年1月"].map((month, i) => (
                <div key={month} className="flex items-center justify-between p-4 rounded-lg border">
                  <div><h3 className="font-medium">{month}</h3><p className="text-sm text-muted-foreground">{[152, 150, 148][i]} 人</p></div>
                  <div className="flex items-center gap-4">
                    <span className="font-medium">¥{[1560000, 1530000, 1500000][i].toLocaleString()}</span>
                    <Badge variant="default">已发放</Badge>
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
