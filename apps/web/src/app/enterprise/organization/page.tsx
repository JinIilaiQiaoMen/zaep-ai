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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
  Users,
  Building2,
  Plus,
  Search,
  UserCheck,
  Briefcase,
  MoreHorizontal,
  Edit,
  Trash2,
  RefreshCw,
  UserPlus,
  Mail,
  Phone,
  Calendar,
  MapPin,
  ChevronRight,
  Loader2,
  AlertTriangle,
  Clock,
  DollarSign,
  FileText,
  Upload,
  Camera,
  Download,
  Eye,
} from "lucide-react";
import { useState, useCallback, useEffect } from "react";
import { cn } from "@/lib/utils";
import { useForbidden } from "@/hooks/useForbidden";
import { NoPermission } from "@/components/PageState";

// 类型定义
interface Department {
  id: string;
  name: string;
  code?: string;
  parentId?: string;
  managerId?: string;
  description?: string;
  employeeCount: number;
  status: string;
  createdAt: string;
  updatedAt?: string;
}

interface Employee {
  id: string;
  employeeNo: string;
  name: string;
  email: string;
  phone?: string;
  avatar?: string;
  gender?: string;
  birthDate?: string;
  departmentId?: string;
  position?: string;
  level?: string;
  managerId?: string;
  hireDate: string;
  leaveDate?: string;
  status: string;
  employmentType?: string;
  // 合同信息
  contractFile?: string;
  contractStartDate?: string;
  contractEndDate?: string;
  // 薪资信息
  baseSalary?: string;
  salaryType?: string;
  // 联系信息
  address?: string;
  emergencyContact?: string;
  emergencyPhone?: string;
  // 银行信息
  bankName?: string;
  bankAccount?: string;
  createdAt: string;
  // 考勤信息（从关联查询获取）
  lastClockIn?: string;
  todayStatus?: string;
}

interface Stats {
  totalEmployees: number;
  activeEmployees: number;
  totalDepartments: number;
  onLeave: number;
}

// 状态配置
const employeeStatusConfig: Record<string, { label: string; color: string; bgColor: string }> = {
  active: { label: "在职", color: "text-green-600", bgColor: "bg-green-100" },
  on_leave: { label: "休假", color: "text-amber-600", bgColor: "bg-amber-100" },
  inactive: { label: "离职", color: "text-gray-600", bgColor: "bg-gray-100" },
  resigned: { label: "已离职", color: "text-red-600", bgColor: "bg-red-100" },
};

const departmentStatusConfig: Record<string, { label: string; color: string }> = {
  active: { label: "正常运营", color: "text-green-600" },
  inactive: { label: "已停用", color: "text-gray-600" },
};

const employmentTypeConfig: Record<string, string> = {
  full_time: "全职",
  part_time: "兼职",
  intern: "实习",
  contract: "合同工",
};

// 计算工作时长
const calculateWorkDuration = (hireDate: string): string => {
  if (!hireDate || typeof hireDate !== "string") return "--";
  const hire = new Date(hireDate);
  if (isNaN(hire.getTime())) return "--";
  const now = new Date();
  const diffMs = now.getTime() - hire.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  
  if (diffDays < 0) return "未入职";
  if (diffDays < 30) return `${diffDays}天`;
  
  const months = Math.floor(diffDays / 30);
  if (months < 12) return `${months}个月`;
  
  const years = Math.floor(months / 12);
  const remainingMonths = months % 12;
  if (remainingMonths === 0) return `${years}年`;
  return `${years}年${remainingMonths}个月`;
};

// 格式化日期
const formatDate = (dateStr?: string): string => {
  if (!dateStr) return "--";
  const date = new Date(dateStr);
  return date.toLocaleDateString("zh-CN");
};

// 格式化薪资
const formatSalary = (salary?: string): string => {
  if (!salary) return "面议";
  const num = parseFloat(salary);
  if (isNaN(num)) return salary;
  if (num >= 10000) {
    return `${(num / 10000).toFixed(1)}万`;
  }
  return `${num.toLocaleString()}`;
};

