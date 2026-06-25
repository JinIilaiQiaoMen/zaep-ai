"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Layers, Upload, Download, Play } from "lucide-react";

export default function BatchPage() {
  return (
    <MainLayout title="批量采集">
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader><CardTitle className="text-base">URL批量导入</CardTitle></CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">批量导入URL列表，自动采集</p>
              <Button variant="outline" className="w-full gap-2"><Upload className="h-4 w-4" />上传文件</Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">模板采集</CardTitle></CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">使用预设模板快速配置</p>
              <Button variant="outline" className="w-full gap-2"><Play className="h-4 w-4" />选择模板</Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">任务队列</CardTitle></CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-4">查看批量任务执行状态</p>
              <Badge variant="secondary" className="w-full justify-center py-2">队列: 8 个任务</Badge>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader><CardTitle>批量任务列表</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center justify-between p-4 rounded-lg border">
                  <div><h3 className="font-medium">批量任务 #{i}</h3><p className="text-sm text-muted-foreground">100 个URL</p></div>
                  <div className="flex items-center gap-2">
                    <Badge>{i === 1 ? "执行中" : "已完成"}</Badge>
                    <Button variant="ghost" size="icon"><Download className="h-4 w-4" /></Button>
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
