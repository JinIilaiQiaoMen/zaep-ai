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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/Toast";
import {
  UserCheck,
  FileText,
  Calendar,
  CheckCircle,
  Clock,
  Plus,
  MoreHorizontal,
  Edit,
  Trash2,
  RefreshCw,
  Users,
  MapPin,
  DollarSign,
  Briefcase,
  Loader2,
  AlertTriangle,
  Eye,
  Mail,
  Phone,
} from "lucide-react";
import { useState, useCallback, useEffect } from "react";
import { cn } from "@/lib/utils";

// 类型定义
interface JobPosition {
  id: string;
  title: string;
  departmentId?: string;
  location?: string;
  type?: string;
  salaryMin?: string;
  salaryMax?: string;
  headcount: number;
  hiredCount: number;
  description: string;
  requirements?: string;
  benefits?: string;
  status: string;
  priority?: string;
  deadline?: string;
  createdAt: string;
}

interface JobApplication {
  id: string;
  positionId: string;
  candidateName: string;
  candidateEmail: string;
  candidatePhone?: string;
  resumeUrl?: string;
  coverLetter?: string;
  source?: string;
  status: string;
  currentStage?: string;
  interviewDate?: string;
  interviewFeedback?: string;
  expectedSalary?: string;
  availableDate?: string;
  notes?: string;
  createdAt: string;
}

interface Stats {
  openPositions: number;
  totalApplications: number;
  interviewing: number;
  offered: number;
}

// 状态配置
const positionStatusConfig: Record<string, { label: string; color: string; bgColor: string }> = {
  open: { label: "招聘中", color: "text-green-600", bgColor: "bg-green-100" },
  closed: { label: "已关闭", color: "text-gray-600", bgColor: "bg-gray-100" },
  filled: { label: "已招满", color: "text-blue-600", bgColor: "bg-blue-100" },
};

const applicationStatusConfig: Record<string, { label: string; color: string; bgColor: string }> = {
  applied: { label: "已投递", color: "text-gray-600", bgColor: "bg-gray-100" },
  screening: { label: "筛选中", color: "text-blue-600", bgColor: "bg-blue-100" },
  interviewed: { label: "面试中", color: "text-amber-600", bgColor: "bg-amber-100" },
  offered: { label: "已发Offer", color: "text-purple-600", bgColor: "bg-purple-100" },
  hired: { label: "已入职", color: "text-green-600", bgColor: "bg-green-100" },
  rejected: { label: "已拒绝", color: "text-red-600", bgColor: "bg-red-100" },
};

