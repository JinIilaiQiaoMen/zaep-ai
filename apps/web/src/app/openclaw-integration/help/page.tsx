"use client";

import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MainLayout } from '@/components/layout';
import {
  HelpCircle,
  Webhook,
  Key,
  Server,
  Settings,
  ExternalLink,
  CheckCircle,
  AlertCircle,
  Terminal,
  FileJson,
  Copy
} from 'lucide-react';
import { useState } from 'react';
import { toast } from '@/components/Toast';

export default function OpenClawHelpPage() {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
    toast.success('已复制到剪贴板');
  };

  return (
    <MainLayout title="OpenClaw 配置指南">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* 标题 */}
        <div className="flex items-center gap-3">
          <HelpCircle className="h-8 w-8 text-primary" />
          <div>
            <h1 className="text-3xl font-bold">OpenClaw 配置指南</h1>
            <p className="text-muted-foreground mt-1">手把手教你完成 OpenClaw RPA 集成配置</p>
          </div>
        </div>

        {/* 配置概览 */}
        <Card className="p-6 border-primary/20 bg-primary/5">
          <h2 className="font-semibold text-lg mb-4">📋 配置概览</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex items-start gap-3">
              <Webhook className="h-5 w-5 text-primary mt-0.5" />
              <div>
                <p className="font-medium">Webhook URL</p>
                <p className="text-sm text-muted-foreground">OpenClaw 服务接收任务的地址</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Key className="h-5 w-5 text-primary mt-0.5" />
              <div>
                <p className="font-medium">API Key</p>
                <p className="text-sm text-muted-foreground">身份验证密钥</p>
              </div>
            </div>
          </div>
        </Card>

        {/* 步骤 1: 检查 OpenClaw 安装 */}
        <Card className="p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
              1
            </div>
            <h2 className="font-semibold text-lg">检查 OpenClaw 安装</h2>
          </div>

          <div className="space-y-4">
            <p className="text-muted-foreground">
              首先确认 OpenClaw 已正确安装并正在运行。
            </p>

            <div className="bg-muted rounded-lg p-4">
              <div className="flex items-center gap-2 mb-2">
                <Terminal className="h-4 w-4" />
                <span className="font-medium">检查 OpenClaw 服务状态</span>
              </div>
              <code className="text-sm block bg-background p-3 rounded border">
                # 检查 OpenClaw 是否运行
                <br />
                # 方法1: 检查进程
                <br />
                ps aux | grep openclaw
                <br /><br />
                # 方法2: 访问 Web 界面（默认端口 8080）
                <br />
                curl http://localhost:8080/api/health
              </code>
            </div>

            <div className="flex items-start gap-2 text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 p-3 rounded-lg">
              <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium">注意</p>
                <p>如果 OpenClaw 未运行，请先启动服务。通常使用命令：<code className="bg-muted px-1 rounded">openclaw start</code> 或 <code className="bg-muted px-1 rounded">./openclaw serve</code></p>
              </div>
            </div>
          </div>
        </Card>

        {/* 步骤 2: 获取 Webhook URL */}
        <Card className="p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
              2
            </div>
            <h2 className="font-semibold text-lg">获取 Webhook URL</h2>
          </div>

          <div className="space-y-4">
            <p className="text-muted-foreground">
              Webhook URL 是 OpenClaw 接收任务请求的地址。
            </p>

            <div className="grid gap-4">
              {/* 方式 1: 本地安装 */}
              <div className="border rounded-lg p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Server className="h-5 w-5 text-blue-500" />
                  <span className="font-medium">方式 A: 本地安装版</span>
                </div>
                <div className="space-y-2 text-sm">
                  <p>1. 打开 OpenClaw Web 管理界面（通常是 http://localhost:8080）</p>
                  <p>2. 进入「设置」或「API 配置」页面</p>
                  <p>3. 找到 Webhook URL 或 API Endpoint 字段</p>
                  <p>4. 复制该 URL（通常格式如下）：</p>
                  <div className="bg-muted p-2 rounded font-mono text-xs mt-2 flex items-center justify-between">
                    <span>http://localhost:8080/api/webhook</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2"
                      onClick={() => copyToClipboard('http://localhost:8080/api/webhook', 'webhook-local')}
                    >
                      {copiedField === 'webhook-local' ? <CheckCircle className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    </Button>
                  </div>
                </div>
              </div>

              {/* 方式 2: 配置文件 */}
              <div className="border rounded-lg p-4">
                <div className="flex items-center gap-2 mb-3">
                  <FileJson className="h-5 w-5 text-green-500" />
                  <span className="font-medium">方式 B: 从配置文件获取</span>
                </div>
                <div className="space-y-2 text-sm">
                  <p>查看 OpenClaw 配置文件（通常位于以下位置之一）：</p>
                  <div className="bg-muted p-2 rounded font-mono text-xs">
                    <p>~/.openclaw/config.yaml</p>
                    <p>/etc/openclaw/config.yaml</p>
                    <p>./config/openclaw.yaml</p>
                  </div>
                  <p className="mt-2">查找 <code className="bg-muted px-1 rounded">webhook_url</code> 或 <code className="bg-muted px-1 rounded">api_endpoint</code> 配置项</p>
                </div>
              </div>

              {/* 方式 3: 云服务 */}
              <div className="border rounded-lg p-4">
                <div className="flex items-center gap-2 mb-3">
                  <ExternalLink className="h-5 w-5 text-purple-500" />
                  <span className="font-medium">方式 C: 云服务版</span>
                </div>
                <div className="space-y-2 text-sm">
                  <p>如果你使用的是 OpenClaw 云服务：</p>
                  <p>1. 登录 OpenClaw 云控制台</p>
                  <p>2. 进入项目设置 → API 配置</p>
                  <p>3. 复制 Webhook URL</p>
                  <div className="bg-muted p-2 rounded font-mono text-xs mt-2">
                    https://api.openclaw.io/v1/webhook/{"{your-project-id}"}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* 步骤 3: 获取 API Key */}
        <Card className="p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
              3
            </div>
            <h2 className="font-semibold text-lg">获取 API Key</h2>
          </div>

          <div className="space-y-4">
            <p className="text-muted-foreground">
              API Key 用于身份验证，确保只有授权的请求才能调用 OpenClaw。
            </p>

            <div className="grid gap-4">
              <div className="border rounded-lg p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Settings className="h-5 w-5 text-orange-500" />
                  <span className="font-medium">本地安装版</span>
                </div>
                <div className="space-y-2 text-sm">
                  <p>1. 打开 OpenClaw Web 管理界面</p>
                  <p>2. 进入「设置」→「API 密钥」或「认证配置」</p>
                  <p>3. 如果没有密钥，点击「生成新密钥」</p>
                  <p>4. 复制生成的 API Key</p>
                </div>
              </div>

              <div className="border rounded-lg p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Terminal className="h-5 w-5 text-gray-500" />
                  <span className="font-medium">命令行方式</span>
                </div>
                <div className="bg-muted p-2 rounded font-mono text-xs">
                  # 生成新的 API Key
                  <br />
                  openclaw api-key generate
                  <br /><br />
                  # 列出所有 API Key
                  <br />
                  openclaw api-key list
                </div>
              </div>

              <div className="border rounded-lg p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Key className="h-5 w-5 text-red-500" />
                  <span className="font-medium">配置文件方式</span>
                </div>
                <div className="space-y-2 text-sm">
                  <p>在配置文件中设置或查找：</p>
                  <div className="bg-muted p-2 rounded font-mono text-xs">
                    <p>api:</p>
                    <p>&nbsp;&nbsp;key: "your-api-key-here"</p>
                    <p>&nbsp;&nbsp;secret: "your-api-secret"</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2 text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 p-3 rounded-lg">
              <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium">安全提醒</p>
                <p>API Key 非常重要，请勿泄露给他人。如果密钥已泄露，请立即重新生成。</p>
              </div>
            </div>
          </div>
        </Card>

        {/* 步骤 4: 在本系统配置 */}
        <Card className="p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">
              4
            </div>
            <h2 className="font-semibold text-lg">在本系统配置</h2>
          </div>

          <div className="space-y-4">
            <p className="text-muted-foreground">
              获取到 Webhook URL 和 API Key 后，在本系统中完成配置。
            </p>

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="h-6 w-6 rounded-full p-0 flex items-center justify-center">1</Badge>
                <span>访问 <a href="/openclaw-integration" className="text-primary underline">OpenClaw 集成配置页面</a></span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="h-6 w-6 rounded-full p-0 flex items-center justify-center">2</Badge>
                <span>填写 Webhook URL</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="h-6 w-6 rounded-full p-0 flex items-center justify-center">3</Badge>
                <span>填写 API Key</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="h-6 w-6 rounded-full p-0 flex items-center justify-center">4</Badge>
                <span>点击「测试连接」验证配置</span>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="h-6 w-6 rounded-full p-0 flex items-center justify-center">5</Badge>
                <span>测试成功后点击「保存配置」</span>
              </div>
            </div>

            <div className="flex items-start gap-2 text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20 p-3 rounded-lg">
              <CheckCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-medium">配置成功后</p>
                <p>你可以在「智能营销 → 全渠道发布」中使用 RPA 自动发布功能了！</p>
              </div>
            </div>
          </div>
        </Card>

        {/* 常见问题 */}
        <Card className="p-6">
          <h2 className="font-semibold text-lg mb-4">❓ 常见问题</h2>

          <div className="space-y-4">
            <details className="group">
              <summary className="cursor-pointer flex items-center justify-between p-3 bg-muted rounded-lg">
                <span className="font-medium">找不到 OpenClaw Web 管理界面？</span>
                <span className="text-muted-foreground group-open:rotate-180 transition-transform">▼</span>
              </summary>
              <div className="p-3 text-sm text-muted-foreground">
                <p>本地安装版默认访问地址是 <code className="bg-muted px-1 rounded">http://localhost:8080</code></p>
                <p className="mt-2">如果无法访问，请检查：</p>
                <ul className="list-disc list-inside mt-1 space-y-1">
                  <li>OpenClaw 服务是否正在运行</li>
                  <li>端口是否被其他程序占用</li>
                  <li>防火墙是否阻止了访问</li>
                </ul>
              </div>
            </details>

            <details className="group">
              <summary className="cursor-pointer flex items-center justify-between p-3 bg-muted rounded-lg">
                <span className="font-medium">测试连接失败怎么办？</span>
                <span className="text-muted-foreground group-open:rotate-180 transition-transform">▼</span>
              </summary>
              <div className="p-3 text-sm text-muted-foreground">
                <p>请按以下步骤排查：</p>
                <ul className="list-disc list-inside mt-1 space-y-1">
                  <li>确认 Webhook URL 格式正确（需要包含 http:// 或 https://）</li>
                  <li>确认 API Key 没有多余的空格或换行</li>
                  <li>如果 OpenClaw 在本地，确保服务正在运行</li>
                  <li>如果使用云服务，检查网络连接和代理设置</li>
                </ul>
              </div>
            </details>

            <details className="group">
              <summary className="cursor-pointer flex items-center justify-between p-3 bg-muted rounded-lg">
                <span className="font-medium">OpenClaw 是什么？在哪里下载？</span>
                <span className="text-muted-foreground group-open:rotate-180 transition-transform">▼</span>
              </summary>
              <div className="p-3 text-sm text-muted-foreground">
                <p>OpenClaw 是一个开源的 RPA 自动化平台，用于自动化网页操作任务。</p>
                <p className="mt-2">如需下载或了解更多，请访问 OpenClaw 官方网站或 GitHub 仓库。</p>
              </div>
            </details>

            <details className="group">
              <summary className="cursor-pointer flex items-center justify-between p-3 bg-muted rounded-lg">
                <span className="font-medium">没有 OpenClaw 可以使用发布功能吗？</span>
                <span className="text-muted-foreground group-open:rotate-180 transition-transform">▼</span>
              </summary>
              <div className="p-3 text-sm text-muted-foreground">
                <p>不可以。未配置 OpenClaw 时，系统会明确提示「RPA 发布服务未配置」并返回 HTTP 503，任务状态标记为失败：</p>
                <ul className="list-disc list-inside mt-1 space-y-1">
                  <li>不会伪造发布成功结果，避免误判为已上线</li>
                  <li>你可以手动将内容复制到各平台发布</li>
                  <li>配置 OpenClaw 的 webhookUrl 与 apiKey 后可实现真正的自动化发布</li>
                </ul>
              </div>
            </details>
          </div>
        </Card>

        {/* 快速链接 */}
        <div className="flex gap-4">
          <Button asChild>
            <a href="/openclaw-integration">
              <Settings className="h-4 w-4 mr-2" />
              前往配置
            </a>
          </Button>
          <Button variant="outline" asChild>
            <a href="/openclaw-diagnose">
              <HelpCircle className="h-4 w-4 mr-2" />
              诊断工具
            </a>
          </Button>
        </div>
      </div>
    </MainLayout>
  );
}
