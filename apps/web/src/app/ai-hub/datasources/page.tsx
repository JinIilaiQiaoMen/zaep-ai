"use client";

import { useState, useEffect } from "react";
import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  Database, Key, Globe, ExternalLink, Check, Loader2, Eye, EyeOff,
  ShieldCheck, Building2, MapPin, Scale, FileText, Lightbulb, AlertCircle,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiGet, apiPut } from "@/lib/api";

interface DataSourceField {
  key: string;
  label: string;
  type: "apiKey" | "url" | "text";
  required: boolean;
  placeholder?: string;
  helpText?: string;
}

interface DataSourceConfig {
  id: string;
  name: string;
  displayName: string;
  description: string;
  category: "enterprise" | "legal" | "compliance" | "ip" | "location" | "finance";
  fields: DataSourceField[];
  enabled: boolean;
  config: Record<string, string>;
  applyUrl: string;
  docsUrl: string;
  createdAt: string;
  updatedAt: string;
}

const CATEGORY_INFO: Record<string, { label: string; icon: any; color: string }> = {
  enterprise: { label: "企业工商", icon: Building2, color: "text-blue-400" },
  legal: { label: "司法诉讼", icon: Scale, color: "text-red-400" },
  compliance: { label: "合规处罚", icon: ShieldCheck, color: "text-orange-400" },
  ip: { label: "知识产权", icon: Lightbulb, color: "text-purple-400" },
  location: { label: "地理位置", icon: MapPin, color: "text-green-400" },
  finance: { label: "财务数据", icon: FileText, color: "text-cyan-400" },
};

