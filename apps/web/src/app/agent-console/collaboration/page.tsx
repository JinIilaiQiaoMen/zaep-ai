/**
 * 智能体协作页面
 */

'use client';

import { PageHeader } from '@/components/ui/header';
import { MultiAgentCollaboration } from '@/components/collaboration/multi-agent';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Zap, Users, MessageSquare, Clock, TrendingUp } from 'lucide-react';

export default function CollaborationPage() {
  return (
    <div className="container py-8 space-y-8">
      <PageHeader
        title="多智能体协作"
        description="多智能体协同工作，自动分解任务并分配给最合适的智能体"
        breadcrumbs={[
          { label: '首页', href: '/' },
          { label: '智能体' },
          { label: '协作' },
        ]}
      />

      {/* 功能介绍 */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">智能分解</CardTitle>
            <Zap className="w-4 h-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">AI</div>
            <p className="text-xs text-muted-foreground">
              自动分析需求并分解为可执行任务
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">智能分配</CardTitle>
            <Users className="w-4 h-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">10+</div>
            <p className="text-xs text-muted-foreground">
              多种角色智能体，按需分配任务
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">实时协作</CardTitle>
            <MessageSquare className="w-4 h-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">WebSocket</div>
            <p className="text-xs text-muted-foreground">
              实时任务状态更新，无需刷新页面
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">自动汇总</CardTitle>
            <TrendingUp className="w-4 h-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">100%</div>
            <p className="text-xs text-muted-foreground">
              任务完成后自动汇总结果
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 智能体角色 */}
      <Card>
        <CardHeader>
          <CardTitle>智能体角色</CardTitle>
          <CardDescription>
            系统内置多种专业智能体，覆盖企业运营全流程
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-5">
            <Badge variant="outline" className="justify-center py-2">CEO - 决策层</Badge>
            <Badge variant="outline" className="justify-center py-2">COO - 运营层</Badge>
            <Badge variant="outline" className="justify-center py-2">CTO - 技术层</Badge>
            <Badge variant="outline" className="justify-center py-2">CFO - 财务层</Badge>
            <Badge variant="outline" className="justify-center py-2">产品经理</Badge>
            <Badge variant="outline" className="justify-center py-2">开发者</Badge>
            <Badge variant="outline" className="justify-center py-2">测试工程师</Badge>
            <Badge variant="outline" className="justify-center py-2">设计师</Badge>
            <Badge variant="outline" className="justify-center py-2">市场专员</Badge>
            <Badge variant="outline" className="justify-center py-2">数据分析师</Badge>
          </div>
        </CardContent>
      </Card>

      {/* 协作主界面 */}
      <MultiAgentCollaboration userId="default" />
    </div>
  );
}
