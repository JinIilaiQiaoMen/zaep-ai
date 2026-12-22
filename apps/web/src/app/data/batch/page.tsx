"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Upload, FileText, Database, AlertCircle } from "lucide-react";
import { useState } from "react";

export default function BatchPage() {
  return (
    <MainLayout title="批量处理">
      <div className="space-y-6">
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-blue-600" />
          <p className="text-sm text-blue-700">
            <strong>演示模式</strong> — 批量数据处理功能需要配置数据源和任务模板后使用。
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Upload className="h-5 w-5" />导入数据</CardTitle></CardHeader>
            <CardContent>
              <p className="text-muted-foreground mb-4">批量导入CSV、Excel或JSON文件到系统中</p>
              <Button variant="outline" className="w-full">选择文件</Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5" />转换模板</CardTitle></CardHeader>
            <CardContent>
              <p className="text-muted-foreground mb-4">定义数据转换规则和映射关系</p>
              <Button variant="outline" className="w-full">新建模板</Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Database className="h-5 w-5" />任务队列</CardTitle></CardHeader>
            <CardContent>
              <p className="text-muted-foreground mb-2">当前队列: <Badge variant="secondary">0</Badge></p>
              <p className="text-xs text-muted-foreground">暂无批量任务</p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader><CardTitle>批量任务记录</CardTitle></CardHeader>
          <CardContent>
            <div className="text-center py-8 text-muted-foreground">
              <Database className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p>暂无批量任务记录</p>
              <p className="text-sm mt-1">点击上方按钮创建您的第一个批量任务</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
