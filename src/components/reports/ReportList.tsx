"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FileText,
  Download,
  Eye,
  Plus,
  Clock,
  Settings,
  RefreshCw,
  Trash2,
  Calendar,
  ChevronRight,
} from "lucide-react";
import { exportToExcel } from "@/lib/export-utils";
import { toast } from "sonner";

export interface Report {
  id: string;
  name: string;
  type: "business_plan" | "sales_analysis" | "customer_analysis" | "inventory_report";
  status: "generated" | "generating" | "failed";
  generatedAt: string;
  data: ReportData;
}

export interface ReportData {
  title?: string;
  summary?: Record<string, any>;
  tables?: Array<{
    name: string;
    headers: string[];
    data: any[][];
  }>;
  charts?: Array<{
    name: string;
    description: string;
    data: any[];
  }>;
  businessPlan?: any;
}

export interface ReportSettings {
  frequency: "daily" | "weekly" | "monthly";
  lastGeneratedAt: string;
  nextScheduledAt: string;
}

const reportTypeLabels: Record<string, string> = {
  business_plan: "业务规划报告",
  sales_analysis: "销售分析报告",
  customer_analysis: "客户分析报告",
  inventory_report: "库存报告",
};

const frequencyLabels: Record<string, string> = {
  daily: "每日",
  weekly: "每周",
  monthly: "每月",
};

