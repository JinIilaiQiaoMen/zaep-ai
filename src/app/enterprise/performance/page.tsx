"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { TrendingUp, Target, Award, Users } from "lucide-react";

export default function PerformancePage() {
  return (
    <MainLayout title="绩效管理">
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-4">
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">89%</p><p className="text-sm text-muted-foreground">平均绩效</p></div><TrendingUp className="h-8 w-8 text-green-500" /></div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">45</p><p className="text-sm text-muted-foreground">优秀员工</p></div><Award className="h-8 w-8 text-amber-500" /></div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">12</p><p className="text-sm text-muted-foreground">待评估</p></div><Target className="h-8 w-8 text-blue-500" /></div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="flex items-center justify-between"><div><p className="text-2xl font-bold">98%</p><p className="text-sm text-muted-foreground">完成率</p></div><Users className="h-8 w-8 text-muted-foreground" /></div></CardContent></Card>
        </div>

        <Card>
          <CardHeader><CardTitle>部门绩效排名</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-4">
              {["技术部", "销售部", "产品部", "运营部"].map((dept, i) => (
                <div key={dept} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{dept}</span>
                    <span className="text-sm">{[95, 92, 88, 85][i]}%</span>
                  </div>
                  <Progress value={[95, 92, 88, 85][i]} />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
