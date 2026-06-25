"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Clock,
  Calendar,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Plus,
  RefreshCw,
  Users,
  Timer,
  CalendarDays,
  Fingerprint,
  Loader2,
  TrendingUp,
  UserCheck,
  FileText,
} from "lucide-react";
import { useState, useCallback, useEffect } from "react";
import { cn } from "@/lib/utils";

// 类型定义
interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName?: string;
  date: string;
  clockIn?: string;
  clockOut?: string;
  status: string;
  workHours?: number;
  location?: string;
  notes?: string;
  createdAt: string;
}

interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName?: string;
  type: string;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: string;
  approverId?: string;
  approverName?: string;
  approvalNote?: string;
  createdAt: string;
}

interface Stats {
  totalEmployees: number;
  presentToday: number;
  absentToday: number;
  lateToday: number;
  onLeave: number;
}

// 状态配置
const attendanceStatusConfig: Record<string, { label: string; color: string; bgColor: string }> = {
  present: { label: "正常", color: "text-green-600", bgColor: "bg-green-100" },
  late: { label: "迟到", color: "text-amber-600", bgColor: "bg-amber-100" },
  early_leave: { label: "早退", color: "text-orange-600", bgColor: "bg-orange-100" },
  absent: { label: "缺勤", color: "text-red-600", bgColor: "bg-red-100" },
  leave: { label: "请假", color: "text-blue-600", bgColor: "bg-blue-100" },
};

const leaveStatusConfig: Record<string, { label: string; color: string; bgColor: string }> = {
  pending: { label: "待审批", color: "text-amber-600", bgColor: "bg-amber-100" },
  approved: { label: "已批准", color: "text-green-600", bgColor: "bg-green-100" },
  rejected: { label: "已拒绝", color: "text-red-600", bgColor: "bg-red-100" },
  cancelled: { label: "已取消", color: "text-gray-600", bgColor: "bg-gray-100" },
};

const leaveTypeConfig: Record<string, string> = {
  annual: "年假",
  sick: "病假",
  personal: "事假",
  marriage: "婚假",
  maternity: "产假",
  paternity: "陪产假",
  bereavement: "丧假",
  other: "其他",
};

