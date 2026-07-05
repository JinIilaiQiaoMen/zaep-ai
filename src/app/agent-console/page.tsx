"use client";

import { usePageTitle } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import {
  Bot,
  MessageSquare,
  Workflow,
  Users,
  ArrowRight,
  Sparkles,
  ClipboardList,
} from "lucide-react";

const menuItems = [
  {
    title: "智能体管理",
    description: "创建、配置和管理AI智能体",
    icon: Bot,
    href: "/agent-console/agents",
    color: "text-blue-600",
    bgColor: "bg-blue-100 dark:bg-blue-900/30",
  },
  {
    title: "对话中心",
    description: "与智能体进行自然语言交互",
    icon: MessageSquare,
    href: "/agent-console/chat",
    color: "text-purple-600",
    bgColor: "bg-purple-100 dark:bg-purple-900/30",
  },
  {
    title: "任务管理",
    description: "查看和管理所有智能体任务",
    icon: ClipboardList,
    href: "/agent-console/tasks",
    color: "text-amber-600",
    bgColor: "bg-amber-100 dark:bg-amber-900/30",
  },
  {
    title: "工作流编排",
    description: "可视化编排自动化工作流程",
    icon: Workflow,
    href: "/agent-console/workflows",
    color: "text-orange-600",
    bgColor: "bg-orange-100 dark:bg-orange-900/30",
  },
  {
    title: "多智能体协作",
    description: "多个智能体协同完成任务",
    icon: Users,
    href: "/agent-console/collaboration",
    color: "text-green-600",
    bgColor: "bg-green-100 dark:bg-green-900/30",
  },
];

export default function AgentConsolePage() {
  const router = useRouter();
  usePageTitle("智能体控制台");

  return (
    <div className="p-6 max-w-6xl mx-auto">
        {/* 头部 */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-lg bg-primary/10">
              <Sparkles className="h-6 w-6 text-primary" />
            </div>
            <h1 className="text-3xl font-bold">智能体控制台</h1>
          </div>
          <p className="text-muted-foreground">
            管理和配置您的AI智能体团队
          </p>
        </div>

        {/* 功能卡片 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {menuItems.map((item) => (
            <Card
              key={item.href}
              className="cursor-pointer hover:shadow-lg transition-all duration-200 hover:border-primary/50"
              onClick={() => router.push(item.href)}
            >
              <CardHeader className="flex flex-row items-center gap-4">
                <div className={`p-3 rounded-lg ${item.bgColor}`}>
                  <item.icon className={`h-6 w-6 ${item.color}`} />
                </div>
                <div className="flex-1">
                  <CardTitle className="text-lg">{item.title}</CardTitle>
                  <CardDescription>{item.description}</CardDescription>
                </div>
                <ArrowRight className="h-5 w-5 text-muted-foreground" />
              </CardHeader>
            </Card>
          ))}
        </div>

        {/* 快捷操作 */}
        <div className="mt-8">
          <h2 className="text-xl font-semibold mb-4">快捷操作</h2>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => router.push("/agent-console/chat")}>
              <MessageSquare className="h-4 w-4 mr-2" />
              开始新对话
            </Button>
            <Button variant="outline" onClick={() => router.push("/agent-console/agents")}>
              <Bot className="h-4 w-4 mr-2" />
              创建智能体
            </Button>
            <Button variant="outline" onClick={() => router.push("/agent-console/workflows")}>
              <Workflow className="h-4 w-4 mr-2" />
              创建工作流
            </Button>
          </div>
        </div>

      </div>
  );
}
