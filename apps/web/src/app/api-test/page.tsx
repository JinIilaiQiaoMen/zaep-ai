"use client";

import { useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

// API 路由定义
const API_GROUPS = [
  {
    name: "系统监控",
    routes: [
      { path: "/api/health", methods: ["GET"], desc: "系统健康检查" },
      { path: "/api/status", methods: ["GET","POST"], desc: "服务状态" },
      { path: "/api/monitoring/alerts", methods: ["GET","POST"], desc: "告警管理" },
      { path: "/api/monitoring/metrics", methods: ["GET"], desc: "指标查询" },
      { path: "/api/telemetry", methods: ["GET","POST"], desc: "遥测数据" },
      { path: "/api/auto-check", methods: ["GET","POST"], desc: "自动检查" },
    ],
  },
  {
    name: "认证权限",
    routes: [
      { path: "/api/auth", methods: ["POST","GET"], desc: "认证（登录/注册/登出）" },
      { path: "/api/accounts", methods: ["GET","POST","PUT","DELETE"], desc: "账号管理" },
      { path: "/api/admin", methods: ["GET","POST"], desc: "管理员接口" },
      { path: "/api/tenants", methods: ["GET","PATCH","DELETE"], desc: "租户管理" },
      { path: "/api/audit-logs", methods: ["GET"], desc: "审计日志" },
    ],
  },
  {
    name: "AI 引擎",
    routes: [
      { path: "/api/ai", methods: ["GET"], desc: "AI 服务概览" },
      { path: "/api/ai/chat", methods: ["POST"], desc: "AI 聊天" },
      { path: "/api/ai/completion", methods: ["POST"], desc: "AI 补全" },
      { path: "/api/ai/search", methods: ["POST"], desc: "AI 搜索" },
      { path: "/api/ai/embeddings", methods: ["POST"], desc: "文本嵌入" },
      { path: "/api/ai/image-understand", methods: ["POST"], desc: "图像理解" },
      { path: "/api/ai-hub/cost", methods: ["GET"], desc: "AI 成本统计" },
      { path: "/api/ai-hub/models", methods: ["GET"], desc: "模型列表" },
      { path: "/api/ai-hub/routing", methods: ["GET"], desc: "路由配置" },
      { path: "/api/ai-hub/usage", methods: ["GET"], desc: "使用量统计" },
      { path: "/api/chat", methods: ["POST"], desc: "聊天会话" },
      { path: "/api/agent", methods: ["POST"], desc: "智能体执行" },
      { path: "/api/agent/chat", methods: ["POST"], desc: "智能体对话" },
      { path: "/api/agent/chat-with-tools", methods: ["POST"], desc: "智能体工具调用" },
      { path: "/api/agents", methods: ["GET","POST","PUT","DELETE"], desc: "智能体管理" },
      { path: "/api/agent-api-configs", methods: ["GET","POST"], desc: "智能体 API 配置" },
      { path: "/api/proxy/llm", methods: ["POST"], desc: "LLM 代理" },
    ],
  },
  {
    name: "知识与文档",
    routes: [
      { path: "/api/knowledge", methods: ["GET","POST","DELETE"], desc: "知识条目" },
      { path: "/api/knowledge-bases", methods: ["GET","POST"], desc: "知识库管理" },
      { path: "/api/documents/upload", methods: ["POST"], desc: "文档上传" },
      { path: "/api/data-sources", methods: ["GET","POST"], desc: "数据源管理" },
      { path: "/api/extract", methods: ["POST"], desc: "数据提取" },
      { path: "/api/crawler", methods: ["GET","POST"], desc: "网络爬虫" },
    ],
  },
  {
    name: "外贸业务",
    routes: [
      { path: "/api/trade-data/stats", methods: ["GET"], desc: "外贸统计" },
      { path: "/api/trade-data/countries", methods: ["GET"], desc: "国家数据" },
      { path: "/api/trade-data/customers", methods: ["GET"], desc: "客户数据" },
      { path: "/api/trade-data/orders", methods: ["GET"], desc: "订单数据" },
      { path: "/api/trade-data/products", methods: ["GET"], desc: "产品数据" },
      { path: "/api/trade-data/monthly-revenue", methods: ["GET"], desc: "月度营收" },
      { path: "/api/trade-data/query", methods: ["POST"], desc: "贸易数据查询" },
      { path: "/api/customers", methods: ["GET","POST"], desc: "客户管理" },
      { path: "/api/orders", methods: ["GET","POST"], desc: "订单管理" },
      { path: "/api/products", methods: ["GET","POST"], desc: "产品管理" },
      { path: "/api/dashboard/stats", methods: ["GET"], desc: "仪表盘统计" },
      { path: "/api/dashboard/status", methods: ["GET"], desc: "仪表盘状态" },
      { path: "/api/dashboard/tasks", methods: ["GET"], desc: "仪表盘任务" },
    ],
  },
  {
    name: "企业管理",
    routes: [
      { path: "/api/enterprise/employees", methods: ["GET","POST"], desc: "员工管理" },
      { path: "/api/enterprise/departments", methods: ["GET","POST"], desc: "部门管理" },
      { path: "/api/enterprise/organization", methods: ["GET"], desc: "组织架构" },
      { path: "/api/enterprise/records", methods: ["GET","POST"], desc: "企业记录" },
      { path: "/api/enterprise/attendance", methods: ["GET"], desc: "考勤数据" },
      { path: "/api/enterprise/leaves", methods: ["GET"], desc: "请假记录" },
      { path: "/api/enterprise/recruitment", methods: ["GET"], desc: "招聘管理" },
      { path: "/api/enterprise/assets", methods: ["GET"], desc: "资产管理" },
      { path: "/api/enterprise/due-diligence", methods: ["POST"], desc: "尽职调查" },
      { path: "/api/organizations", methods: ["GET","POST"], desc: "组织管理" },
      { path: "/api/bills", methods: ["GET","POST","PATCH"], desc: "账单管理" },
      { path: "/api/invoices", methods: ["GET","POST"], desc: "发票管理" },
      { path: "/api/subscriptions", methods: ["GET","POST"], desc: "订阅管理" },
      { path: "/api/subscription-status", methods: ["GET","POST"], desc: "订阅状态" },
    ],
  },
  {
    name: "协作与工作流",
    routes: [
      { path: "/api/collaboration", methods: ["POST","GET","PATCH","DELETE"], desc: "协作管理" },
      { path: "/api/conversations", methods: ["GET","POST"], desc: "会话管理" },
      { path: "/api/conversation-sessions", methods: ["POST","GET","DELETE"], desc: "会话分组" },
      { path: "/api/conversation-boxes", methods: ["GET","POST"], desc: "会话盒子" },
      { path: "/api/workflow", methods: ["GET","POST"], desc: "工作流" },
      { path: "/api/workflows", methods: ["GET","POST"], desc: "工作流定义" },
      { path: "/api/workflow-executions", methods: ["GET"], desc: "工作流执行" },
      { path: "/api/tasks", methods: ["GET","POST"], desc: "任务管理" },
      { path: "/api/messages", methods: ["GET"], desc: "消息管理" },
      { path: "/api/notifications", methods: ["GET","POST","PATCH","DELETE"], desc: "通知管理" },
      { path: "/api/auto-save", methods: ["GET","POST","DELETE","PATCH"], desc: "自动保存" },
    ],
  },
  {
    name: "营销与发布",
    routes: [
      { path: "/api/marketing/analytics", methods: ["GET"], desc: "营销分析" },
      { path: "/api/marketing/cross-border", methods: ["GET"], desc: "跨境营销" },
      { path: "/api/marketing/supply-chain", methods: ["GET"], desc: "供应链" },
      { path: "/api/publish/content", methods: ["POST"], desc: "内容发布" },
      { path: "/api/publish/generate", methods: ["POST"], desc: "内容生成" },
      { path: "/api/publish/config", methods: ["GET"], desc: "发布配置" },
      { path: "/api/xiaohongshu/auto-reply", methods: ["POST"], desc: "小红书自动回复" },
      { path: "/api/xiaohongshu/comments", methods: ["GET"], desc: "小红书评论" },
      { path: "/api/emails/analyze-intent", methods: ["POST"], desc: "邮件意图分析" },
      { path: "/api/emails/generate-replies", methods: ["POST"], desc: "邮件回复生成" },
      { path: "/api/feishu/config", methods: ["GET"], desc: "飞书配置" },
      { path: "/api/feishu/send", methods: ["POST"], desc: "飞书发送" },
      { path: "/api/skills", methods: ["GET","POST"], desc: "技能管理" },
      { path: "/api/reports", methods: ["GET","POST"], desc: "报表管理" },
      { path: "/api/web-search", methods: ["POST","GET"], desc: "网页搜索" },
      { path: "/api/rpa/browser", methods: ["POST"], desc: "RPA 浏览器" },
      { path: "/api/logs", methods: ["GET","POST"], desc: "日志查询" },
      { path: "/api/api-execution-logs", methods: ["GET"], desc: "API 执行日志" },
      { path: "/api/router/route", methods: ["POST"], desc: "智能路由" },
      { path: "/api/openclaw/config", methods: ["GET"], desc: "OpenClaw 配置" },
      { path: "/api/openclaw/execute", methods: ["POST"], desc: "OpenClaw 执行" },
      { path: "/api/openclaw/test", methods: ["POST"], desc: "OpenClaw 测试" },
      { path: "/api/openclaw/trigger-task", methods: ["POST"], desc: "触发任务" },
      { path: "/api/generate-task-description", methods: ["POST"], desc: "任务描述生成" },
      { path: "/api/generate-agent-content", methods: ["POST"], desc: "智能体内容生成" },
      { path: "/api/analyze-and-generate", methods: ["POST"], desc: "分析与生成" },
      { path: "/api/classify-deliverable", methods: ["POST"], desc: "交付物分类" },
      { path: "/api/support/tickets", methods: ["GET","POST"], desc: "工单管理" },
    ],
  },
];

const METHOD_COLORS: Record<string, string> = {
  GET: "bg-green-500/20 text-green-600 border-green-500/30",
  POST: "bg-blue-500/20 text-blue-600 border-blue-500/30",
  PUT: "bg-amber-500/20 text-amber-600 border-amber-500/30",
  PATCH: "bg-purple-500/20 text-purple-600 border-purple-500/30",
  DELETE: "bg-red-500/20 text-red-600 border-red-500/30",
};

interface RouteItem {
  path: string;
  methods: string[];
  desc: string;
}

interface ParamRow {
  key: string;
  value: string;
}

export default function ApiTestPage() {
  const [baseUrl, setBaseUrl] = useState("http://localhost:3000");
  const [bearerToken, setBearerToken] = useState("");
  const [activePath, setActivePath] = useState("/api/health");
  const [method, setMethod] = useState("GET");
  const [body, setBody] = useState("");
  const [queryParams, setQueryParams] = useState<ParamRow[]>([{ key: "limit", value: "10" }]);
  const [headers, setHeaders] = useState<ParamRow[]>([{ key: "Accept", value: "application/json" }]);
  const [response, setResponse] = useState<{
    status: number;
    statusText: string;
    latency: number;
    size: number;
    body: string;
    ok: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(["系统监控"]));
  const [activeTab, setActiveTab] = useState("params");

  const totalApis = API_GROUPS.reduce((sum, g) => sum + g.routes.length, 0);

  const toggleGroup = useCallback((name: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }, []);

  const selectRoute = useCallback((route: RouteItem) => {
    setActivePath(route.path);
    setMethod(route.methods[0]);
    setBody("");
    setResponse(null);
  }, []);

  const addParam = useCallback(
    (list: ParamRow[], setter: React.Dispatch<React.SetStateAction<ParamRow[]>>) => {
      setter([...list, { key: "", value: "" }]);
    },
    []
  );

  const updateParam = useCallback(
    (list: ParamRow[], setter: React.Dispatch<React.SetStateAction<ParamRow[]>>, index: number, key: string, value: string) => {
      const next = [...list];
      next[index] = { key, value };
      setter(next);
    },
    []
  );

  const removeParam = useCallback(
    (list: ParamRow[], setter: React.Dispatch<React.SetStateAction<ParamRow[]>>, index: number) => {
      setter(list.filter((_, i) => i !== index));
    },
    []
  );

  const buildUrl = useCallback(() => {
    const params = new URLSearchParams();
    queryParams.forEach((p) => {
      if (p.key) params.append(p.key, p.value);
    });
    const qs = params.toString();
    return baseUrl.replace(/\/$/, "") + activePath + (qs ? "?" + qs : "");
  }, [baseUrl, activePath, queryParams]);

  const sendRequest = useCallback(async () => {
    setLoading(true);
    const start = Date.now();
    try {
      const reqHeaders: Record<string, string> = { "Content-Type": "application/json" };
      if (bearerToken) reqHeaders["Authorization"] = "Bearer " + bearerToken;
      headers.forEach((h) => {
        if (h.key) reqHeaders[h.key] = h.value;
      });

      const reqInit: RequestInit = {
        method,
        headers: reqHeaders,
      };
      if (["POST", "PUT", "PATCH"].includes(method) && body.trim()) {
        reqInit.body = body;
      }

      const resp = await fetch(buildUrl(), reqInit);
      const latency = Date.now() - start;
      const text = await resp.text();

      let formatted: string;
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        formatted = text;
      }

      setResponse({
        status: resp.status,
        statusText: resp.statusText,
        latency,
        size: text.length,
        body: formatted,
        ok: resp.ok,
      });
      setActiveTab("response");
    } catch (err: any) {
      setResponse({
        status: 0,
        statusText: "Network Error",
        latency: Date.now() - start,
        size: 0,
        body: err.message || "请求失败",
        ok: false,
      });
      setActiveTab("response");
    } finally {
      setLoading(false);
    }
  }, [baseUrl, activePath, method, body, bearerToken, queryParams, headers, buildUrl]);

  const healthCheck = useCallback(() => {
    setActivePath("/api/health");
    setMethod("GET");
    setBody("");
    sendRequest();
  }, [sendRequest]);

  return (
    <div className="h-[calc(100vh-64px)] flex flex-col">
      {/* Top bar */}
      <div className="border-b bg-card px-6 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Select value={method} onValueChange={setMethod}>
              <SelectTrigger className="w-[90px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input
              value={activePath}
              onChange={(e) => setActivePath(e.target.value)}
              className="w-[400px] font-mono text-sm"
              placeholder="/api/health"
            />
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={sendRequest} disabled={loading}>
              {loading ? "发送中..." : "发送请求"}
            </Button>
            <Button variant="outline" onClick={healthCheck}>
              快速健康检查
            </Button>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Base URL</label>
              <Input
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                className="w-[200px] text-xs"
                placeholder="http://localhost:3000"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Bearer Token</label>
              <Input
                value={bearerToken}
                onChange={(e) => setBearerToken(e.target.value)}
                className="w-[200px] text-xs"
                placeholder="jwt-token..."
                type="password"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <ScrollArea className="w-80 border-r bg-muted/30">
          <div className="p-3">
            <div className="flex items-center justify-between px-2 mb-3">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                API 目录
              </span>
              <Badge variant="secondary" className="text-xs">
                {totalApis} 个接口
              </Badge>
            </div>
            {API_GROUPS.map((group) => (
              <div key={group.name} className="mb-1">
                <button
                  onClick={() => toggleGroup(group.name)}
                  className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-muted-foreground hover:bg-muted rounded-md transition-colors"
                >
                  <span>{group.name}</span>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px] h-4">
                      {group.routes.length}
                    </Badge>
                    <span
                      className={cn(
                        "transition-transform text-[10px]",
                        expandedGroups.has(group.name) && "rotate-90"
                      )}
                    >
                      ▶
                    </span>
                  </div>
                </button>
                {expandedGroups.has(group.name) && (
                  <div className="ml-1 mt-1">
                    {group.routes.map((route) => (
                      <button
                        key={route.path}
                        onClick={() => selectRoute(route)}
                        className={cn(
                          "w-full flex items-center gap-2 px-3 py-1.5 text-xs rounded-md transition-colors text-left",
                          activePath === route.path
                            ? "bg-muted border-l-2 border-primary"
                            : "hover:bg-muted/50 border-l-2 border-transparent"
                        )}
                      >
                        <Badge
                          className={cn(
                            "text-[10px] h-5 min-w-[44px] justify-center",
                            METHOD_COLORS[route.methods[0]]
                          )}
                          variant="outline"
                        >
                          {route.methods[0]}
                        </Badge>
                        <span className="truncate">{route.path.replace("/api/", "")}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </ScrollArea>

        {/* Main content */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
            <div className="px-6 pt-4">
              <TabsList>
                <TabsTrigger value="params">查询参数</TabsTrigger>
                <TabsTrigger value="headers">Headers</TabsTrigger>
                <TabsTrigger value="body">请求 Body</TabsTrigger>
                <TabsTrigger value="response">响应</TabsTrigger>
              </TabsList>
            </div>

            <div className="flex-1 overflow-auto px-6 py-4">
              <TabsContent value="params" className="mt-0 h-full">
                <Card>
                  <CardHeader className="pb-3">
                    <h3 className="text-sm font-medium text-muted-foreground">Query Parameters</h3>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {queryParams.map((p, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <Input
                          value={p.key}
                          onChange={(e) => updateParam(queryParams, setQueryParams, i, e.target.value, p.value)}
                          placeholder="key"
                          className="w-32 text-xs"
                        />
                        <Input
                          value={p.value}
                          onChange={(e) => updateParam(queryParams, setQueryParams, i, p.key, e.target.value)}
                          placeholder="value"
                          className="flex-1 text-xs"
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeParam(queryParams, setQueryParams, i)}
                          className="text-red-500 hover:text-red-600"
                        >
                          ×
                        </Button>
                      </div>
                    ))}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => addParam(queryParams, setQueryParams)}
                    >
                      + 添加参数
                    </Button>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="headers" className="mt-0 h-full">
                <Card>
                  <CardHeader className="pb-3">
                    <h3 className="text-sm font-medium text-muted-foreground">Request Headers</h3>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {headers.map((h, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <Input
                          value={h.key}
                          onChange={(e) => updateParam(headers, setHeaders, i, e.target.value, h.value)}
                          placeholder="key"
                          className="w-32 text-xs"
                        />
                        <Input
                          value={h.value}
                          onChange={(e) => updateParam(headers, setHeaders, i, h.key, e.target.value)}
                          placeholder="value"
                          className="flex-1 text-xs"
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeParam(headers, setHeaders, i)}
                          className="text-red-500 hover:text-red-600"
                        >
                          ×
                        </Button>
                      </div>
                    ))}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => addParam(headers, setHeaders)}
                    >
                      + 添加 Header
                    </Button>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="body" className="mt-0 h-full">
                <Card className="h-full">
                  <CardHeader className="pb-3">
                    <h3 className="text-sm font-medium text-muted-foreground">JSON Body</h3>
                  </CardHeader>
                  <CardContent className="h-full">
                    <textarea
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      placeholder='{ "key": "value" }'
                      className="w-full h-[300px] bg-muted rounded-md p-3 font-mono text-xs border border-border resize-y focus:outline-none focus:ring-2 focus:ring-ring"
                      spellCheck={false}
                    />
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="response" className="mt-0 h-full">
                <Card>
                  <CardHeader className="pb-3">
                    <h3 className="text-sm font-medium text-muted-foreground">Response</h3>
                  </CardHeader>
                  <CardContent>
                    {response ? (
                      <>
                        <div className="flex gap-4 mb-3 text-xs">
                          <span
                            className={cn(
                              response.ok ? "text-green-600" : "text-red-600"
                            )}
                          >
                            Status: {response.status} {response.statusText}
                          </span>
                          <span className="text-muted-foreground">Time: {response.latency}ms</span>
                          <span className="text-muted-foreground">Size: {response.size}B</span>
                        </div>
                        <pre className="bg-muted rounded-md p-4 text-xs font-mono overflow-auto max-h-[400px] border border-border">
                          {response.body}
                        </pre>
                      </>
                    ) : (
                      <div className="text-center py-12 text-muted-foreground">
                        <p>点击「发送请求」查看响应</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            </div>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