export default function DataSourcesPage() {
  const [configs, setConfigs] = useState<DataSourceConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [formValues, setFormValues] = useState<Record<string, Record<string, string>>>({});
  const { toast } = useToast();

  useEffect(() => {
    loadDataSources();
  }, []);

  const loadDataSources = async () => {
    try {
      setLoading(true);
      const response = await apiGet<{ success: boolean; data: DataSourceConfig[] }>(
        "/api/ai-hub/datasources"
      );
      if (response.success && response.data) {
        const list = Array.isArray(response.data) ? response.data : [];
        setConfigs(list);
        // 初始化表单值（使用脱敏后的值作为默认显示）
        const values: Record<string, Record<string, string>> = {};
        list.forEach((config) => {
          values[config.id] = { ...config.config };
        });
        setFormValues(values);
      }
    } catch (error) {
      toast({ title: "加载数据源配置失败", variant: "destructive" });
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (configId: string) => {
    const config = configs.find((c) => c.id === configId);
    if (!config) return;

    // 检查必填字段
    for (const field of config.fields) {
      if (field.required && !formValues[configId]?.[field.key]) {
        toast({ title: `请填写 ${field.label}`, variant: "destructive" });
        return;
      }
    }

    try {
      setSaving(configId);
      const response = await apiPut<{ success: boolean; data: DataSourceConfig; message: string }>(
        "/api/ai-hub/datasources",
        {
          id: configId,
          config: formValues[configId],
        }
      );

      if (response.success) {
        // 更新本地状态
        setConfigs((prev) =>
          prev.map((c) => (c.id === configId ? { ...c, ...response.data } : c))
        );
        // 更新表单值（使用脱敏后的值）
        setFormValues((prev) => ({
          ...prev,
          [configId]: { ...response.data.config },
        }));
        toast({ title: "配置已保存", description: `${config.displayName} 的配置已更新` });
      }
    } catch (error) {
      toast({ title: "保存失败", variant: "destructive" });
      console.error(error);
    } finally {
      setSaving(null);
    }
  };

  const handleToggleEnabled = async (configId: string, enabled: boolean) => {
    const config = configs.find((c) => c.id === configId);
    if (!config) return;

    // 启用时检查必填字段
    if (enabled) {
      for (const field of config.fields) {
        if (field.required && !formValues[configId]?.[field.key]) {
          toast({
            title: `无法启用`,
            description: `请先填写 ${field.label}`,
            variant: "destructive",
          });
          return;
        }
      }
    }

    try {
      setSaving(configId);
      const response = await apiPut<{ success: boolean; data: DataSourceConfig }>(
        "/api/ai-hub/datasources",
        { id: configId, enabled }
      );

      if (response.success) {
        setConfigs((prev) =>
          prev.map((c) => (c.id === configId ? { ...c, ...response.data } : c))
        );
        toast({
          title: enabled ? "数据源已启用" : "数据源已禁用",
          description: config.displayName,
        });
      }
    } catch (error) {
      toast({ title: "操作失败", variant: "destructive" });
      console.error(error);
    } finally {
      setSaving(null);
    }
  };

  const toggleKeyVisibility = (configId: string, fieldKey: string) => {
    setShowKeys((prev) => ({
      ...prev,
      [`${configId}_${fieldKey}`]: !prev[`${configId}_${fieldKey}`],
    }));
  };

  const handleFieldChange = (configId: string, fieldKey: string, value: string) => {
    setFormValues((prev) => ({
      ...prev,
      [configId]: {
        ...prev[configId],
        [fieldKey]: value,
      },
    }));
  };

  if (loading) {
    return (
      <MainLayout>
        <div className="flex items-center justify-center h-[60vh]">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </MainLayout>
    );
  }

  const enabledCount = configs.filter((c) => c.enabled).length;

  return (
    <MainLayout>
      <div className="container mx-auto p-6 space-y-6">
        {/* 页面标题 */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Database className="h-6 w-6" />
              数据源配置
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              管理企业背调数据源 API Key，配置后系统将自动获取真实企业数据
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-2xl font-bold">{enabledCount}</div>
              <div className="text-xs text-muted-foreground">已启用</div>
            </div>
            <Separator orientation="vertical" className="h-10" />
            <div className="text-right">
              <div className="text-2xl font-bold">{configs.length}</div>
              <div className="text-xs text-muted-foreground">总数据源</div>
            </div>
          </div>
        </div>

        {/* 提示信息 */}
        <Card className="border-blue-500/20 bg-blue-500/5">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-blue-400 mt-0.5 flex-shrink-0" />
              <div className="text-sm space-y-1">
                <p className="font-medium text-blue-400">配置说明</p>
                <p className="text-muted-foreground">
                  1. 在对应平台申请 API Key 后填入下方配置；2. 点击「保存」后再开启启用开关；3.
                  配置即时生效，无需重启服务。
                </p>
                <p className="text-muted-foreground">
                  API Key 存储在本地服务器，前端展示已脱敏处理。
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 数据源卡片列表 */}
        <div className="grid gap-4">
          {configs.map((config) => {
            const catInfo = CATEGORY_INFO[config.category] || CATEGORY_INFO.enterprise;
            const CatIcon = catInfo.icon;
            const isSavingThis = saving === config.id;

            return (
              <Card key={config.id} className={config.enabled ? "border-green-500/30" : ""}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg bg-muted ${catInfo.color}`}>
                        <CatIcon className="h-5 w-5" />
                      </div>
                      <div>
                        <CardTitle className="text-lg flex items-center gap-2">
                          {config.displayName}
                          {config.enabled && (
                            <Badge variant="outline" className="text-green-400 border-green-400/30">
                              <Check className="h-3 w-3 mr-1" />
                              已启用
                            </Badge>
                          )}
                        </CardTitle>
                        <CardDescription className="mt-0.5">{config.description}</CardDescription>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <a
                        href={config.applyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
                      >
                        申请 Key
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href={config.docsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"
                      >
                        文档
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <Separator orientation="vertical" className="h-6" />
                      <Switch
                        checked={config.enabled}
                        onCheckedChange={(checked) => handleToggleEnabled(config.id, checked)}
                        disabled={isSavingThis}
                      />
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4">
                    {config.fields.map((field) => {
                      const fieldKey = `${config.id}_${field.key}`;
                      const showValue = showKeys[fieldKey];
                      const isKeyType = field.type === "apiKey";

                      return (
                        <div key={field.key} className="space-y-2">
                          <div className="flex items-center justify-between">
                            <Label className="text-sm flex items-center gap-1">
                              {isKeyType ? <Key className="h-3.5 w-3.5" /> : <Globe className="h-3.5 w-3.5" />}
                              {field.label}
                              {field.required && <span className="text-red-400">*</span>}
                            </Label>
                            {field.helpText && (
                              <span className="text-xs text-muted-foreground">{field.helpText}</span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <Input
                              type={isKeyType && !showValue ? "password" : "text"}
                              placeholder={field.placeholder || `请输入${field.label}`}
                              value={formValues[config.id]?.[field.key] || ""}
                              onChange={(e) => handleFieldChange(config.id, field.key, e.target.value)}
                              className="flex-1"
                            />
                            {isKeyType && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => toggleKeyVisibility(config.id, field.key)}
                              >
                                {showValue ? (
                                  <EyeOff className="h-4 w-4" />
                                ) : (
                                  <Eye className="h-4 w-4" />
                                )}
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    <div className="flex items-center justify-between pt-2">
                      <div className="text-xs text-muted-foreground">
                        {config.enabled ? (
                          <span className="text-green-400 flex items-center gap-1">
                            <Check className="h-3 w-3" />
                            此数据源已启用，背调报告将自动获取相关数据
                          </span>
                        ) : (
                          <span>
                            配置并启用后，背调报告将自动获取 {config.displayName} 的数据
                          </span>
                        )}
                      </div>
                      <Button
                        size="sm"
                        onClick={() => handleSave(config.id)}
                        disabled={isSavingThis}
                      >
                        {isSavingThis ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
                            保存中...
                          </>
                        ) : (
                          <>
                            <Check className="h-3.5 w-3.5 mr-1" />
                            保存
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </MainLayout>
  );
}