export default function RecruitmentPage() {
  // 数据状态
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [stats, setStats] = useState<Stats>({
    openPositions: 0,
    totalApplications: 0,
    interviewing: 0,
    offered: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 对话框状态
  const [isPositionDialogOpen, setIsPositionDialogOpen] = useState(false);
  const [isAppDialogOpen, setIsAppDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 编辑状态
  const [editingPosition, setEditingPosition] = useState<JobPosition | null>(null);
  const [selectedPositionId, setSelectedPositionId] = useState<string | null>(null);

  // 表单数据
  const [positionForm, setPositionForm] = useState({
    title: "",
    location: "",
    type: "full_time",
    salaryMin: "",
    salaryMax: "",
    headcount: 1,
    description: "",
    requirements: "",
    benefits: "",
    priority: "medium",
  });

  // 加载数据
  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/enterprise/recruitment");
      const data = await response.json();

      if (data.success) {
        setPositions(data.positions || []);
        setApplications(data.applications || []);
        setStats(data.stats || {
          openPositions: 0,
          totalApplications: 0,
          interviewing: 0,
          offered: 0,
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

  // 保存职位
  const handleSavePosition = useCallback(async () => {
    if (!positionForm.title.trim()) {
      toast.error("请输入职位名称");
      return;
    }

    setIsSubmitting(true);
    try {
      const url = editingPosition
        ? `/api/enterprise/jobs/${editingPosition.id}`
        : "/api/enterprise/jobs";
      const method = editingPosition ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(positionForm),
      });

      const data = await response.json();
      if (data.success) {
        toast.success(editingPosition ? "职位信息已更新" : "职位创建成功");
        loadData();
        setIsPositionDialogOpen(false);
        setEditingPosition(null);
        setPositionForm({
          title: "",
          location: "",
          type: "full_time",
          salaryMin: "",
          salaryMax: "",
          headcount: 1,
          description: "",
          requirements: "",
          benefits: "",
          priority: "medium",
        });
      } else {
        toast.error(data.error || "操作失败，请稍后重试");
      }
    } catch (err) {
      console.error("Save position error:", err);
      toast.error("网络错误，请检查连接后重试");
    } finally {
      setIsSubmitting(false);
    }
  }, [positionForm, editingPosition, loadData]);

  // 删除职位
  const handleDeletePosition = useCallback(async (id: string) => {
    if (!confirm("确定要删除此职位吗？相关的求职申请也将被删除。")) {
      return;
    }

    try {
      const response = await fetch(`/api/enterprise/jobs/${id}`, {
        method: "DELETE",
      });

      const data = await response.json();
      if (data.success) {
        toast.success("职位已删除");
        loadData();
      } else {
        toast.error(data.error || "删除失败，请稍后重试");
      }
    } catch (err) {
      console.error("Delete position error:", err);
      toast.error("网络错误，请检查连接后重试");
    }
  }, [loadData]);

  // 更新申请状态
  const handleUpdateApplicationStatus = useCallback(async (id: string, status: string) => {
    try {
      const response = await fetch(`/api/enterprise/applications/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });

      const data = await response.json();
      if (data.success) {
        toast.success("申请状态已更新");
        loadData();
      } else {
        toast.error(data.error || "更新失败，请稍后重试");
      }
    } catch (err) {
      console.error("Update application error:", err);
      toast.error("网络错误，请检查连接后重试");
    }
  }, [loadData]);

  // 打开编辑职位对话框
  const openEditPosition = useCallback((position: JobPosition) => {
    setEditingPosition(position);
    setPositionForm({
      title: position.title,
      location: position.location || "",
      type: position.type || "full_time",
      salaryMin: position.salaryMin || "",
      salaryMax: position.salaryMax || "",
      headcount: position.headcount,
      description: position.description,
      requirements: position.requirements || "",
      benefits: position.benefits || "",
      priority: position.priority || "medium",
    });
    setIsPositionDialogOpen(true);
  }, []);

  // 获取职位标题
  const getPositionTitle = (positionId: string) => {
    return positions.find(p => p.id === positionId)?.title || "未知职位";
  };

  // 筛选申请
  const filteredApplications = selectedPositionId
    ? applications.filter(a => a.positionId === selectedPositionId)
    : applications;

  return (
    <MainLayout title="智能招聘">
      <div className="space-y-6">
        {/* 统计卡片 */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats.openPositions}</p>
                  <p className="text-sm text-muted-foreground">招聘职位</p>
                </div>
                <Briefcase className="h-8 w-8 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats.totalApplications}</p>
                  <p className="text-sm text-muted-foreground">求职申请</p>
                </div>
                <FileText className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-amber-600">{stats.interviewing}</p>
                  <p className="text-sm text-muted-foreground">待面试</p>
                </div>
                <Calendar className="h-8 w-8 text-amber-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-green-600">{stats.offered}</p>
                  <p className="text-sm text-muted-foreground">已发Offer</p>
                </div>
                <CheckCircle className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>
        </div>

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
        <Tabs defaultValue="positions" className="space-y-4">
          <div className="flex items-center justify-between">
            <TabsList>
              <TabsTrigger value="positions" className="gap-2">
                <Briefcase className="h-4 w-4" />
                职位管理
              </TabsTrigger>
              <TabsTrigger value="applications" className="gap-2">
                <Users className="h-4 w-4" />
                求职申请
              </TabsTrigger>
            </TabsList>
          </div>

          {/* 职位管理 */}
          <TabsContent value="positions">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>招聘职位</CardTitle>
                    <CardDescription>管理公司招聘职位</CardDescription>
                  </div>
                  <Button
                    onClick={() => {
                      setEditingPosition(null);
                      setPositionForm({
                        title: "",
                        location: "",
                        type: "full_time",
                        salaryMin: "",
                        salaryMax: "",
                        headcount: 1,
                        description: "",
                        requirements: "",
                        benefits: "",
                        priority: "medium",
                      });
                      setIsPositionDialogOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    发布职位
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                ) : positions.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Briefcase className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>暂无招聘职位</p>
                    <Button
                      className="mt-4"
                      onClick={() => {
                        setEditingPosition(null);
                        setPositionForm({
                          title: "",
                          location: "",
                          type: "full_time",
                          salaryMin: "",
                          salaryMax: "",
                          headcount: 1,
                          description: "",
                          requirements: "",
                          benefits: "",
                          priority: "medium",
                        });
                        setIsPositionDialogOpen(true);
                      }}
                    >
                      发布第一个职位
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {positions.map((position) => {
                      const statusConfig = positionStatusConfig[position.status] || positionStatusConfig.open;
                      const appCount = applications.filter(a => a.positionId === position.id).length;

                      return (
                        <Card key={position.id} className="hover:shadow-md transition-shadow">
                          <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                              <div className="flex items-start gap-3">
                                <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center">
                                  <Briefcase className="h-6 w-6 text-primary" />
                                </div>
                                <div>
                                  <div className="flex items-center gap-2">
                                    <h3 className="font-semibold">{position.title}</h3>
                                    <Badge className={cn("text-xs", statusConfig.bgColor, statusConfig.color, "border-0")}>
                                      {statusConfig.label}
                                    </Badge>
                                    {position.priority === "high" && (
                                      <Badge variant="destructive" className="text-xs">紧急</Badge>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-4 mt-1 text-sm text-muted-foreground">
                                    {position.location && (
                                      <span className="flex items-center gap-1">
                                        <MapPin className="h-3 w-3" />
                                        {position.location}
                                      </span>
                                    )}
                                    {position.salaryMin && position.salaryMax && (
                                      <span className="flex items-center gap-1">
                                        <DollarSign className="h-3 w-3" />
                                        {position.salaryMin}K - {position.salaryMax}K
                                      </span>
                                    )}
                                    <span>{position.headcount} 人</span>
                                    <span>{appCount} 份申请</span>
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedPositionId(position.id);
                                  }}
                                >
                                  <Eye className="h-4 w-4 mr-1" />
                                  查看申请
                                </Button>
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" size="icon">
                                      <MoreHorizontal className="h-4 w-4" />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem onClick={() => openEditPosition(position)}>
                                      <Edit className="mr-2 h-4 w-4" />
                                      编辑职位
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      className="text-red-600"
                                      onClick={() => handleDeletePosition(position.id)}
                                    >
                                      <Trash2 className="mr-2 h-4 w-4" />
                                      删除职位
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* 求职申请 */}
          <TabsContent value="applications">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>求职申请</CardTitle>
                    <CardDescription>管理所有求职申请</CardDescription>
                  </div>
                  <Select
                    value={selectedPositionId || "all"}
                    onValueChange={(v) => setSelectedPositionId(v === "all" ? null : v)}
                  >
                    <SelectTrigger className="w-48">
                      <SelectValue placeholder="全部职位" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">全部职位</SelectItem>
                      {positions.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                ) : filteredApplications.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Users className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>暂无求职申请</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredApplications.map((app) => {
                      const statusConfig = applicationStatusConfig[app.status] || applicationStatusConfig.applied;

                      return (
                        <div
                          key={app.id}
                          className="flex items-center justify-between p-4 rounded-lg border hover:bg-accent/50 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center font-semibold">
                              {app.candidateName?.charAt(0) || "U"}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-medium">{app.candidateName}</span>
                                <Badge variant="outline" className="text-xs">
                                  {getPositionTitle(app.positionId)}
                                </Badge>
                                <Badge className={cn("text-xs", statusConfig.bgColor, statusConfig.color, "border-0")}>
                                  {statusConfig.label}
                                </Badge>
                              </div>
                              <div className="flex items-center gap-4 mt-1 text-sm text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <Mail className="h-3 w-3" />
                                  {app.candidateEmail}
                                </span>
                                {app.candidatePhone && (
                                  <span className="flex items-center gap-1">
                                    <Phone className="h-3 w-3" />
                                    {app.candidatePhone}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Select
                              value={app.status}
                              onValueChange={(v) => handleUpdateApplicationStatus(app.id, v)}
                            >
                              <SelectTrigger className="w-28">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="applied">已投递</SelectItem>
                                <SelectItem value="screening">筛选中</SelectItem>
                                <SelectItem value="interviewed">面试中</SelectItem>
                                <SelectItem value="offered">已发Offer</SelectItem>
                                <SelectItem value="hired">已入职</SelectItem>
                                <SelectItem value="rejected">已拒绝</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* 职位对话框 */}
        <Dialog open={isPositionDialogOpen} onOpenChange={setIsPositionDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>{editingPosition ? "编辑职位" : "发布新职位"}</DialogTitle>
              <DialogDescription>
                {editingPosition ? "修改招聘职位信息" : "创建新的招聘职位"}
              </DialogDescription>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-4 pt-4">
              <div className="space-y-2 col-span-2">
                <Label>职位名称 *</Label>
                <Input
                  placeholder="如：高级前端工程师"
                  value={positionForm.title}
                  onChange={(e) => setPositionForm({ ...positionForm, title: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>工作地点</Label>
                <Input
                  placeholder="如：北京"
                  value={positionForm.location}
                  onChange={(e) => setPositionForm({ ...positionForm, location: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>工作类型</Label>
                <Select
                  value={positionForm.type}
                  onValueChange={(v) => setPositionForm({ ...positionForm, type: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="full_time">全职</SelectItem>
                    <SelectItem value="part_time">兼职</SelectItem>
                    <SelectItem value="intern">实习</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>薪资范围 (K/月)</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    placeholder="最低"
                    value={positionForm.salaryMin}
                    onChange={(e) => setPositionForm({ ...positionForm, salaryMin: e.target.value })}
                  />
                  <span>-</span>
                  <Input
                    type="number"
                    placeholder="最高"
                    value={positionForm.salaryMax}
                    onChange={(e) => setPositionForm({ ...positionForm, salaryMax: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>招聘人数</Label>
                <Input
                  type="number"
                  min={1}
                  value={positionForm.headcount}
                  onChange={(e) => setPositionForm({ ...positionForm, headcount: parseInt(e.target.value) || 1 })}
                />
              </div>
              <div className="space-y-2">
                <Label>优先级</Label>
                <Select
                  value={positionForm.priority}
                  onValueChange={(v) => setPositionForm({ ...positionForm, priority: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="high">高</SelectItem>
                    <SelectItem value="medium">中</SelectItem>
                    <SelectItem value="low">低</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 col-span-2">
                <Label>职位描述 *</Label>
                <Textarea
                  placeholder="描述职位职责和工作内容..."
                  value={positionForm.description}
                  onChange={(e) => setPositionForm({ ...positionForm, description: e.target.value })}
                  rows={4}
                />
              </div>
              <div className="space-y-2 col-span-2">
                <Label>任职要求</Label>
                <Textarea
                  placeholder="描述任职资格和技能要求..."
                  value={positionForm.requirements}
                  onChange={(e) => setPositionForm({ ...positionForm, requirements: e.target.value })}
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsPositionDialogOpen(false)}>
                取消
              </Button>
              <Button onClick={handleSavePosition} disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    保存中...
                  </>
                ) : (
                  "保存"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