export function ReportList() {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState<ReportSettings>({
    frequency: "weekly",
    lastGeneratedAt: "",
    nextScheduledAt: "",
  });
  const [generatingReport, setGeneratingReport] = useState(false);
  const [reportTypeToGenerate, setReportTypeToGenerate] = useState("business_plan");

  const fetchReports = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/reports");
      const result = await response.json();
      if (result.success) {
        setReports(result.data);
      }
    } catch (error) {
      console.error("获取报告列表失败:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchSettings = async () => {
    try {
      const response = await fetch("/api/reports/settings");
      const result = await response.json();
      if (result.success) {
        setSettings(result.data);
      }
    } catch (error) {
      console.error("获取报告设置失败:", error);
    }
  };

  useEffect(() => {
    fetchReports();
    fetchSettings();
  }, []);

  const generateReport = async () => {
    setGeneratingReport(true);
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: reportTypeToGenerate }),
      });
      const result = await response.json();
      if (result.success) {
        toast.success("报告生成成功！");
        fetchReports();
      } else {
        toast.error("报告生成失败");
      }
    } catch (error) {
      console.error("生成报告失败:", error);
      toast.error("报告生成失败");
    } finally {
      setGeneratingReport(false);
    }
  };

  const downloadReport = async (report: Report) => {
    try {
      toast.loading("正在导出报告...", { id: "export-report" });
      await exportToExcel(report.data, {
        fileName: report.name.replace(/[/\\:*?"<>|]/g, "_"),
      });
      toast.success("报告导出成功！", { id: "export-report" });
    } catch (error) {
      console.error("导出报告失败:", error);
      toast.error("报告导出失败", { id: "export-report" });
    }
  };

  const deleteReport = async (id: string) => {
    try {
      const response = await fetch(`/api/reports/${id}`, {
        method: "DELETE",
      });
      const result = await response.json();
      if (result.success) {
        toast.success("报告删除成功！");
        fetchReports();
      } else {
        toast.error("删除失败");
      }
    } catch (error) {
      console.error("删除报告失败:", error);
      toast.error("删除失败");
    }
  };

  const updateSettings = async () => {
    try {
      const response = await fetch("/api/reports/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ frequency: settings.frequency }),
      });
      const result = await response.json();
      if (result.success) {
        setSettings(result.data);
        toast.success("设置更新成功！");
        setShowSettings(false);
      } else {
        toast.error("设置更新失败");
      }
    } catch (error) {
      console.error("更新设置失败:", error);
      toast.error("设置更新失败");
    }
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return "-";
    return new Date(dateString).toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <FileText className="h-4 w-4" />
              报告管理
            </CardTitle>
            <CardDescription>已生成 {reports.length} 份报告</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Dialog open={showSettings} onOpenChange={setShowSettings}>
              <DialogTrigger asChild>
                <Button variant="ghost" size="sm" className="h-8">
                  <Settings className="h-4 w-4" />
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <Clock className="h-5 w-5" />
                    报告生成设置
                  </DialogTitle>
                  <DialogDescription>设置AI分析报告的自动生成频率</DialogDescription>
                </DialogHeader>
                <div className="space-y-6 pt-4">
                  <div>
                    <label className="text-sm font-medium mb-2 block">
                      生成频率
                    </label>
                    <Select
                      value={settings.frequency}
                      onValueChange={(value) =>
                        setSettings((prev) => ({ ...prev, frequency: value as ReportSettings["frequency"] }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="选择频率" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="daily">每日</SelectItem>
                        <SelectItem value="weekly">每周</SelectItem>
                        <SelectItem value="monthly">每月</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2 text-sm text-muted-foreground">
                    <div className="flex justify-between">
                      <span>上次生成时间</span>
                      <span>{formatDate(settings.lastGeneratedAt)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>下次计划生成</span>
                      <span>{formatDate(settings.nextScheduledAt)}</span>
                    </div>
                  </div>
                  <div className="flex gap-3 pt-4">
                    <Button variant="outline" onClick={() => setShowSettings(false)}>
                      取消
                    </Button>
                    <Button onClick={updateSettings}>保存设置</Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
            <Dialog>
              <DialogTrigger asChild>
                <Button size="sm" className="h-8">
                  <Plus className="h-4 w-4 mr-1" />
                  生成报告
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>生成新报告</DialogTitle>
                  <DialogDescription>选择要生成的报告类型</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 pt-4">
                  <Select
                    value={reportTypeToGenerate}
                    onValueChange={setReportTypeToGenerate}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="选择报告类型" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="business_plan">业务规划报告</SelectItem>
                      <SelectItem value="sales_analysis">销售分析报告</SelectItem>
                      <SelectItem value="customer_analysis">客户分析报告</SelectItem>
                      <SelectItem value="inventory_report">库存报告</SelectItem>
                    </SelectContent>
                  </Select>
                  <div className="flex gap-3 pt-4">
                    <Button variant="outline" onClick={() => {}}>
                      取消
                    </Button>
                    <Button onClick={generateReport} disabled={generatingReport}>
                      {generatingReport ? (
                        <>
                          <RefreshCw className="h-4 w-4 mr-1 animate-spin" />
                          生成中...
                        </>
                      ) : (
                        <>
                          <Plus className="h-4 w-4 mr-1" />
                          生成报告
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <RefreshCw className="h-6 w-6 animate-spin" />
            </div>
          ) : reports.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <FileText className="h-12 w-12 mx-auto mb-3 opacity-50" />
              <p>暂无报告</p>
              <p className="text-sm">点击上方按钮生成第一份报告</p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2">
              {reports.map((report) => (
                <div
                  key={report.id}
                  className="flex items-center justify-between p-3 bg-muted/50 rounded-lg hover:bg-muted transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-primary" />
                      <span className="font-medium truncate">{report.name}</span>
                      <Badge variant="secondary" className="text-xs">
                        {reportTypeLabels[report.type]}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
                      <Calendar className="h-3 w-3" />
                      <span>{formatDate(report.generatedAt)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <Eye className="h-4 w-4" />
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
                        <DialogHeader>
                          <DialogTitle>{report.name}</DialogTitle>
                          <DialogDescription>
                            {reportTypeLabels[report.type]} - {formatDate(report.generatedAt)}
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-6 pt-4">
                          {report.data.summary && (
                            <div>
                              <h3 className="font-medium mb-3">报告摘要</h3>
                              <div className="grid grid-cols-2 gap-3">
                                {Object.entries(report.data.summary).map(([key, value]) => (
                                  <div key={key} className="flex justify-between p-2 bg-muted/50 rounded">
                                    <span className="text-muted-foreground">{key}</span>
                                    <span className="font-medium">{value}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          {report.data.tables && report.data.tables.length > 0 && (
                            <div>
                              <h3 className="font-medium mb-3">数据表格</h3>
                              <div className="space-y-4">
                                {report.data.tables.map((table, idx) => (
                                  <div key={idx}>
                                    <h4 className="text-sm font-medium mb-2">{table.name}</h4>
                                    <div className="border rounded overflow-hidden">
                                      <table className="w-full text-sm">
                                        <thead>
                                          <tr className="bg-muted">
                                            {table.headers.map((header, hIdx) => (
                                              <th key={hIdx} className="px-3 py-2 text-left">
                                                {header}
                                              </th>
                                            ))}
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {table.data.map((row, rIdx) => (
                                            <tr key={rIdx} className="border-t">
                                              {row.map((cell, cIdx) => (
                                                <td key={cIdx} className="px-3 py-2">
                                                  {cell}
                                                </td>
                                              ))}
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          {report.data.businessPlan && (
                            <div>
                              <h3 className="font-medium mb-3">业务规划详情</h3>
                              <div className="space-y-4">
                                <div>
                                  <h4 className="text-sm font-medium mb-1">执行摘要</h4>
                                  <p className="text-sm text-muted-foreground">
                                    {report.data.businessPlan.executiveSummary}
                                  </p>
                                </div>
                                <div>
                                  <h4 className="text-sm font-medium mb-2">关键目标</h4>
                                  <ul className="space-y-1">
                                    {report.data.businessPlan.keyObjectives.map((obj: string, idx: number) => (
                                      <li key={idx} className="text-sm flex items-center gap-2">
                                        <ChevronRight className="h-3 w-3" />
                                        {obj}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                                <div>
                                  <h4 className="text-sm font-medium mb-2">行动计划</h4>
                                  <div className="space-y-2">
                                    {report.data.businessPlan.actionPlan.map((action: { id: string; title: string; priority: string; description: string; responsible: string; deadline: string }) => (
                                      <div
                                        key={action.id}
                                        className="p-3 bg-muted/50 rounded border-l-4 border-primary"
                                      >
                                        <div className="flex items-center justify-between mb-1">
                                          <span className="font-medium">{action.title}</span>
                                          <Badge
                                            className={
                                              action.priority === "high"
                                                ? "bg-red-100 text-red-700"
                                                : action.priority === "medium"
                                                ? "bg-yellow-100 text-yellow-700"
                                                : "bg-gray-100 text-gray-700"
                                            }
                                          >
                                            {action.priority === "high"
                                              ? "高优先级"
                                              : action.priority === "medium"
                                              ? "中优先级"
                                              : "低优先级"}
                                          </Badge>
                                        </div>
                                        <p className="text-sm text-muted-foreground mb-2">
                                          {action.description}
                                        </p>
                                        <div className="flex items-center gap-4 text-xs text-muted-foreground">
                                          <span>负责人: {action.responsible}</span>
                                          <span>截止: {action.deadline}</span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </DialogContent>
                    </Dialog>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => downloadReport(report)}
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-red-500 hover:text-red-600"
                      onClick={() => deleteReport(report.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
