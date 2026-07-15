"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Upload,
  Download,
  Globe,
  FileJson,
  Loader2,
  CheckCircle,
  AlertCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface WorkflowImportExportProps {
  workflowId?: string;
  onImport?: (workflow: any) => void;
  onExport?: (format: string, data: any) => void;
}

const SUPPORTED_PLATFORMS = [
  { id: "n8n", name: "n8n", icon: "🔄", description: "n8n 工作流平台" },
  { id: "dify", name: "Dify", icon: "🤖", description: "Dify AI 平台" },
  { id: "coze", name: "Coze", icon: "💬", description: "字节跳动 Coze" },
  { id: "zaep", name: "ZAEP", icon: "⚡", description: "ZAEP 原生格式" },
];

export function WorkflowImportExport({
  workflowId,
  onImport,
  onExport,
}: WorkflowImportExportProps) {
  const [importFormat, setImportFormat] = useState("auto");
  const [importUrl, setImportUrl] = useState("");
  const [exportFormat, setExportFormat] = useState("n8n");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const fileInputRef = useState<HTMLInputElement | null>(null);

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      if (importFormat !== "auto") {
        formData.append("format", importFormat);
      }

      const res = await fetch("/api/workflows/import", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();

      if (data.success) {
        setResult({ type: "success", message: data.message || "导入成功" });
        onImport?.(data.data);
      } else {
        setResult({ type: "error", message: data.error || "导入失败" });
      }
    } catch (err) {
      setResult({
        type: "error",
        message: err instanceof Error ? err.message : "导入失败",
      });
    } finally {
      setLoading(false);
      if (fileInputRef[0]) {
        (fileInputRef[0] as any).value = "";
      }
    }
  };

  const handleUrlImport = async () => {
    if (!importUrl.trim()) return;

    setLoading(true);
    setResult(null);

    try {
      const res = await fetch("/api/workflows/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: importUrl,
          format: importFormat,
        }),
      });

      const data = await res.json();

      if (data.success) {
        setResult({ type: "success", message: data.message || "导入成功" });
        onImport?.(data.data);
      } else {
        setResult({ type: "error", message: data.error || "导入失败" });
      }
    } catch (err) {
      setResult({
        type: "error",
        message: err instanceof Error ? err.message : "导入失败",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    if (!workflowId) return;

    setLoading(true);
    setResult(null);

    try {
      const res = await fetch(
        `/api/workflows/${workflowId}/export?format=${exportFormat}`,
        {
          method: "GET",
        }
      );

      const contentType = res.headers.get("content-type");

      if (contentType?.includes("application/json")) {
        const data = await res.json();
        if (data.success) {
          const blob = new Blob([JSON.stringify(data.data, null, 2)], {
            type: "application/json",
          });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `workflow-${workflowId}-${exportFormat}.json`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);

          setResult({ type: "success", message: "导出成功" });
          onExport?.(exportFormat, data.data);
        } else {
          setResult({ type: "error", message: data.error || "导出失败" });
        }
      } else {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `workflow-${workflowId}-${exportFormat}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        setResult({ type: "success", message: "导出成功" });
      }
    } catch (err) {
      setResult({
        type: "error",
        message: err instanceof Error ? err.message : "导出失败",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-medium mb-3">导入工作流</h3>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm text-muted-foreground mb-1 block">
                平台格式
              </label>
              <Select value={importFormat} onValueChange={setImportFormat}>
                <SelectTrigger>
                  <SelectValue placeholder="自动检测" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">自动检测</SelectItem>
                  {SUPPORTED_PLATFORMS.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.icon} {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm text-muted-foreground mb-1 block">
                上传文件
              </label>
              <input
                ref={fileInputRef as any}
                type="file"
                accept=".json"
                onChange={handleFileImport}
                className="hidden"
                id="workflow-file-upload"
              />
              <Button
                variant="secondary"
                onClick={() =>
                  document.getElementById("workflow-file-upload")?.click()
                }
                disabled={loading}
                className="w-full"
              >
                <Upload className="w-4 h-4 mr-2" />
                选择文件
              </Button>
            </div>
          </div>

          <div className="flex gap-2">
            <Input
              placeholder="输入工作流 URL 地址..."
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              disabled={loading}
            />
            <Button onClick={handleUrlImport} disabled={loading || !importUrl.trim()}>
              {loading ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Globe className="w-4 h-4 mr-2" />
              )}
              从 URL 导入
            </Button>
          </div>
        </div>
      </div>

      {workflowId && (
        <div>
          <h3 className="font-medium mb-3">导出工作流</h3>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-sm text-muted-foreground mb-1 block">
                目标平台
              </label>
              <Select value={exportFormat} onValueChange={setExportFormat}>
                <SelectTrigger>
                  <SelectValue placeholder="选择格式" />
                </SelectTrigger>
                <SelectContent>
                  {SUPPORTED_PLATFORMS.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.icon} {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm text-muted-foreground mb-1 block">
                操作
              </label>
              <Button
                onClick={handleExport}
                disabled={loading}
                className="w-full"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Download className="w-4 h-4 mr-2" />
                )}
                导出
              </Button>
            </div>
          </div>

          <div className="mt-3 p-3 bg-muted/50 rounded-lg">
            <div className="text-sm text-muted-foreground mb-2">支持的平台：</div>
            <div className="flex flex-wrap gap-2">
              {SUPPORTED_PLATFORMS.map((p) => (
                <div
                  key={p.id}
                  className={cn(
                    "px-2 py-1 text-xs rounded-md border",
                    exportFormat === p.id
                      ? "bg-primary/10 border-primary/30 text-primary"
                      : "bg-background border-border"
                  )}
                >
                  {p.icon} {p.name}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {result && (
        <div
          className={cn(
            "p-3 rounded-lg flex items-center gap-2",
            result.type === "success"
              ? "bg-green-50 text-green-700 border border-green-200"
              : "bg-red-50 text-red-700 border border-red-200"
          )}
        >
          {result.type === "success" ? (
            <CheckCircle className="w-5 h-5 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
          )}
          <span>{result.message}</span>
        </div>
      )}
    </div>
  );
}
