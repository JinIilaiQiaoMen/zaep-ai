"use client";

import { useState, useEffect } from "react";
import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Share2, Plus, Zap, Loader2, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { fetchWithAuth } from "@/lib/api-client";

interface RoutingRule {
  id: string;
  name: string;
  description?: string;
  conditionSummary: string;
  targetModel: string;
  priority: number;
  enabled: boolean;
}

interface RoutingConfig {
  enabled: boolean;
  strategy: string;
  fallbackModel: string;
  cacheEnabled: boolean;
}

const modelNames: Record<string, string> = {
  'model-doubao-pro': '豆包 Pro',
  'model-doubao-lite': '豆包 Lite',
  'model-deepseek': 'DeepSeek',
  'model-kimi': 'Kimi',
};

export default function RoutingPage() {
  const [rules, setRules] = useState<RoutingRule[]>([]);
  const [config, setConfig] = useState<RoutingConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { toast } = useToast();
  
  // 新规则表单
  const [newRule, setNewRule] = useState({
    name: '',
    description: '',
    conditionType: 'keyword',
    conditionValue: '',
    targetModel: 'model-doubao-pro',
    priority: 50,
  });
  
  useEffect(() => {
    fetchRoutingData();
  }, []);
  
  async function fetchRoutingData() {
    try {
      const res = await fetchWithAuth('/api/ai-hub/routing');
      const data = await res.json();
      if (data.success) {
        setRules(Array.isArray(data.rules) ? data.rules : []);
        setConfig(data.config ?? null);
      }
    } catch (error) {
      console.error('Failed to fetch routing data:', error);
      toast({
        title: "获取路由配置失败",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }
  
  async function toggleSmartRouting() {
    if (!config) return;
    
    try {
      const res = await fetchWithAuth('/api/ai-hub/routing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-config',
          enabled: !config.enabled,
        }),
      });
      
      const data = await res.json();
      if (data.success) {
        setConfig(data.config);
        toast({
          title: config.enabled ? "智能路由已关闭" : "智能路由已启用",
        });
      }
    } catch (error) {
      toast({
        title: "操作失败",
        variant: "destructive",
      });
    }
  }
  
  async function toggleRule(ruleId: string, enabled: boolean) {
    try {
      const res = await fetchWithAuth('/api/ai-hub/routing', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: ruleId, enabled: !enabled }),
      });
      
      const data = await res.json();
      if (data.success) {
        toast({
          title: enabled ? "规则已禁用" : "规则已启用",
        });
        fetchRoutingData();
      }
    } catch (error) {
      toast({
        title: "操作失败",
        variant: "destructive",
      });
    }
  }
  
  async function deleteRule(ruleId: string) {
    try {
      const res = await fetchWithAuth('/api/ai-hub/routing', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: ruleId }),
      });
      
      const data = await res.json();
      if (data.success) {
        toast({
          title: "规则已删除",
        });
        fetchRoutingData();
      }
    } catch (error) {
      toast({
        title: "删除失败",
        variant: "destructive",
      });
    }
  }
  
  async function handleAddRule() {
    setSubmitting(true);
    try {
      // 构建条件
      let conditions: any[] = [];
      if (newRule.conditionType === 'keyword') {
        conditions = [{
          type: 'keyword',
          operator: 'contains',
          value: newRule.conditionValue,
        }];
      } else if (newRule.conditionType === 'token_count') {
        conditions = [{
          type: 'token_count',
          operator: 'lt',
          value: parseInt(newRule.conditionValue) || 100,
        }];
      }
      
      const res = await fetchWithAuth('/api/ai-hub/routing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newRule.name,
          description: newRule.description,
          conditions,
          targetModel: newRule.targetModel,
          priority: newRule.priority,
        }),
      });
      
      const data = await res.json();
      if (data.success) {
        toast({
          title: "添加成功",
          description: data.message,
        });
        setDialogOpen(false);
        setNewRule({
          name: '',
          description: '',
          conditionType: 'keyword',
          conditionValue: '',
          targetModel: 'model-doubao-pro',
          priority: 50,
        });
        fetchRoutingData();
      } else {
        throw new Error(data.error);
      }
    } catch (error: any) {
      toast({
        title: "添加失败",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <MainLayout title="路由配置">
      <div className="space-y-6">
        {/* 智能路由开关 */}
        <Card className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border-primary/20">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-full bg-primary/20 flex items-center justify-center">
                <Zap className="h-6 w-6 text-primary" />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold mb-1">智能路由</h3>
                <p className="text-sm text-muted-foreground">
                  根据请求特征自动选择最优模型，降低成本提升响应速度
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={config?.enabled || false}
                  onCheckedChange={toggleSmartRouting}
                />
                <Badge variant={config?.enabled ? "default" : "secondary"}>
                  {config?.enabled ? "已启用" : "已关闭"}
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 路由规则 */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>路由规则</CardTitle>
                <CardDescription>定义请求路由到模型的规则</CardDescription>
              </div>
              
              <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogTrigger asChild>
                  <Button className="gap-2">
                    <Plus className="h-4 w-4" />
                    添加规则
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[500px]">
                  <DialogHeader>
                    <DialogTitle>添加路由规则</DialogTitle>
                  </DialogHeader>
                  <div className="grid gap-4 py-4">
                    <div className="grid gap-2">
                      <Label htmlFor="rule-name">规则名称 *</Label>
                      <Input
                        id="rule-name"
                        value={newRule.name}
                        onChange={(e) => setNewRule({ ...newRule, name: e.target.value })}
                        placeholder="例如: 简单问答"
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label>条件类型</Label>
                      <Select 
                        value={newRule.conditionType} 
                        onValueChange={(v) => setNewRule({ ...newRule, conditionType: v })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="keyword">关键词匹配</SelectItem>
                          <SelectItem value="token_count">Token 数量</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label>
                        {newRule.conditionType === 'keyword' ? '关键词 (逗号分隔)' : 'Token 数量上限'}
                      </Label>
                      <Input
                        value={newRule.conditionValue}
                        onChange={(e) => setNewRule({ ...newRule, conditionValue: e.target.value })}
                        placeholder={newRule.conditionType === 'keyword' ? '推理, 分析, 解释' : '100'}
                      />
                    </div>
                    <div className="grid gap-2">
                      <Label>目标模型</Label>
                      <Select 
                        value={newRule.targetModel} 
                        onValueChange={(v) => setNewRule({ ...newRule, targetModel: v })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="model-doubao-pro">豆包 Pro</SelectItem>
                          <SelectItem value="model-doubao-lite">豆包 Lite</SelectItem>
                          <SelectItem value="model-deepseek">DeepSeek</SelectItem>
                          <SelectItem value="model-kimi">Kimi</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-2">
                      <Label>优先级 (数值越大优先级越高)</Label>
                      <Input
                        type="number"
                        value={newRule.priority}
                        onChange={(e) => setNewRule({ ...newRule, priority: parseInt(e.target.value) || 50 })}
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
                    <Button onClick={handleAddRule} disabled={submitting || !newRule.name}>
                      {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      添加
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <div className="space-y-3">
                {rules.map((rule) => (
                  <div key={rule.id} className="flex items-center justify-between p-4 rounded-lg border">
                    <div className="flex items-center gap-3">
                      <Share2 className="h-5 w-5 text-muted-foreground" />
                      <div>
                        <h3 className="font-medium">{rule.name}</h3>
                        <p className="text-sm text-muted-foreground">{rule.conditionSummary}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <Badge>{modelNames[rule.targetModel] || rule.targetModel}</Badge>
                      <Switch
                        checked={rule.enabled}
                        onCheckedChange={() => toggleRule(rule.id, rule.enabled)}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => deleteRule(rule.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
                
                {rules.length === 0 && (
                  <div className="text-center py-8 text-muted-foreground">
                    暂无路由规则，点击上方"添加规则"按钮创建
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
