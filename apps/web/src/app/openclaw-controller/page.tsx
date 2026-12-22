"use client";

import { useEffect, useState } from 'react';
import { getAppBaseUrl } from '@/lib/app-url';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Bot, 
  Zap, 
  Code2, 
  Copy, 
  Check, 
  ArrowLeft, 
  ArrowRight,
  ExternalLink,
  Settings,
  Terminal,
  BookOpen,
  Cpu,
  Network,
  Workflow,
  Database,
  MessageSquare,
  FileJson,
  Loader2,
  FlaskConical
} from 'lucide-react';
import { MainLayout } from '@/components/layout';

interface ToolFunction {
  name: string;
  description: string;
  parameters: Record<string, any>;
}

interface Tool {
  type: string;
  function: ToolFunction;
}

interface ToolsByCategory {
  [key: string]: Tool[];
}

export default function ToolsCenterPage() {
  const router = useRouter();
  const [tools, setTools] = useState<Tool[]>([]);
  const [toolsByCategory, setToolsByCategory] = useState<ToolsByCategory>({});
  const [categories, setCategories] = useState<string[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);
  
  useEffect(() => {
    setMounted(true);
    loadTools();
  }, []);

  const loadTools = async () => {
    try {
      const response = await fetch('/api/openclaw/controller');
      const data = await response.json();
      if (data.success) {
        setTools(data.tools || []);
        setToolsByCategory(data.toolsByCategory || {});
        setCategories(data.categories || []);
      }
    } catch (error) {
      console.error('加载工具列表失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  };

  // 避免服务端渲染时的 hydration 错误
  const baseUrl = mounted && typeof window !== 'undefined' 
    ? window.location.origin 
    : getAppBaseUrl();

  const categoryIcons: Record<string, any> = {
    agent: Bot,
    task: Workflow,
    workflow: Network,
    knowledge: Database,
    ai: Cpu,
    crawler: Terminal,
    publish: ExternalLink,
    system: Settings,
  };

  const categoryNames: Record<string, string> = {
    agent: '智能体管理',
    task: '任务管理',
    workflow: '工作流管理',
    knowledge: '知识库管理',
    ai: 'AI 能力',
    crawler: '数据采集',
    publish: '内容发布',
    system: '系统状态',
  };

  // OpenClaw 配置示例
  const openclawConfig = {
    "name": "ZAEP Controller",
    "base_url": `${baseUrl}/api/openclaw/controller`,
    "description": "智元企业AI中台 - OpenClaw 中央控制器",
    "tools_endpoint": `${baseUrl}/api/openclaw/controller`,
    "auth": {
      "type": "api_key",
      "header": "X-API-Key"
    }
  };

  // 环境变量配置
  const envConfig = `# OpenClaw 集成配置
OPENCLAW_ENABLED=true
OPENCLAW_BASE_URL=${baseUrl}
OPENCLAW_API_KEY=your-openclaw-api-key
OPENCLAW_WEBHOOK_URL=https://your-openclaw-instance.com/webhook`;

  // 调用示例
  const callExample = `// 调用示例：获取智能体列表
const response = await fetch('${baseUrl}/api/openclaw/controller', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-API-Key': 'your-api-key',
  },
  body: JSON.stringify({
    tool_name: 'list_agents',
    parameters: {}
  })
});

const result = await response.json();
// // console.log('智能体列表:', result.data);`;

  return (
    <MainLayout title="工具中心">
      <div className="space-y-6">
        {/* 返回按钮和标题 */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                onClick={() => router.push('/openclaw-integration')}
                className="text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="h-4 w-4 mr-2" />
                返回集成配置
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="gap-1">
                <Zap className="h-3 w-3" />
                {tools.length} 个可用工具
              </Badge>
            </div>
          </div>

          {/* 实验标记横幅 */}
          <div className="border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 mt-0.5">
                <FlaskConical className="h-5 w-5 text-amber-600 dark:text-amber-500" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-amber-800 dark:text-amber-400 mb-1">实验模块</h3>
                <p className="text-sm text-amber-700 dark:text-amber-300 mb-3">
                  此页面为 OpenClaw 框架集成实验单元，已从主导航隐藏，仅供开发测试使用。系统主功能已迁移至智能体控制台。
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => router.push('/agent-console')}
                  className="border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50"
                >
                  前往智能体控制台
                  <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* 架构说明 */}
        <Card className="border-primary/20 bg-gradient-to-br from-primary/5 to-transparent">
          <CardHeader>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Network className="h-6 w-6" />
              </div>
              <div>
                <CardTitle>工具中心架构</CardTitle>
                <CardDescription>
                  OpenClaw 作为底层控制层，统一调度系统所有功能模块
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-3 text-sm">
              <div className="rounded-lg border p-4 space-y-2">
                <div className="flex items-center gap-2 font-medium">
                  <MessageSquare className="h-4 w-4 text-primary" />
                  用户层
                </div>
                <p className="text-muted-foreground">
                  飞书、企业微信、钉钉、Web 等多渠道接入
                </p>
              </div>
              <div className="rounded-lg border border-primary/50 bg-primary/5 p-4 space-y-2">
                <div className="flex items-center gap-2 font-medium text-primary">
                  <Bot className="h-4 w-4" />
                  OpenClaw 控制层
                </div>
                <p className="text-muted-foreground">
                  智能路由、意图识别、工具调用、上下文管理
                </p>
              </div>
              <div className="rounded-lg border p-4 space-y-2">
                <div className="flex items-center gap-2 font-medium">
                  <Database className="h-4 w-4 text-primary" />
                  系统功能层
                </div>
                <p className="text-muted-foreground">
                  智能体、任务、工作流、知识库、AI 能力
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 配置选项卡 */}
        <Tabs defaultValue="tools" className="space-y-4">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="tools">工具列表</TabsTrigger>
            <TabsTrigger value="config">集成配置</TabsTrigger>
            <TabsTrigger value="example">调用示例</TabsTrigger>
            <TabsTrigger value="guide">接入指南</TabsTrigger>
          </TabsList>

          {/* 工具列表 */}
          <TabsContent value="tools" className="space-y-4">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : categories.length === 0 ? (
              <Card>
                <CardContent className="flex flex-col items-center justify-center py-12">
                  <Settings className="h-12 w-12 text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">暂无可用工具</p>
                </CardContent>
              </Card>
            ) : (
              categories.map((category) => {
                const categoryTools = toolsByCategory[category] || [];
                const Icon = categoryIcons[category] || Settings;
                return (
                  <Card key={category}>
                    <CardHeader className="pb-3">
                      <div className="flex items-center gap-2">
                        <Icon className="h-5 w-5 text-primary" />
                        <CardTitle className="text-lg">
                          {categoryNames[category] || category}
                        </CardTitle>
                        <Badge variant="secondary">{categoryTools.length}</Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {categoryTools.map((tool, index) => {
                          const toolName = tool?.function?.name || `unknown-${index}`;
                          const toolDesc = tool?.function?.description || '无描述';
                          return (
                            <div
                              key={toolName}
                              className="flex items-start justify-between rounded-lg border p-3"
                            >
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <code className="text-sm font-mono text-primary">
                                    {toolName}
                                  </code>
                                </div>
                                <p className="text-sm text-muted-foreground">
                                  {toolDesc}
                                </p>
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => copyToClipboard(toolName, toolName)}
                              >
                                {copied === toolName ? (
                                  <Check className="h-4 w-4" />
                                ) : (
                                  <Copy className="h-4 w-4" />
                                )}
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </TabsContent>

          {/* 集成配置 */}
          <TabsContent value="config" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <FileJson className="h-5 w-5" />
                  OpenClaw 配置文件
                </CardTitle>
                <CardDescription>
                  将此配置导入到您的 OpenClaw 实例中
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <pre className="overflow-x-auto rounded-lg bg-muted p-4 text-sm">
                  {JSON.stringify(openclawConfig, null, 2)}
                </pre>
                <Button
                  variant="outline"
                  onClick={() => copyToClipboard(JSON.stringify(openclawConfig, null, 2), 'config')}
                >
                  {copied === 'config' ? (
                    <>
                      <Check className="h-4 w-4 mr-2" />
                      已复制
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 mr-2" />
                      复制配置
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Terminal className="h-5 w-5" />
                  环境变量配置
                </CardTitle>
                <CardDescription>
                  在您的 OpenClaw 实例中设置这些环境变量
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <pre className="overflow-x-auto rounded-lg bg-muted p-4 text-sm">
                  {envConfig}
                </pre>
                <Button
                  variant="outline"
                  onClick={() => copyToClipboard(envConfig, 'env')}
                >
                  {copied === 'env' ? (
                    <>
                      <Check className="h-4 w-4 mr-2" />
                      已复制
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 mr-2" />
                      复制配置
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* 调用示例 */}
          <TabsContent value="example" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Code2 className="h-5 w-5" />
                  API 调用示例
                </CardTitle>
                <CardDescription>
                  从 OpenClaw 调用系统功能的代码示例
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <pre className="overflow-x-auto rounded-lg bg-muted p-4 text-sm">
                  {callExample}
                </pre>
                <Button
                  variant="outline"
                  onClick={() => copyToClipboard(callExample, 'example')}
                >
                  {copied === 'example' ? (
                    <>
                      <Check className="h-4 w-4 mr-2" />
                      已复制
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 mr-2" />
                      复制代码
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>

            {/* 常用调用示例 */}
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">创建并分配任务</CardTitle>
                </CardHeader>
                <CardContent>
                  <pre className="overflow-x-auto rounded-lg bg-muted p-3 text-xs">
{`// 1. 创建任务
const task = await fetch('/api/openclaw/controller', {
  method: 'POST',
  body: JSON.stringify({
    tool_name: 'create_task',
    parameters: {
      title: '新功能开发',
      priority: 'high'
    }
  })
});

// 2. 分配给智能体
await fetch('/api/openclaw/controller', {
  method: 'POST',
  body: JSON.stringify({
    tool_name: 'assign_task',
    parameters: {
      task_id: task.id,
      agent_id: 'agent-cto'
    }
  })
});`}
                  </pre>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">执行工作流</CardTitle>
                </CardHeader>
                <CardContent>
                  <pre className="overflow-x-auto rounded-lg bg-muted p-3 text-xs">
{`// 执行多智能体协作工作流
const result = await fetch('/api/openclaw/controller', {
  method: 'POST',
  body: JSON.stringify({
    tool_name: 'execute_workflow',
    parameters: {
      workflow_id: 'multi-agent-collab',
      inputs: {
        task: '产品设计评审',
        participants: ['product', 'design', 'tech']
      }
    }
  })
});`}
                  </pre>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* 接入指南 */}
          <TabsContent value="guide" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5" />
                  快速接入指南
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-4">
                  <div className="flex gap-4">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                      1
                    </div>
                    <div className="space-y-2 flex-1">
                      <h3 className="font-medium">部署 OpenClaw 实例</h3>
                      <p className="text-sm text-muted-foreground">
                        按照 OpenClaw 官方文档部署您的 OpenClaw 实例
                      </p>
                      <Button variant="outline" size="sm" asChild>
                        <a href="https://docs.openclaw.ai/zh-CN" target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="h-4 w-4 mr-2" />
                          查看 OpenClaw 文档
                        </a>
                      </Button>
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                      2
                    </div>
                    <div className="space-y-2 flex-1">
                      <h3 className="font-medium">配置工具连接</h3>
                      <p className="text-sm text-muted-foreground">
                        在 OpenClaw 中添加 ZAEP 系统作为工具提供者，使用上面的配置文件
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                      3
                    </div>
                    <div className="space-y-2 flex-1">
                      <h3 className="font-medium">配置 AI 模型</h3>
                      <p className="text-sm text-muted-foreground">
                        在 OpenClaw 中配置您想使用的 AI 模型（DeepSeek、豆包、千问等）
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                      4
                    </div>
                    <div className="space-y-2 flex-1">
                      <h3 className="font-medium">接入消息渠道</h3>
                      <p className="text-sm text-muted-foreground">
                        配置飞书、企业微信、钉钉等消息渠道，即可开始使用
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-4">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-medium">
                      5
                    </div>
                    <div className="space-y-2 flex-1">
                      <h3 className="font-medium">开始对话</h3>
                      <p className="text-sm text-muted-foreground">
                        在配置好的渠道中发送消息，OpenClaw 将智能调用系统功能
                      </p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 常见问题 */}
            <Card>
              <CardHeader>
                <CardTitle>常见问题</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <h4 className="font-medium">Q: OpenClaw 和系统是什么关系？</h4>
                  <p className="text-sm text-muted-foreground">
                    A: OpenClaw 是控制层，负责理解用户意图并调用系统功能。系统提供具体的业务能力（智能体、任务、工作流等）。
                  </p>
                </div>
                <div className="space-y-2">
                  <h4 className="font-medium">Q: 支持哪些 AI 模型？</h4>
                  <p className="text-sm text-muted-foreground">
                    A: OpenClaw 支持 DeepSeek、豆包、千问、Kimi、MiniMax 等国内外主流模型，您可以在 OpenClaw 中自由配置。
                  </p>
                </div>
                <div className="space-y-2">
                  <h4 className="font-medium">Q: 数据安全如何保障？</h4>
                  <p className="text-sm text-muted-foreground">
                    A: OpenClaw 可以私有化部署，所有数据都在您的服务器上。系统间的通信通过 API Key 认证。
                  </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
}