export default function OrganizationPage() {
  const { hasForbidden, latest } = useForbidden();
  // 数据状态
  const [departments, setDepartments] = useState<Department[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [stats, setStats] = useState<Stats>({
    totalEmployees: 0,
    activeEmployees: 0,
    totalDepartments: 0,
    onLeave: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 筛选状态
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string | null>(null);

  // 对话框状态
  const [isDeptDialogOpen, setIsDeptDialogOpen] = useState(false);
  const [isEmpDialogOpen, setIsEmpDialogOpen] = useState(false);
  const [isEmpDetailOpen, setIsEmpDetailOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 编辑状态
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [selectedEmp, setSelectedEmp] = useState<Employee | null>(null);

  // 表单数据
  const [deptForm, setDeptForm] = useState({
    name: "",
    code: "",
    description: "",
  });
  const [empForm, setEmpForm] = useState({
    name: "",
    email: "",
    phone: "",
    gender: "male",
    departmentId: "",
    position: "",
    level: "",
    employmentType: "full_time",
    hireDate: new Date().toISOString().split("T")[0],
    baseSalary: "",
    salaryType: "monthly",
    contractFile: "",
    contractStartDate: "",
    contractEndDate: "",
    address: "",
    emergencyContact: "",
    emergencyPhone: "",
    bankName: "",
    bankAccount: "",
  });

  // 加载数据
  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/enterprise/organization");
      const data = await response.json();

      if (data.success) {
        setDepartments(data.departments || []);
        setEmployees(data.employees || []);
        setStats(data.stats || {
          totalEmployees: 0,
          activeEmployees: 0,
          totalDepartments: 0,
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

  // 创建/更新部门
  const handleSaveDept = useCallback(async () => {
    if (!deptForm.name.trim()) {
      toast.error("请输入部门名称");
      return;
    }

    setIsSubmitting(true);
    try {
      const url = editingDept
        ? `/api/enterprise/departments/${editingDept.id}`
        : "/api/enterprise/departments";
      const method = editingDept ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(deptForm),
      });

      const data = await response.json();
      if (data.success) {
        toast.success(editingDept ? "部门信息已更新" : "部门创建成功");
        loadData();
        setIsDeptDialogOpen(false);
        setEditingDept(null);
        setDeptForm({ name: "", code: "", description: "" });
      } else {
        toast.error(data.error || "操作失败，请稍后重试");
      }
    } catch (err) {
      console.error("Save dept error:", err);
      toast.error("网络错误，请检查连接后重试");
    } finally {
      setIsSubmitting(false);
    }
  }, [deptForm, editingDept, loadData]);

  // 删除部门
  const handleDeleteDept = useCallback(async (id: string) => {
    if (!confirm("确定要删除此部门吗？部门下的员工将被移除部门关联。")) {
      return;
    }

    try {
      const response = await fetch(`/api/enterprise/departments/${id}`, {
        method: "DELETE",
      });

      const data = await response.json();
      if (data.success) {
        toast.success("部门已删除");
        loadData();
      } else {
        toast.error(data.error || "删除失败，请稍后重试");
      }
    } catch (err) {
      console.error("Delete dept error:", err);
      toast.error("网络错误，请检查连接后重试");
    }
  }, [loadData]);

  // 创建/更新员工
  const handleSaveEmp = useCallback(async () => {
    if (!empForm.name.trim() || !empForm.email.trim()) {
      toast.error("请填写姓名和邮箱");
      return;
    }

    setIsSubmitting(true);
    try {
      const url = editingEmp
        ? `/api/enterprise/employees/${editingEmp.id}`
        : "/api/enterprise/employees";
      const method = editingEmp ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(empForm),
      });

      const data = await response.json();
      if (data.success) {
        toast.success(editingEmp ? "员工信息已更新" : "员工创建成功");
        loadData();
        setIsEmpDialogOpen(false);
        setEditingEmp(null);
        setEmpForm({
          name: "",
          email: "",
          phone: "",
          gender: "male",
          departmentId: "",
          position: "",
          level: "",
          employmentType: "full_time",
          hireDate: new Date().toISOString().split("T")[0],
          baseSalary: "",
          salaryType: "monthly",
          contractFile: "",
          contractStartDate: "",
          contractEndDate: "",
          address: "",
          emergencyContact: "",
          emergencyPhone: "",
          bankName: "",
          bankAccount: "",
        });
      } else {
        toast.error(data.error || "操作失败，请稍后重试");
      }
    } catch (err) {
      console.error("Save emp error:", err);
      toast.error("网络错误，请检查连接后重试");
    } finally {
      setIsSubmitting(false);
    }
  }, [empForm, editingEmp, loadData]);

  // 删除员工
  const handleDeleteEmp = useCallback(async (id: string) => {
    if (!confirm("确定要删除此员工吗？")) {
      return;
    }

    try {
      const response = await fetch(`/api/enterprise/employees/${id}`, {
        method: "DELETE",
      });

      const data = await response.json();
      if (data.success) {
        toast.success("员工已删除");
        loadData();
        if (selectedEmp?.id === id) {
          setIsEmpDetailOpen(false);
          setSelectedEmp(null);
        }
      } else {
        toast.error(data.error || "删除失败，请稍后重试");
      }
    } catch (err) {
      console.error("Delete emp error:", err);
      toast.error("网络错误，请检查连接后重试");
    }
  }, [loadData, selectedEmp]);

  // 打开编辑部门对话框
  const openEditDept = useCallback((dept: Department) => {
    setEditingDept(dept);
    setDeptForm({
      name: dept.name,
      code: dept.code || "",
      description: dept.description || "",
    });
    setIsDeptDialogOpen(true);
  }, []);

  // 打开编辑员工对话框
  const openEditEmp = useCallback((emp: Employee) => {
    setEditingEmp(emp);
    setEmpForm({
      name: emp.name,
      email: emp.email,
      phone: emp.phone || "",
      gender: emp.gender || "male",
      departmentId: emp.departmentId || "",
      position: emp.position || "",
      level: emp.level || "",
      employmentType: emp.employmentType || "full_time",
      hireDate: emp.hireDate || new Date().toISOString().split("T")[0],
      baseSalary: emp.baseSalary || "",
      salaryType: emp.salaryType || "monthly",
      contractFile: emp.contractFile || "",
      contractStartDate: emp.contractStartDate || "",
      contractEndDate: emp.contractEndDate || "",
      address: emp.address || "",
      emergencyContact: emp.emergencyContact || "",
      emergencyPhone: emp.emergencyPhone || "",
      bankName: emp.bankName || "",
      bankAccount: emp.bankAccount || "",
    });
    setIsEmpDialogOpen(true);
  }, []);

  // 查看员工详情
  const viewEmpDetail = useCallback((emp: Employee) => {
    setSelectedEmp(emp);
    setIsEmpDetailOpen(true);
  }, []);

  // 筛选员工
  const filteredEmployees = employees.filter((emp) => {
    const matchesSearch = !searchQuery ||
      emp.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      emp.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      emp.employeeNo.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesDept = !selectedDepartmentId || emp.departmentId === selectedDepartmentId;
    return matchesSearch && matchesDept;
  });

  // 获取部门员工数
  const getDeptEmployeeCount = (deptId: string) => {
    return employees.filter(e => e.departmentId === deptId && e.status === "active").length;
  };

  // 获取部门名称
  const getDeptName = (deptId?: string) => {
    if (!deptId) return "未分配";
    return departments.find(d => d.id === deptId)?.name || "未知部门";
  };

  // 403：无权限时给出明确提示，而不是留一个空白页
  if (hasForbidden) {
    return (
      <MainLayout title="组织管理">
        <NoPermission
          resource={latest?.url}
          message={latest?.message}
          required={latest?.required}
        />
      </MainLayout>
    );
  }

  return (
    <MainLayout title="组织管理">
      <div className="space-y-6">
        {/* 统计卡片 */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats.totalEmployees}</p>
                  <p className="text-sm text-muted-foreground">员工总数</p>
                </div>
                <Users className="h-8 w-8 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-green-600">{stats.activeEmployees}</p>
                  <p className="text-sm text-muted-foreground">在职员工</p>
                </div>
                <UserCheck className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats.totalDepartments}</p>
                  <p className="text-sm text-muted-foreground">部门数量</p>
                </div>
                <Building2 className="h-8 w-8 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold text-amber-600">{stats.onLeave}</p>
                  <p className="text-sm text-muted-foreground">休假中</p>
                </div>
                <Calendar className="h-8 w-8 text-amber-500" />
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
                <Button data-testid="organization-retry" variant="ghost" size="sm" onClick={loadData}>
                  <RefreshCw className="h-4 w-4 mr-1" />
                  重试
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* 主内容 */}
        <Tabs defaultValue="employees" className="space-y-4">
          <div className="flex items-center justify-between">
            <TabsList>
              <TabsTrigger value="employees" className="gap-2">
                <Users className="h-4 w-4" />
                员工管理
              </TabsTrigger>
              <TabsTrigger value="departments" className="gap-2">
                <Building2 className="h-4 w-4" />
                部门管理
              </TabsTrigger>
            </TabsList>
          </div>

          {/* 员工管理 */}
          <TabsContent value="employees">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>员工列表</CardTitle>
                    <CardDescription>管理公司员工信息</CardDescription>
                  </div>
                  <Button
                    onClick={() => {
                      setEditingEmp(null);
                      setEmpForm({
                        name: "",
                        email: "",
                        phone: "",
                        gender: "male",
                        departmentId: "",
                        position: "",
                        level: "",
                        employmentType: "full_time",
                        hireDate: new Date().toISOString().split("T")[0],
                        baseSalary: "",
                        salaryType: "monthly",
                        contractFile: "",
                        contractStartDate: "",
                        contractEndDate: "",
                        address: "",
                        emergencyContact: "",
                        emergencyPhone: "",
                        bankName: "",
                        bankAccount: "",
                      });
                      setIsEmpDialogOpen(true);
                    }}
                  >
                    <UserPlus className="h-4 w-4 mr-2" />
                    新增员工
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {/* 搜索和筛选 */}
                <div className="flex items-center gap-4 mb-4">
                  <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="搜索员工姓名、工号、邮箱..."
                      className="pl-9"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>
                  <Select
                    value={selectedDepartmentId || "all"}
                    onValueChange={(v) => setSelectedDepartmentId(v === "all" ? null : v)}
                  >
                    <SelectTrigger className="w-40">
                      <SelectValue placeholder="全部部门" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">全部部门</SelectItem>
                      {departments.map((dept) => (
                        <SelectItem key={dept.id} value={dept.id}>
                          {dept.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {isLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                ) : filteredEmployees.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Users className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>{searchQuery || selectedDepartmentId ? "未找到匹配的员工" : "暂无员工数据"}</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredEmployees.map((emp) => {
                      const statusConfig = employeeStatusConfig[emp.status] || employeeStatusConfig.active;

                      return (
                        <div
                          key={emp.id}
                          className="flex items-center justify-between p-4 rounded-lg border hover:bg-accent/50 cursor-pointer transition-colors"
                          onClick={() => viewEmpDetail(emp)}
                        >
                          <div className="flex items-center gap-4">
                            {/* 头像 */}
                            <Avatar className="h-12 w-12">
                              <AvatarImage src={emp.avatar} alt={emp.name} />
                              <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                                {emp.name.charAt(0)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-lg">{emp.name}</span>
                                <Badge variant="outline" className="text-xs">{emp.employeeNo}</Badge>
                                <Badge className={cn("text-xs", statusConfig.bgColor, statusConfig.color, "border-0")}>
                                  {statusConfig.label}
                                </Badge>
                                {emp.position && (
                                  <Badge variant="secondary" className="text-xs">{emp.position}</Badge>
                                )}
                              </div>
                              <div className="flex items-center gap-4 mt-1 text-sm text-muted-foreground">
                                <span>{getDeptName(emp.departmentId)}</span>
                                <span className="flex items-center gap-1">
                                  <Mail className="h-3 w-3" />
                                  {emp.email}
                                </span>
                                {emp.baseSalary && (
                                  <span className="flex items-center gap-1 text-green-600">
                                    <DollarSign className="h-3 w-3" />
                                    {formatSalary(emp.baseSalary)}/月
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            {/* 工作时长 */}
                            <div className="text-right">
                              <p className="text-sm font-medium">{calculateWorkDuration(emp.hireDate)}</p>
                              <p className="text-xs text-muted-foreground">入职 {formatDate(emp.hireDate)}</p>
                            </div>
                            {/* 操作按钮 */}
                            <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  viewEmpDetail(emp);
                                }}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditEmp(emp);
                                }}
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button data-testid="organization-detail" variant="ghost" size="icon">
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => viewEmpDetail(emp)}>
                                    <Eye className="mr-2 h-4 w-4" />
                                    查看详情
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => openEditEmp(emp)}>
                                    <Edit className="mr-2 h-4 w-4" />
                                    编辑信息
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    className="text-red-600"
                                    onClick={() => handleDeleteEmp(emp.id)}
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    删除员工
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* 部门管理 */}
          <TabsContent value="departments">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>部门列表</CardTitle>
                    <CardDescription>管理公司部门架构</CardDescription>
                  </div>
                  <Button data-testid="organization-add"
                    onClick={() => {
                      setEditingDept(null);
                      setDeptForm({ name: "", code: "", description: "" });
                      setIsDeptDialogOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4 mr-2" />
                    新增部门
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                  </div>
                ) : departments.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Building2 className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>暂无部门数据</p>
                    <Button data-testid="organization-create"
                      className="mt-4"
                      onClick={() => {
                        setEditingDept(null);
                        setDeptForm({ name: "", code: "", description: "" });
                        setIsDeptDialogOpen(true);
                      }}
                    >
                      创建第一个部门
                    </Button>
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {departments.map((dept) => {
                      const empCount = getDeptEmployeeCount(dept.id);
                      const statusConfig = departmentStatusConfig[dept.status] || departmentStatusConfig.active;

                      return (
                        <Card key={dept.id} className="hover:shadow-md transition-shadow">
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between mb-3">
                              <div className="flex items-center gap-2">
                                <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                                  <Building2 className="h-5 w-5 text-primary" />
                                </div>
                                <div>
                                  <h3 className="font-semibold">{dept.name}</h3>
                                  {dept.code && (
                                    <Badge variant="outline" className="text-xs">{dept.code}</Badge>
                                  )}
                                </div>
                              </div>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button data-testid="organization-edit" variant="ghost" size="icon">
                                    <MoreHorizontal className="h-4 w-4" />
                                  </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => openEditDept(dept)}>
                                    <Edit className="mr-2 h-4 w-4" />
                                    编辑部门
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    className="text-red-600"
                                    onClick={() => handleDeleteDept(dept.id)}
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    删除部门
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                            <div className="space-y-2 text-sm text-muted-foreground">
                              <div className="flex items-center justify-between">
                                <span>员工数量</span>
                                <span className="font-medium text-foreground">{empCount} 人</span>
                              </div>
                              <div className="flex items-center justify-between">
                                <span>状态</span>
                                <span className={cn("font-medium", statusConfig.color)}>
                                  {statusConfig.label}
                                </span>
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
        </Tabs>

        {/* 部门对话框 */}
        <Dialog open={isDeptDialogOpen} onOpenChange={setIsDeptDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{editingDept ? "编辑部门" : "新增部门"}</DialogTitle>
              <DialogDescription>
                {editingDept ? "修改部门信息" : "创建一个新的部门"}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <div className="space-y-2">
                <Label>部门名称 *</Label>
                <Input
                  placeholder="输入部门名称"
                  value={deptForm.name}
                  onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>部门编码</Label>
                <Input
                  placeholder="输入部门编码（可选）"
                  value={deptForm.code}
                  onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>描述</Label>
                <Textarea
                  placeholder="输入部门描述（可选）"
                  value={deptForm.description}
                  onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })}
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button data-testid="organization-cancel" variant="outline" onClick={() => setIsDeptDialogOpen(false)}>
                取消
              </Button>
              <Button onClick={handleSaveDept} disabled={isSubmitting}>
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

        {/* 员工对话框 */}
        <Dialog open={isEmpDialogOpen} onOpenChange={setIsEmpDialogOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingEmp ? "编辑员工" : "新增员工"}</DialogTitle>
              <DialogDescription>
                {editingEmp ? "修改员工信息" : "添加新员工"}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-6 pt-4">
              {/* 基本信息 */}
              <div>
                <h4 className="font-medium mb-3 flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  基本信息
                </h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>姓名 *</Label>
                    <Input
                      placeholder="员工姓名"
                      value={empForm.name}
                      onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>邮箱 *</Label>
                    <Input
                      type="email"
                      placeholder="email@example.com"
                      value={empForm.email}
                      onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>手机号</Label>
                    <Input
                      placeholder="手机号码"
                      value={empForm.phone}
                      onChange={(e) => setEmpForm({ ...empForm, phone: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>性别</Label>
                    <Select
                      value={empForm.gender}
                      onValueChange={(v) => setEmpForm({ ...empForm, gender: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="male">男</SelectItem>
                        <SelectItem value="female">女</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {/* 工作信息 */}
              <div>
                <h4 className="font-medium mb-3 flex items-center gap-2">
                  <Briefcase className="h-4 w-4" />
                  工作信息
                </h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>所属部门</Label>
                    <Select
                      value={empForm.departmentId}
                      onValueChange={(v) => setEmpForm({ ...empForm, departmentId: v })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="选择部门" />
                      </SelectTrigger>
                      <SelectContent>
                        {departments.map((dept) => (
                          <SelectItem key={dept.id} value={dept.id}>
                            {dept.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>职位</Label>
                    <Input
                      placeholder="如：高级工程师"
                      value={empForm.position}
                      onChange={(e) => setEmpForm({ ...empForm, position: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>职级</Label>
                    <Input
                      placeholder="如：P7"
                      value={empForm.level}
                      onChange={(e) => setEmpForm({ ...empForm, level: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>雇佣类型</Label>
                    <Select
                      value={empForm.employmentType}
                      onValueChange={(v) => setEmpForm({ ...empForm, employmentType: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="full_time">全职</SelectItem>
                        <SelectItem value="part_time">兼职</SelectItem>
                        <SelectItem value="intern">实习</SelectItem>
                        <SelectItem value="contract">合同工</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2 col-span-2">
                    <Label>入职日期 *</Label>
                    <Input
                      type="date"
                      value={empForm.hireDate}
                      onChange={(e) => setEmpForm({ ...empForm, hireDate: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* 薪资信息 */}
              <div>
                <h4 className="font-medium mb-3 flex items-center gap-2">
                  <DollarSign className="h-4 w-4" />
                  薪资信息
                </h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>基本薪资 (元/月)</Label>
                    <Input
                      type="number"
                      placeholder="如：25000"
                      value={empForm.baseSalary}
                      onChange={(e) => setEmpForm({ ...empForm, baseSalary: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>薪资类型</Label>
                    <Select
                      value={empForm.salaryType}
                      onValueChange={(v) => setEmpForm({ ...empForm, salaryType: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="monthly">月薪</SelectItem>
                        <SelectItem value="annual">年薪</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {/* 合同信息 */}
              <div>
                <h4 className="font-medium mb-3 flex items-center gap-2">
                  <FileText className="h-4 w-4" />
                  合同信息
                </h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>合同开始日期</Label>
                    <Input
                      type="date"
                      value={empForm.contractStartDate}
                      onChange={(e) => setEmpForm({ ...empForm, contractStartDate: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>合同结束日期</Label>
                    <Input
                      type="date"
                      value={empForm.contractEndDate}
                      onChange={(e) => setEmpForm({ ...empForm, contractEndDate: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2 col-span-2">
                    <Label>合同文件链接</Label>
                    <Input
                      placeholder="合同文件URL"
                      value={empForm.contractFile}
                      onChange={(e) => setEmpForm({ ...empForm, contractFile: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* 联系信息 */}
              <div>
                <h4 className="font-medium mb-3 flex items-center gap-2">
                  <Phone className="h-4 w-4" />
                  联系信息
                </h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2 col-span-2">
                    <Label>住址</Label>
                    <Input
                      placeholder="详细地址"
                      value={empForm.address}
                      onChange={(e) => setEmpForm({ ...empForm, address: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>紧急联系人</Label>
                    <Input
                      placeholder="紧急联系人姓名"
                      value={empForm.emergencyContact}
                      onChange={(e) => setEmpForm({ ...empForm, emergencyContact: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>紧急联系电话</Label>
                    <Input
                      placeholder="紧急联系电话"
                      value={empForm.emergencyPhone}
                      onChange={(e) => setEmpForm({ ...empForm, emergencyPhone: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* 银行信息 */}
              <div>
                <h4 className="font-medium mb-3 flex items-center gap-2">
                  <DollarSign className="h-4 w-4" />
                  银行信息
                </h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>开户银行</Label>
                    <Input
                      placeholder="如：中国工商银行"
                      value={empForm.bankName}
                      onChange={(e) => setEmpForm({ ...empForm, bankName: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>银行账号</Label>
                    <Input
                      placeholder="银行账号"
                      value={empForm.bankAccount}
                      onChange={(e) => setEmpForm({ ...empForm, bankAccount: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsEmpDialogOpen(false)}>
                取消
              </Button>
              <Button onClick={handleSaveEmp} disabled={isSubmitting}>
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

        {/* 员工详情对话框 */}
        <Dialog open={isEmpDetailOpen} onOpenChange={setIsEmpDetailOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>员工详情</DialogTitle>
            </DialogHeader>
            {selectedEmp && (
              <div className="space-y-6 pt-4">
                {/* 头部信息 */}
                <div className="flex items-start gap-4">
                  <Avatar className="h-20 w-20">
                    <AvatarImage src={selectedEmp.avatar} alt={selectedEmp.name} />
                    <AvatarFallback className="bg-primary/10 text-primary text-2xl font-semibold">
                      {selectedEmp.name.charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <h2 className="text-xl font-bold">{selectedEmp.name}</h2>
                      <Badge variant="outline">{selectedEmp.employeeNo}</Badge>
                      <Badge className={cn(
                        employeeStatusConfig[selectedEmp.status]?.bgColor,
                        employeeStatusConfig[selectedEmp.status]?.color,
                        "border-0"
                      )}>
                        {employeeStatusConfig[selectedEmp.status]?.label || "未知"}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-4 text-sm text-muted-foreground">
                      {selectedEmp.position && <span>{selectedEmp.position}</span>}
                      <span>{getDeptName(selectedEmp.departmentId)}</span>
                    </div>
                  </div>
                </div>

                {/* 工作统计 */}
                <Card>
                  <CardContent className="p-4">
                    <div className="grid grid-cols-3 gap-4 text-center">
                      <div>
                        <p className="text-2xl font-bold text-primary">{calculateWorkDuration(selectedEmp.hireDate)}</p>
                        <p className="text-sm text-muted-foreground">在职时长</p>
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-green-600">{formatSalary(selectedEmp.baseSalary)}</p>
                        <p className="text-sm text-muted-foreground">月薪</p>
                      </div>
                      <div>
                        <p className="text-2xl font-bold">{employmentTypeConfig[selectedEmp.employmentType || "full_time"]}</p>
                        <p className="text-sm text-muted-foreground">雇佣类型</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* 详细信息 */}
                <div className="grid grid-cols-2 gap-6">
                  {/* 基本信息 */}
                  <div>
                    <h4 className="font-medium mb-3 flex items-center gap-2">
                      <Users className="h-4 w-4" />
                      基本信息
                    </h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">邮箱</span>
                        <span>{selectedEmp.email}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">手机号</span>
                        <span>{selectedEmp.phone || "--"}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">性别</span>
                        <span>{selectedEmp.gender === "male" ? "男" : selectedEmp.gender === "female" ? "女" : "--"}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">职级</span>
                        <span>{selectedEmp.level || "--"}</span>
                      </div>
                    </div>
                  </div>

                  {/* 入职信息 */}
                  <div>
                    <h4 className="font-medium mb-3 flex items-center gap-2">
                      <Calendar className="h-4 w-4" />
                      入职信息
                    </h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">入职日期</span>
                        <span>{formatDate(selectedEmp.hireDate)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">离职日期</span>
                        <span>{formatDate(selectedEmp.leaveDate)}</span>
                      </div>
                    </div>
                  </div>

                  {/* 合同信息 */}
                  <div>
                    <h4 className="font-medium mb-3 flex items-center gap-2">
                      <FileText className="h-4 w-4" />
                      合同信息
                    </h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">合同开始</span>
                        <span>{formatDate(selectedEmp.contractStartDate)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">合同结束</span>
                        <span>{formatDate(selectedEmp.contractEndDate)}</span>
                      </div>
                      {selectedEmp.contractFile && (
                        <div className="flex justify-between items-center">
                          <span className="text-muted-foreground">合同文件</span>
                          <Button variant="link" size="sm" className="h-auto p-0" asChild>
                            <a href={selectedEmp.contractFile} target="_blank" rel="noopener noreferrer">
                              <Download className="h-4 w-4 mr-1" />
                              下载
                            </a>
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 联系信息 */}
                  <div>
                    <h4 className="font-medium mb-3 flex items-center gap-2">
                      <Phone className="h-4 w-4" />
                      联系信息
                    </h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">住址</span>
                        <span>{selectedEmp.address || "--"}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">紧急联系人</span>
                        <span>{selectedEmp.emergencyContact || "--"}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">紧急联系电话</span>
                        <span>{selectedEmp.emergencyPhone || "--"}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 操作按钮 */}
                <div className="flex justify-end gap-2 pt-4 border-t">
                  <Button variant="outline" onClick={() => handleDeleteEmp(selectedEmp.id)}>
                    <Trash2 className="h-4 w-4 mr-2" />
                    删除
                  </Button>
                  <Button onClick={() => {
                    setIsEmpDetailOpen(false);
                    openEditEmp(selectedEmp);
                  }}>
                    <Edit className="h-4 w-4 mr-2" />
                    编辑
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