export default function AttendancePage() {
  // 数据状态
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [stats, setStats] = useState<Stats>({
    totalEmployees: 0,
    presentToday: 0,
    absentToday: 0,
    lateToday: 0,
    onLeave: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 对话框状态
  const [isLeaveDialogOpen, setIsLeaveDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 筛选状态
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split("T")[0]);
  const [selectedStatus, setSelectedStatus] = useState<string>("all");

  // 表单数据
  const [leaveForm, setLeaveForm] = useState({
    employeeId: "",
    type: "personal",
    startDate: "",
    endDate: "",
    reason: "",
  });

  // 加载数据
  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/enterprise/attendance");
      const data = await response.json();

      if (data.success) {
        setRecords(data.records || []);
        setLeaves(data.leaves || []);
        setStats(data.stats || {
          totalEmployees: 0,
          presentToday: 0,
          absentToday: 0,
          lateToday: 0,
          onLeave: 0,
        });
      } else {
        setError(data.error || "加载数据失败");
      }
    } catch (err) {
      console.error("Load error:", err);
      setError("网络错误，请稍后重试");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // 提交请假申请
  const handleSubmitLeave = useCallback(async () => {
    if (!leaveForm.employeeId.trim()) {
      alert("请输入员工ID");
      return;
    }
    if (!leaveForm.startDate || !leaveForm.endDate) {
      alert("请选择请假日期");
      return;
    }
    if (!leaveForm.reason.trim()) {
      alert("请填写请假原因");
      return;
    }

    setIsSubmitting(true);
    try {
      const startDate = new Date(leaveForm.startDate);
      const endDate = new Date(leaveForm.endDate);
      const days = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;

      const response = await fetch("/api/enterprise/leaves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...leaveForm,
          days,
        }),
      });

      const data = await response.json();
      if (data.success) {
        loadData();
        setIsLeaveDialogOpen(false);
        setLeaveForm({
          employeeId: "",
          type: "personal",
          startDate: "",
          endDate: "",
          reason: "",
        });
      } else {
        alert(data.error || "提交失败");
      }
    } catch (err) {
      console.error("Submit leave error:", err);
      alert("提交失败，请稍后重试");
    } finally {
      setIsSubmitting(false);
    }
  }, [leaveForm, loadData]);

  // 审批请假
  const handleApproveLeave = useCallback(async (id: string, approve: boolean, note?: string) => {
    try {
      const response = await fetch(`/api/enterprise/leaves/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: approve ? "approved" : "rejected",
          approverId: "admin",
          approvalNote: note || "",
        }),
      });

      const data = await response.json();
      if (data.success) {
        loadData();
      } else {
        alert(data.error || "审批失败");
      }
    } catch (err) {
      console.error("Approve leave error:", err);
      alert("审批失败，请稍后重试");
    }
  }, [loadData]);

  // 计算出勤率
  const attendanceRate = stats.totalEmployees > 0 
    ? Math.round((stats.presentToday / stats.totalEmployees) * 100) 
    : 0;

  // 筛选考勤记录
  const filteredRecords = records.filter(r => {
    if (selectedStatus !== "all" && r.status !== selectedStatus) {
      return false;
    }
    return r.date === selectedDate;
  });

  // 待审批请假
  const pendingLeaves = leaves.filter(l => l.status === "pending");

  return (
    <MainLayout title="考勤系统">
      <div className="space-y-6">
        {/* 统计卡片 */}
        <div className="grid gap-4 md:grid-cols-5">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats.totalEmployees}</p>
                  <p className="text-sm text-muted-foreground">总员工数</p>
                </div>
                <Users className="h-8 w-8 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-green-600">{stats.presentToday}</p>
                  <p className="text-sm text-muted-foreground">今日出勤</p>
                </div>
                <UserCheck className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-amber-600">{stats.lateToday}</p>
                  <p className="text-sm text-muted-foreground">今日迟到</p>
                </div>
                <Timer className="h-8 w-8 text-amber-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-red-600">{stats.absentToday}</p>
                  <p className="text-sm text-muted-foreground">今日缺勤</p>
                </div>
                <XCircle className="h-8 w-8 text-red-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-blue-600">{stats.onLeave}</p>
                  <p className="text-sm text-muted-foreground">请假中</p>
                </div>
                <CalendarDays className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 出勤率卡片 */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium">今日出勤率</span>
              <span className="text-2xl font-bold">{attendanceRate}%</span>
            </div>
            <div className="h-2 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${attendanceRate}%` }}
              />
            </div>
          </CardContent>
        </Card>

        {/* 错误提示 */}
        {error && (
          <Card className="border-red-200 bg-red-50">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 text-red-700">
                <AlertTriangle className="h-5 w-5" />
                <span>{error}</span>
                <Button variant="ghost" size="sm" onClick={loadData}>
                  <RefreshCw className="h-4 w-4 mr-1" />
                  重试
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* 主内容 */}
        <Tabs defaultValue="records" className="space-y-4">
          <div className="flex items-center justify-between">
            <TabsList>
              <TabsTrigger value="records" className="gap-2">
                <Fingerprint className="h-4 w-4" />
                考勤记录
              </TabsTrigger>
              <TabsTrigger value="leaves" className="gap-2">
                <FileText className="h-4 w-4" />
                请假管理
              </TabsTrigger>
            </TabsList>
            <Button onClick={() => setIsLeaveDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              申请请假
            </Button>
          </div>

          {/* 考勤记录 */}
          <TabsContent value="records">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>考勤记录</CardTitle>
                    <CardDescription>查看员工考勤打卡记录</CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="w-40"
                    />
                    <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                      <SelectTrigger className="w-28">
                        <SelectValue placeholder="状态" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">全部</SelectItem>
                        <SelectItem value="present">正常</SelectItem>
                        <SelectItem value="late">迟到</SelectItem>
                        <SelectItem value="early_leave">早退</SelectItem>
                        <SelectItem value="absent">缺勤</SelectItem>
                        <SelectItem value="leave">请假</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                ) : filteredRecords.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Fingerprint className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>暂无考勤记录</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredRecords.map((record) => {
                      const statusConfig = attendanceStatusConfig[record.status] || attendanceStatusConfig.present;

                      return (
                        <div
                          key={record.id}
                          className="flex items-center justify-between p-4 rounded-lg border hover:bg-accent/50 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center font-semibold">
                              {record.employeeName?.charAt(0) || "U"}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-medium">{record.employeeName || "未知员工"}</span>
                                <Badge className={cn("text-xs", statusConfig.bgColor, statusConfig.color, "border-0")}>
                                  {statusConfig.label}
                                </Badge>
                              </div>
                              <div className="flex items-center gap-4 mt-1 text-sm text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  上班: {record.clockIn || "--:--"}
                                </span>
                                <span className="flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  下班: {record.clockOut || "--:--"}
                                </span>
                                <span>工时: {record.workHours ? `${record.workHours}h` : "--"}</span>
                              </div>
                            </div>
                          </div>
                          <div className="text-sm text-muted-foreground">
                            {record.location || "未知地点"}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* 请假管理 */}
          <TabsContent value="leaves">
            <div className="grid gap-4 md:grid-cols-2">
              {/* 待审批 */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-amber-500" />
                    待审批 ({pendingLeaves.length})
                  </CardTitle>
                  <CardDescription>等待审批的请假申请</CardDescription>
                </CardHeader>
                <CardContent>
                  {isLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : pendingLeaves.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <CheckCircle className="h-8 w-8 mx-auto mb-2 opacity-50" />
                      <p className="text-sm">暂无待审批请假</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {pendingLeaves.map((leave) => (
                        <div
                          key={leave.id}
                          className="p-3 rounded-lg border bg-amber-50/50"
                        >
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <span className="font-medium">{leave.employeeName || "员工"}</span>
                              <Badge variant="outline" className="text-xs">
                                {leaveTypeConfig[leave.type] || leave.type}
                              </Badge>
                            </div>
                            <span className="text-sm text-muted-foreground">
                              {leave.days}天
                            </span>
                          </div>
                          <div className="text-sm text-muted-foreground mb-2">
                            {leave.startDate} 至 {leave.endDate}
                          </div>
                          <div className="text-sm mb-3">{leave.reason}</div>
                          <div className="flex justify-end gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleApproveLeave(leave.id, false)}
                            >
                              拒绝
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => handleApproveLeave(leave.id, true)}
                            >
                              批准
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* 所有请假记录 */}
              <Card>
                <CardHeader>
                  <CardTitle>请假记录</CardTitle>
                  <CardDescription>所有请假申请记录</CardDescription>
                </CardHeader>
                <CardContent>
                  {isLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : leaves.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <CalendarDays className="h-8 w-8 mx-auto mb-2 opacity-50" />
                      <p className="text-sm">暂无请假记录</p>
                    </div>
                  ) : (
                    <ScrollArea className="h-[400px]">
                      <div className="space-y-2">
                        {leaves.map((leave) => {
                          const statusConfig = leaveStatusConfig[leave.status] || leaveStatusConfig.pending;

                          return (
                            <div
                              key={leave.id}
                              className="flex items-center justify-between p-3 rounded-lg border"
                            >
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-medium">{leave.employeeName || "员工"}</span>
                                  <Badge variant="outline" className="text-xs">
                                    {leaveTypeConfig[leave.type] || leave.type}
                                  </Badge>
                                </div>
                                <div className="text-sm text-muted-foreground mt-1">
                                  {leave.startDate} 至 {leave.endDate} ({leave.days}天)
                                </div>
                              </div>
                              <Badge className={cn("text-xs", statusConfig.bgColor, statusConfig.color, "border-0")}>
                                {statusConfig.label}
                              </Badge>
                            </div>
                          );
                        })}
                      </div>
                    </ScrollArea>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>

        {/* 请假申请对话框 */}
        <Dialog open={isLeaveDialogOpen} onOpenChange={setIsLeaveDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>申请请假</DialogTitle>
              <DialogDescription>填写请假申请信息</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <div className="space-y-2">
                <Label>员工ID</Label>
                <Input
                  placeholder="输入员工ID"
                  value={leaveForm.employeeId}
                  onChange={(e) => setLeaveForm({ ...leaveForm, employeeId: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>请假类型</Label>
                <Select
                  value={leaveForm.type}
                  onValueChange={(v) => setLeaveForm({ ...leaveForm, type: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="annual">年假</SelectItem>
                    <SelectItem value="sick">病假</SelectItem>
                    <SelectItem value="personal">事假</SelectItem>
                    <SelectItem value="marriage">婚假</SelectItem>
                    <SelectItem value="maternity">产假</SelectItem>
                    <SelectItem value="paternity">陪产假</SelectItem>
                    <SelectItem value="bereavement">丧假</SelectItem>
                    <SelectItem value="other">其他</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>开始日期</Label>
                  <Input
                    type="date"
                    value={leaveForm.startDate}
                    onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>结束日期</Label>
                  <Input
                    type="date"
                    value={leaveForm.endDate}
                    onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>请假原因</Label>
                <Textarea
                  placeholder="请详细说明请假原因..."
                  value={leaveForm.reason}
                  onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsLeaveDialogOpen(false)}>
                取消
              </Button>
              <Button onClick={handleSubmitLeave} disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    提交中...
                  </>
                ) : (
                  "提交申请"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
