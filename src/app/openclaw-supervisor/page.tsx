"use client";

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Bot,
  Code2,
  TestTube2,
  Hammer,
  FileText,
  History,
  Play,
  CheckCircle,
  XCircle,
  Loader2,
  Zap,
  Database,
  Users,
  Clock,
  ArrowLeft,
  FlaskConical,
  ArrowRight,
} from 'lucide-react';
import { apiPost } from '@/lib/api';
import { toast } from '@/components/Toast';

interface Command {
  type: string;
  params: Record<string, any>;
  success?: boolean;
  data?: any;
  error?: string;
  message?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  commands?: Command[];
  timestamp: Date;
}

interface ProjectStatus {
  agents: number;
  tasks: number;
  buildStatus: 'success' | 'failed' | 'building';
  lastBuildTime: string;
}

export default function OpenClawSupervisorPanel() {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [projectStatus, setProjectStatus] = useState({
    agents: 0,
    tasks: 0,
    buildStatus: 'success',
    lastBuildTime: '',
  });

  // 模拟项目状态
  useEffect(() => {
    loadProjectStatus();
  }, []);

  const loadProjectStatus = async () => {
    try {
      const [agentsRes, tasksRes] = await Promise.all([
        fetch('/api/agents'),
        fetch('/api/tasks'),
      ]);

      if (agentsRes.ok && tasksRes.ok) {
        const agents = await agentsRes.json();
        const tasks = await tasksRes.json();

        setProjectStatus({
          agents: agents.length || 0,
          tasks: tasks.length || 0,
          buildStatus: 'success',
          lastBuildTime: new Date().toISOString(),
        });
      }
    } catch (error) {
      console.error('加载项目状态失败:', error);
    }
  };

  const handleSendMessage = async () => {
    if (!input.trim() || loading) return;

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setLoading(true);

    try {
      // 解析用户输入，提取指令
      const commands = parseUserInput(input);

      if (commands.length > 0) {
        // 执行指令
        const response = await apiPost('/api/openclaw/execute', {
          commands,
          apiKey: process.env.NEXT_PUBLIC_OPENCLAW_API_KEY || '',
        });

        const responseAny = response as any;

        const assistantMessage: ChatMessage = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: generateResponseContent(responseAny),
          commands: responseAny.results || [],
          timestamp: new Date(),
        };

        setMessages(prev => [...prev, assistantMessage]);

        // 更新项目状态
        if (responseAny.success) {
          await loadProjectStatus();
        }
      } else {
        // 自然语言对话，调用AI接口
        const aiResponse = await handleAIChat(input);
        
        const assistantMessage: ChatMessage = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: aiResponse,
          timestamp: new Date(),
        };

        setMessages(prev => [...prev, assistantMessage]);
      }
    } catch (error) {
      toast.error('执行失败');
      console.error(error);

      const errorMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: '执行失败，请检查输入是否正确。',
        timestamp: new Date(),
      };

      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setLoading(false);
    }
  };

  /**
   * 调用AI接口处理自然语言对话
   * 优先使用 OpenClaw 实例，如果未配置则使用本地 AI
   */
  const handleAIChat = async (userInput: string): Promise<string> => {
    try {
      // 尝试获取 OpenClaw 配置
      let openclawConfig: { webhookUrl: string; apiKey: string } | null = null;
      try {
        const configRes = await fetch('/api/openclaw/config');
        const configData = await configRes.json();
        if (configData.config?.webhookUrl && configData.config?.apiKey) {
          openclawConfig = configData.config;
        }
      } catch {
        // OpenClaw 未配置，使用本地 AI
      }

      // 如果配置了 OpenClaw，调用 OpenClaw 实例
      if (openclawConfig) {
        return await callOpenClaw(userInput, openclawConfig);
      }

      // 否则使用本地 AI（通过中央控制器获取数据）
      return await callLocalAI(userInput);
    } catch (error: any) {
      const isAuthError = error?.message?.includes('401') || 
                          error?.message?.includes('Unauthorized') || 
                          error?.message?.includes('API key') ||
                          error?.message?.includes('API_MASTER_KEY') ||
                          error?.message?.includes('SKIP_AUTH');
      
      if (!isAuthError) {
        console.error('AI对话失败:', error);
      }
      
      if (isAuthError) {
        return 'AI 服务需要认证。请在环境变量中配置 API_MASTER_KEY，或设置 SKIP_AUTH=true 跳过认证（仅限开发环境）。';
      }
      return `处理您的请求时出现错误：${error?.message || '未知错误'}。请稍后重试。`;
    }
  };

  /**
   * 调用 OpenClaw 实例
   */
  const callOpenClaw = async (
    userInput: string,
    config: { webhookUrl: string; apiKey: string }
  ): Promise<string> => {
    try {
      const response = await fetch(config.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          message: userInput,
          context: {
            source: 'zaep-supervisor',
            projectStatus,
          },
        }),
      });

      if (!response.ok) {
        throw new Error('OpenClaw 调用失败');
      }

      const data = await response.json();
      return data.response || data.message || '收到响应，但格式不正确';
    } catch (error) {
      console.error('OpenClaw 调用失败:', error);
      // 降级到本地 AI
      return await callLocalAI(userInput);
    }
  };

  /**
   * 使用本地 AI（通过中央控制器）
   */
  const callLocalAI = async (userInput: string): Promise<string> => {
    let agents: any[] = [];
    let tasks: any[] = [];

    try {
      const [agentsRes, tasksRes] = await Promise.all([
        fetch('/api/openclaw/controller', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tool_name: 'list_agents', parameters: {} }),
        }).then(r => r.json()).catch(() => ({ data: { agents: [] } })),
        fetch('/api/openclaw/controller', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tool_name: 'list_tasks', parameters: {} }),
        }).then(r => r.json()).catch(() => ({ data: [] })),
      ]);
      
      agents = agentsRes.data?.agents || agentsRes.data || [];
      tasks = tasksRes.data || [];
    } catch {
      // 数据获取失败时使用空数据
    }
    
    // 格式化智能体列表
    const agentsInfo = agents.length > 0 
      ? agents.map((a: any, i: number) => `${i + 1}. ${a.name || a.id} (${a.role || a.type || '未分类'})`).join('\n')
      : '暂无智能体';
    
    // 格式化任务列表
    const tasksInfo = tasks.length > 0 
      ? tasks.map((t: any, i: number) => `${i + 1}. ${t.title || t.name || t.id} - 状态: ${t.status || '未知'}${t.assignedAgentId ? ` (已分配)` : ''}`).join('\n')
      : '暂无任务';

    // 构建系统提示词
    const systemContext = `你是 OpenClaw 主管助手，由 OpenClaw 平台驱动的项目管理 AI 助手。

当前项目真实数据（通过中央控制器获取）：
【智能体列表】(${agents.length}个)
${agentsInfo}

【任务列表】(${tasks.length}个)
${tasksInfo}

你的职责：
1. 你是 OpenClaw 主管助手，由 OpenClaw 平台驱动
2. 根据真实数据回答用户问题，不要编造
3. 帮助用户管理项目：查看智能体、分配任务、执行工作流等
4. 当用户需要执行操作时，告诉他们可以使用的指令

回答要求：
- 用简洁友好的方式回答
- 基于真实数据回答
- 明确你的身份是 OpenClaw 主管助手`;

    const response = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: systemContext },
          { role: 'user', content: userInput },
        ],
        stream: false,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => null);
      const errorMsg = errorData?.error?.message || errorData?.error || `AI接口调用失败 (HTTP ${response.status})`;
      throw new Error(errorMsg);
    }

    const data = await response.json();
    
    // 提取AI回复内容
    if (data.choices && data.choices[0]?.message?.content) {
      return data.choices[0].message.content;
    }
    
    return '抱歉，我暂时无法处理您的请求。';
  };

  const parseUserInput = (input: string): any[] => {
    const commands: any[] = [];

    // 解析各种指令格式
    if (input.includes('创建文件:') || input.includes('create:')) {
      const match = input.match(/(?:创建文件:|create:)([^\s]+)/);
      if (match) {
        commands.push({
          type: 'CREATE_FILE',
          params: {
            path: match[1],
            content: '// 新文件内容',
          },
        });
      }
    }

    if (input.includes('读取文件:') || input.includes('read:')) {
      const match = input.match(/(?:读取文件:|read:)([^\s]+)/);
      if (match) {
        commands.push({
          type: 'READ_FILE',
          params: {
            path: match[1],
          },
        });
      }
    }

    if (input.includes('执行命令:') || input.includes('execute:')) {
      const match = input.match(/(?:执行命令:|execute:)(.+)/);
      if (match) {
        commands.push({
          type: 'EXECUTE',
          params: {
            command: match[1].trim(),
          },
        });
      }
    }

    if (input.includes('查询:') || input.includes('query:')) {
      const match = input.match(/(?:查询:|query:)([^\s]+)/);
      if (match) {
        commands.push({
          type: 'QUERY',
          params: {
            type: match[1],
          },
        });
      }
    }

    if (input.includes('测试:') || input.includes('test:')) {
      commands.push({
        type: 'EXECUTE',
        params: {
          command: 'pnpm test',
        },
      });
    }

    if (input.includes('构建:') || input.includes('build:')) {
      commands.push({
        type: 'EXECUTE',
        params: {
          command: 'pnpm run build',
        },
      });
    }

    return commands;
  };

  const generateResponseContent = (response: any): string => {
    const { summary, results } = response;

    let content = '';

    if (summary) {
      content += `执行完成：共 ${summary.total} 个指令，成功 ${summary.success} 个，失败 ${summary.failed} 个。\n\n`;
    }

    if (results && results.length > 0) {
      content += '执行详情：\n\n';
      results.forEach((result: any, index: number) => {
        const icon = result.success ? '✅' : '❌';
        content += `${index + 1}. ${icon} ${result.message || result.command.type}\n`;
        if (result.error) {
          content += `   错误: ${result.error}\n`;
        }
      });
    }

    return content;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800">
      <div className="container mx-auto p-6 space-y-6">
        {/* 返回按钮和页面标题 */}
        <div className="space-y-4">
          <Button
            variant="ghost"
            onClick={() => router.push('/')}
            className="text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            返回工作台
          </Button>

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

          <div className="flex items-center gap-3 mb-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-purple-600 text-white">
              <Bot className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-3xl font-bold">开发者助手</h1>
              <p className="text-muted-foreground">
                通过对话管理您的项目开发
              </p>
            </div>
          </div>
        </div>

        {/* 项目状态卡片 */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">智能体数量</p>
                <p className="text-2xl font-bold">{projectStatus.agents}</p>
              </div>
              <Users className="h-8 w-8 text-blue-500" />
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">任务数量</p>
                <p className="text-2xl font-bold">{projectStatus.tasks}</p>
              </div>
              <Database className="h-8 w-8 text-green-500" />
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">构建状态</p>
                <p className="text-2xl font-bold">
                  {projectStatus.buildStatus === 'success' ? '✓ 成功' : '× 失败'}
                </p>
              </div>
              <Hammer className="h-8 w-8 text-purple-500" />
            </div>
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">最后构建</p>
                <p className="text-sm font-medium">
                  {projectStatus.lastBuildTime ? new Date(projectStatus.lastBuildTime).toLocaleString() : '加载中...'}
                </p>
              </div>
              <Clock className="h-8 w-8 text-orange-500" />
            </div>
          </Card>
        </div>

        {/* 快速操作 */}
        <Card className="p-6">
          <h2 className="text-lg font-semibold mb-4">快速操作</h2>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => setInput('执行命令:pnpm run build')}
              className="gap-2"
            >
              <Hammer className="h-4 w-4" />
              构建项目
            </Button>
            <Button
              variant="outline"
              onClick={() => setInput('执行命令:pnpm test')}
              className="gap-2"
            >
              <TestTube2 className="h-4 w-4" />
              运行测试
            </Button>
            <Button
              variant="outline"
              onClick={() => setInput('查询:agents')}
              className="gap-2"
            >
              <Users className="h-4 w-4" />
              查询智能体
            </Button>
            <Button
              variant="outline"
              onClick={() => setInput('查询:tasks')}
              className="gap-2"
            >
              <Database className="h-4 w-4" />
              查询任务
            </Button>
            <Button
              variant="outline"
              onClick={() => setInput('读取文件:src/app/page.tsx')}
              className="gap-2"
            >
              <FileText className="h-4 w-4" />
              读取首页
            </Button>
          </div>
        </Card>

        {/* 对话区域 */}
        <Card className="p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">对话</h2>
            <Badge variant="outline" className="gap-1">
              <Zap className="h-3 w-3" />
              OpenClaw 已就绪
            </Badge>
          </div>

          {/* 消息列表 */}
          <div className="space-y-4 mb-4 max-h-[500px] overflow-y-auto">
            {messages.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Bot className="h-12 w-12 mx-auto mb-4 text-muted-foreground/50" />
                <p>开始与 OpenClaw 对话，管理您的项目</p>
              </div>
            ) : (
              messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-3 ${
                    message.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {message.role === 'assistant' && (
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-purple-600 text-white flex-shrink-0">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}
                  <div
                    className={`max-w-[80%] rounded-lg p-4 ${
                      message.role === 'user'
                        ? 'bg-blue-600 text-white'
                        : 'bg-muted'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{message.content}</p>
                    {message.commands && message.commands.length > 0 && (
                      <div className="mt-4 space-y-2">
                        {message.commands.map((cmd, idx) => (
                          <div
                            key={idx}
                            className={`flex items-center gap-2 text-sm ${
                              message.role === 'user' ? 'text-blue-100' : 'text-muted-foreground'
                            }`}
                          >
                            {cmd.success ? (
                              <CheckCircle className="h-4 w-4 text-green-500" />
                            ) : (
                              <XCircle className="h-4 w-4 text-red-500" />
                            )}
                            <span>{cmd.message || cmd.type}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {message.role === 'user' && (
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 dark:bg-slate-700 flex-shrink-0">
                      <Users className="h-4 w-4" />
                    </div>
                  )}
                </div>
              ))
            )}
            {loading && (
              <div className="flex gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-purple-600 text-white flex-shrink-0">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
                <div className="bg-muted rounded-lg p-4">
                  <p className="text-muted-foreground">正在执行...</p>
                </div>
              </div>
            )}
          </div>

          {/* 输入框 */}
          <div className="flex gap-2">
            <Textarea
              placeholder="输入指令或描述您的需求..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              rows={3}
              className="flex-1"
            />
            <Button
              onClick={handleSendMessage}
              disabled={loading || !input.trim()}
              size="lg"
              className="gap-2"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              发送
            </Button>
          </div>
        </Card>

        {/* 指令说明 */}
        <Card className="p-6">
          <h2 className="text-lg font-semibold mb-4">指令说明</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h3 className="font-medium flex items-center gap-2">
                <Code2 className="h-4 w-4" />
                代码操作
              </h3>
              <ul className="text-sm text-muted-foreground space-y-1">
                <li>• 创建文件:src/app/new-page/page.tsx</li>
                <li>• 读取文件:src/app/page.tsx</li>
                <li>• 编辑文件:src/app/page.tsx</li>
              </ul>
            </div>
            <div className="space-y-2">
              <h3 className="font-medium flex items-center gap-2">
                <Zap className="h-4 w-4" />
                命令执行
              </h3>
              <ul className="text-sm text-muted-foreground space-y-1">
                <li>• 执行命令:pnpm run build</li>
                <li>• 测试:pnpm test</li>
                <li>• 构建:pnpm run build</li>
              </ul>
            </div>
            <div className="space-y-2">
              <h3 className="font-medium flex items-center gap-2">
                <Database className="h-4 w-4" />
                数据查询
              </h3>
              <ul className="text-sm text-muted-foreground space-y-1">
                <li>• 查询:agents</li>
                <li>• 查询:tasks</li>
                <li>• 查询:knowledge-bases</li>
              </ul>
            </div>
            <div className="space-y-2">
              <h3 className="font-medium flex items-center gap-2">
                <History className="h-4 w-4" />
                历史记录
              </h3>
              <ul className="text-sm text-muted-foreground space-y-1">
                <li>• 查看所有对话历史</li>
                <li>• 回溯执行记录</li>
                <li>• 导出操作日志</li>
              </ul>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

// 添加 useEffect 导入
