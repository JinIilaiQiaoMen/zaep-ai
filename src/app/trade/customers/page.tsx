"use client";

import { useRouter } from "next/navigation";
import { MainLayout } from "@/components/layout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Users,
  Search,
  Plus,
  Building2,
  Mail,
  Phone,
  Calendar,
  Star,
  UserCheck,
  UserX,
  MoreHorizontal,
  Edit,
  Trash2,
  ArrowRight,
  Sparkles,
  Target,
  DollarSign,
  Loader2,
  CheckCircle,
} from "lucide-react";
import { useState, useMemo, useEffect, useCallback } from "react";
import { cn } from "@/lib/utils";

// 客户数据类型（融合API和页面需求）
interface Customer {
  id: string;
  name: string;
  company: string;
  industry: string;
  country: string;
  email: string;
  phone: string;
  score?: number;
  source?: string;
  notes?: string;
  tier?: "VIP" | "Premium" | "Standard";
  totalOrders?: number;
  totalAmount?: number;
  status: "active" | "inactive";
  lifecycleStage: "lead" | "prospect" | "customer" | "churned";
  createdAt: string;
  lastContact?: string;
  tags: string[];
}

const API_BASE = "/api/trade/customers";

export default function CustomerPage() {
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState<string>("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [isConverting, setIsConverting] = useState<string | null>(null);
  const [importCount, setImportCount] = useState(0);
  const [isSaving, setIsSaving] = useState(false);

  // 表单状态
  const [formData, setFormData] = useState<Partial<Customer>>({
    name: "",
    company: "",
    industry: "",
    country: "",
    email: "",
    phone: "",
    source: "",
    notes: "",
    tags: [],
  });

  // ========== 从 API 加载数据 ==========
  const fetchCustomers = useCallback(async () => {
    try {
      setIsLoading(true);
      setLoadError(null);
      const res = await fetch(API_BASE);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const apiCustomers = await res.json();
      // 将 API 数据映射到页面格式
      const mapped: Customer[] = apiCustomers.map((c: any) => ({
        id: c.id,
        name: c.name,
        company: c.company,
        industry: c.industry,
        country: c.country,
        email: c.email,
        phone: c.phone,
        tier: c.tier || "Standard",
        totalOrders: c.totalOrders || 0,
        totalAmount: c.totalAmount || 0,
        status: c.status === "inactive" ? "inactive" : "active",
        lifecycleStage: c.lifecycleStage || "customer",
        createdAt: c.createdAt || "",
        lastContact: c.lastContact || undefined,
        tags: c.tags || [],
        score: c.score,
        source: c.source,
        notes: c.notes,
      }));
      setCustomers(mapped);
    } catch (err: any) {
      console.error("加载客户数据失败:", err);
      setLoadError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  // ========== 批量导入数据 ==========
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("import") !== "true") return;

    const importData = localStorage.getItem("batchImportCustomers");
    if (!importData) return;

    let cancelled = false;

    async function doImport() {
      setIsImporting(true);
      setImportError("");

      try {
        const batchCustomers = JSON.parse(importData!);

        const results: Customer[] = [];
        for (let i = 0; i < batchCustomers.length; i++) {
          const biz = batchCustomers[i];
          try {
            const res = await fetch(API_BASE, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                name: biz.name,
                company: biz.name,
                industry: biz.type || "",
                country: "中国",
                email: biz.phone || "",
                phone: biz.phone || "",
                status: "active",
                tags: ["批量导入", biz.type].filter(Boolean),
                notes: `地址：${biz.address || ""} | 评分：${biz.rating || "-"}⭐ | 规模：${biz.employees || "-"}`,
              }),
            });
            if (res.ok) {
              const saved = await res.json();
              results.push({
                ...saved,
                lifecycleStage: "lead" as const,
                score: Math.round((biz.rating || 3) * 20),
                source: "批量搜索",
              });
            }
          } catch (e) {
            console.warn(`导入第 ${i + 1} 条失败`, e);
          }
        }

        if (cancelled) return;

        if (results.length > 0) {
          setCustomers((prev) => [...results, ...prev]);
          setImportCount(results.length);
        }

        if (results.length < batchCustomers.length) {
          setImportError(`成功导入 ${results.length} 条，${batchCustomers.length - results.length} 条导入失败`);
        }

        localStorage.removeItem("batchImportCustomers");
        window.history.replaceState({}, "", "/trade/customers");
        setTimeout(() => {
          setImportCount(0);
          setImportError("");
        }, 5000);
      } catch (e) {
        if (!cancelled) {
          setImportError(e instanceof Error ? e.message : "导入失败");
        }
      } finally {
        if (!cancelled) setIsImporting(false);
      }
    }

    doImport();

    return () => {
      cancelled = true;
    };
  }, [fetchCustomers]);

  // ========== 统计数据 ==========
  const stats = useMemo(() => {
    const leads = customers.filter((c) => c.lifecycleStage === "lead");
    const prospects = customers.filter((c) => c.lifecycleStage === "prospect");
    const activeCustomers = customers.filter(
      (c) => c.lifecycleStage === "customer" && c.status === "active"
    );
    const churned = customers.filter(
      (c) => c.lifecycleStage === "churned" || c.status === "inactive"
    );
    const totalRevenue = customers
      .filter((c) => c.totalAmount)
      .reduce((sum, c) => sum + (c.totalAmount || 0), 0);

    return {
      leads: leads.length,
      prospects: prospects.length,
      activeCustomers: activeCustomers.length,
      churned: churned.length,
      totalRevenue,
      avgScore:
        leads.length > 0
          ? (leads.reduce((sum, c) => sum + (c.score || 0), 0) / leads.length).toFixed(1)
          : "0",
    };
  }, [customers]);

  // ========== 筛选 ==========
  const filteredCustomers = useMemo(() => {
    return customers.filter((c) => {
      const matchesSearch =
        c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.company.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.email.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesTab =
        activeTab === "all" ||
        (activeTab === "lead" && c.lifecycleStage === "lead") ||
        (activeTab === "prospect" && c.lifecycleStage === "prospect") ||
        (activeTab === "customer" && c.lifecycleStage === "customer") ||
        (activeTab === "churned" &&
          (c.lifecycleStage === "churned" || c.status === "inactive"));
      return matchesSearch && matchesTab;
    });
  }, [customers, searchTerm, activeTab]);

  // ========== 对话框 ==========
  const openNewDialog = () => {
    setEditingCustomer(null);
    setFormData({
      name: "",
      company: "",
      industry: "",
      country: "",
      email: "",
      phone: "",
      source: "",
      notes: "",
      tags: [],
      lifecycleStage: "lead",
      status: "active",
      score: 5,
    });
    setIsDialogOpen(true);
  };

  const openEditDialog = (customer: Customer) => {
    setEditingCustomer(customer);
    setFormData({ ...customer });
    setIsDialogOpen(true);
  };

  // ========== 保存（调用 API） ==========
  const handleSave = async () => {
    if (!formData.name) {
      alert("请填写客户姓名");
      return;
    }
    setIsSaving(true);
    try {
      if (editingCustomer) {
        // 更新 → PUT
        const payload = {
          name: formData.name,
          company: formData.company || "",
          industry: formData.industry || "",
          country: formData.country || "",
          email: formData.email || "",
          phone: formData.phone || "",
          tier: formData.tier || "Standard",
          status: formData.status || "active",
          totalOrders: formData.totalOrders || 0,
          totalAmount: formData.totalAmount || 0,
          lastContact: formData.lastContact || null,
          tags: formData.tags || [],
        };
        const res = await fetch(`${API_BASE}?id=${editingCustomer.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error("更新失败");
      } else {
        // 新增 → POST
        const payload = {
          name: formData.name,
          company: formData.company || "",
          industry: formData.industry || "",
          country: formData.country || "",
          email: formData.email || "",
          phone: formData.phone || "",
          tier: formData.tier || "Standard",
          status: "active",
          totalOrders: 0,
          totalAmount: 0,
          lastContact: new Date().toISOString().split("T")[0],
          tags: formData.tags || [],
        };
        const res = await fetch(API_BASE, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error("新增失败");
      }
      // 重新加载数据
      await fetchCustomers();
      setIsDialogOpen(false);
    } catch (err: any) {
      alert(`操作失败: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  // ========== 转化线索为客户（调用 API） ==========
  const convertToCustomer = async (customer: Customer) => {
    setIsConverting(customer.id);
    try {
      await fetch(`${API_BASE}?id=${customer.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: customer.name,
          company: customer.company,
          industry: customer.industry,
          country: customer.country,
          email: customer.email,
          phone: customer.phone,
          tier: "Standard",
          totalOrders: 0,
          totalAmount: 0,
          status: "active",
          tags: customer.tags,
        }),
      });
      await fetchCustomers();
    } catch (err: any) {
      console.error("转化失败:", err);
      // 本地也更新
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === customer.id
            ? {
                ...c,
                lifecycleStage: "customer" as const,
                tier: "Standard" as const,
                totalOrders: 0,
                totalAmount: 0,
                score: undefined,
                source: undefined,
              }
            : c
        )
      );
    } finally {
      setIsConverting(null);
    }
  };

  // ========== 标记为流失 ==========
  const markAsChurned = async (customer: Customer) => {
    try {
      await fetch(`${API_BASE}?id=${customer.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: customer.name,
          company: customer.company,
          industry: customer.industry,
          country: customer.country,
          email: customer.email,
          phone: customer.phone,
          tier: customer.tier,
          totalOrders: customer.totalOrders || 0,
          totalAmount: customer.totalAmount || 0,
          status: "inactive",
          tags: customer.tags,
        }),
      });
      await fetchCustomers();
    } catch (err: any) {
      console.error("标记流失失败:", err);
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === customer.id
            ? { ...c, status: "inactive" as const, lifecycleStage: "churned" as const }
            : c
        )
      );
    }
  };

  // ========== 删除 ==========
  const handleDelete = async (id: string) => {
    if (!confirm("确定要删除这个客户吗？")) return;
    try {
      const res = await fetch(`${API_BASE}?id=${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("删除失败");
      await fetchCustomers();
    } catch (err: any) {
      alert(`删除失败: ${err.message}`);
    }
  };

  // ========== 徽章渲染 ==========
  const getLifecycleBadge = (stage: Customer["lifecycleStage"]) => {
    switch (stage) {
      case "lead":
        return <Badge variant="outline" className="border-blue-500 text-blue-600">线索</Badge>;
      case "prospect":
        return <Badge variant="outline" className="border-yellow-500 text-yellow-600">意向</Badge>;
      case "customer":
        return <Badge variant="outline" className="border-green-500 text-green-600">客户</Badge>;
      case "churned":
        return <Badge variant="outline" className="border-gray-500 text-gray-600">流失</Badge>;
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 8) return "text-green-600";
    if (score >= 6) return "text-yellow-600";
    return "text-red-600";
  };

  const getTierBadge = (tier?: Customer["tier"]) => {
    if (!tier) return null;
    switch (tier) {
      case "VIP":
        return <Badge className="bg-gradient-to-r from-yellow-400 to-orange-500">VIP</Badge>;
      case "Premium":
        return <Badge className="bg-gradient-to-r from-blue-400 to-purple-500">Premium</Badge>;
      case "Standard":
        return <Badge variant="secondary">Standard</Badge>;
    }
  };

  // ========== 加载中 / 错误状态 ==========
  if (isLoading && customers.length === 0) {
    return (
      <MainLayout>
        <div className="p-6 flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <Loader2 className="h-8 w-8 animate-spin mx-auto mb-3 text-primary" />
            <p className="text-muted-foreground">正在加载客户数据...</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  if (loadError && customers.length === 0) {
    return (
      <MainLayout>
        <div className="p-6 flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <p className="text-red-600 mb-3">加载失败: {loadError}</p>
            <Button onClick={fetchCustomers} variant="outline">重试</Button>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="p-6 space-y-6">
        {/* 批量导入成功提示 */}
        {importCount > 0 && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex items-center gap-3">
            <CheckCircle className="h-5 w-5 text-green-600 flex-shrink-0" />
            <div>
              <p className="text-green-800 font-medium">批量导入成功！</p>
              <p className="text-green-600 text-sm">已从客户搜索导入 {importCount} 家客户到线索阶段</p>
            </div>
          </div>
        )}

        {/* 页面标题 */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Users className="h-7 w-7" />
              客户看板
            </h1>
            <p className="text-muted-foreground mt-1">
              统一管理从线索到成交的完整客户生命周期
            </p>
          </div>
          <div className="flex gap-2">
            {isLoading && <Loader2 className="h-4 w-4 animate-spin self-center mr-2" />}
            <Button onClick={openNewDialog} className="gap-2">
              <Plus className="h-4 w-4" />
              新增客户
            </Button>
          </div>
        </div>

        {/* 统计卡片 */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">线索</p>
                  <p className="text-2xl font-bold">{stats.leads}</p>
                </div>
                <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
                  <Sparkles className="h-5 w-5 text-blue-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">意向客户</p>
                  <p className="text-2xl font-bold">{stats.prospects}</p>
                </div>
                <div className="h-10 w-10 rounded-full bg-yellow-100 flex items-center justify-center">
                  <Target className="h-5 w-5 text-yellow-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">成交客户</p>
                  <p className="text-2xl font-bold">{stats.activeCustomers}</p>
                </div>
                <div className="h-10 w-10 rounded-full bg-green-100 flex items-center justify-center">
                  <UserCheck className="h-5 w-5 text-green-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">流失客户</p>
                  <p className="text-2xl font-bold">{stats.churned}</p>
                </div>
                <div className="h-10 w-10 rounded-full bg-gray-100 flex items-center justify-center">
                  <UserX className="h-5 w-5 text-gray-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">总营收</p>
                  <p className="text-2xl font-bold">¥{(stats.totalRevenue / 10000).toFixed(0)}万</p>
                </div>
                <div className="h-10 w-10 rounded-full bg-purple-100 flex items-center justify-center">
                  <DollarSign className="h-5 w-5 text-purple-600" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 标签页和搜索 */}
        <div className="flex flex-col md:flex-row gap-4 justify-between">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full md:w-auto">
            <TabsList>
              <TabsTrigger value="all">全部 ({customers.length})</TabsTrigger>
              <TabsTrigger value="lead">线索 ({stats.leads})</TabsTrigger>
              <TabsTrigger value="prospect">意向 ({stats.prospects})</TabsTrigger>
              <TabsTrigger value="customer">客户 ({stats.activeCustomers})</TabsTrigger>
              <TabsTrigger value="churned">流失 ({stats.churned})</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push("/trade/due-diligence")}
              className="gap-2"
            >
              <Search className="h-4 w-4" />
              从客户搜索导入
            </Button>
            <div className="relative w-full md:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="搜索客户名称、公司..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
        </div>

        {/* 客户列表 */}
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>客户信息</TableHead>
                  <TableHead>联系方式</TableHead>
                  <TableHead>生命周期</TableHead>
                  <TableHead>评分/等级</TableHead>
                  <TableHead>标签</TableHead>
                  <TableHead>最近联系</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredCustomers.map((customer) => (
                  <TableRow key={customer.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-gradient-to-br from-primary/20 to-primary/40 flex items-center justify-center">
                          <span className="text-sm font-medium">
                            {customer.name.charAt(0)}
                          </span>
                        </div>
                        <div>
                          <p className="font-medium">{customer.name}</p>
                          <div className="flex items-center gap-1 text-sm text-muted-foreground">
                            <Building2 className="h-3 w-3" />
                            <span>{customer.company}</span>
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1 text-sm">
                        <div className="flex items-center gap-1">
                          <Mail className="h-3 w-3 text-muted-foreground" />
                          <span>{customer.email}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <Phone className="h-3 w-3 text-muted-foreground" />
                          <span>{customer.phone}</span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {getLifecycleBadge(customer.lifecycleStage)}
                      {customer.source && (
                        <p className="text-xs text-muted-foreground mt-1">来源: {customer.source}</p>
                      )}
                    </TableCell>
                    <TableCell>
                      {customer.score !== undefined ? (
                        <div className="flex items-center gap-1">
                          <Star className={cn("h-4 w-4", getScoreColor(customer.score))} />
                          <span className={cn("font-medium", getScoreColor(customer.score))}>
                            {customer.score.toFixed(1)}
                          </span>
                        </div>
                      ) : customer.tier ? (
                        <div className="space-y-1">
                          {getTierBadge(customer.tier)}
                          {customer.totalAmount !== undefined && (
                            <p className="text-xs text-muted-foreground">
                              ¥{(customer.totalAmount / 10000).toFixed(0)}万
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {customer.tags.slice(0, 2).map((tag, i) => (
                          <Badge key={i} variant="secondary" className="text-xs">
                            {tag}
                          </Badge>
                        ))}
                        {customer.tags.length > 2 && (
                          <Badge variant="secondary" className="text-xs">
                            +{customer.tags.length - 2}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1 text-sm text-muted-foreground">
                        <Calendar className="h-3 w-3" />
                        <span>{customer.lastContact || customer.createdAt}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => openEditDialog(customer)}>
                            <Edit className="h-4 w-4 mr-2" />
                            编辑
                          </DropdownMenuItem>
                          {customer.lifecycleStage === "lead" && (
                            <DropdownMenuItem
                              onClick={() => convertToCustomer(customer)}
                              disabled={isConverting === customer.id}
                            >
                              {isConverting === customer.id ? (
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                              ) : (
                                <ArrowRight className="h-4 w-4 mr-2" />
                              )}
                              转为客户
                            </DropdownMenuItem>
                          )}
                          {(customer.lifecycleStage === "customer" ||
                            customer.lifecycleStage === "prospect") && (
                            <DropdownMenuItem onClick={() => markAsChurned(customer)}>
                              <UserX className="h-4 w-4 mr-2" />
                              标记流失
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            onClick={() => handleDelete(customer.id)}
                            className="text-destructive"
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            删除
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
                {filteredCustomers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8">
                      <div className="text-muted-foreground">
                        <Users className="h-12 w-12 mx-auto mb-2 opacity-50" />
                        <p>暂无客户数据</p>
                        <Button variant="link" onClick={openNewDialog} className="mt-2">
                          添加第一个客户
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* 新增/编辑对话框 */}
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>{editingCustomer ? "编辑客户" : "新增客户"}</DialogTitle>
              <DialogDescription>
                {editingCustomer ? "修改客户信息" : "添加新的线索或客户"}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name">姓名 *</Label>
                  <Input
                    id="name"
                    value={formData.name || ""}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="联系人姓名"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="company">公司</Label>
                  <Input
                    id="company"
                    value={formData.company || ""}
                    onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                    placeholder="公司名称"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="industry">行业</Label>
                  <Input
                    id="industry"
                    value={formData.industry || ""}
                    onChange={(e) => setFormData({ ...formData, industry: e.target.value })}
                    placeholder="所属行业"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="country">国家/地区</Label>
                  <Select
                    value={formData.country || ""}
                    onValueChange={(v) => setFormData({ ...formData, country: v })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="选择国家/地区" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="中国">中国</SelectItem>
                      <SelectItem value="美国">美国</SelectItem>
                      <SelectItem value="日本">日本</SelectItem>
                      <SelectItem value="德国">德国</SelectItem>
                      <SelectItem value="英国">英国</SelectItem>
                      <SelectItem value="法国">法国</SelectItem>
                      <SelectItem value="韩国">韩国</SelectItem>
                      <SelectItem value="澳大利亚">澳大利亚</SelectItem>
                      <SelectItem value="加拿大">加拿大</SelectItem>
                      <SelectItem value="其他">其他</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="email">邮箱</Label>
                  <Input
                    id="email"
                    type="email"
                    value={formData.email || ""}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="email@example.com"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">电话</Label>
                  <Input
                    id="phone"
                    value={formData.phone || ""}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="+86 xxx xxxx xxxx"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="stage">生命周期阶段</Label>
                  <Select
                    value={formData.lifecycleStage}
                    onValueChange={(v) =>
                      setFormData({ ...formData, lifecycleStage: v as Customer["lifecycleStage"] })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="选择阶段" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="lead">线索</SelectItem>
                      <SelectItem value="prospect">意向客户</SelectItem>
                      <SelectItem value="customer">成交客户</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {formData.lifecycleStage === "lead" && (
                  <div className="space-y-2">
                    <Label htmlFor="source">来源</Label>
                    <Select
                      value={formData.source}
                      onValueChange={(v) => setFormData({ ...formData, source: v })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="选择来源" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="网站">网站</SelectItem>
                        <SelectItem value="展会">展会</SelectItem>
                        <SelectItem value="推荐">推荐</SelectItem>
                        <SelectItem value="B2B平台">B2B平台</SelectItem>
                        <SelectItem value="电话拓展">电话拓展</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {formData.lifecycleStage === "customer" && (
                  <div className="space-y-2">
                    <Label htmlFor="tier">客户等级</Label>
                    <Select
                      value={formData.tier}
                      onValueChange={(v) => setFormData({ ...formData, tier: v as Customer["tier"] })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="选择等级" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="VIP">VIP</SelectItem>
                        <SelectItem value="Premium">Premium</SelectItem>
                        <SelectItem value="Standard">Standard</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="notes">备注</Label>
                <Textarea
                  id="notes"
                  value={formData.notes || ""}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="客户备注信息..."
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                取消
              </Button>
              <Button onClick={handleSave} disabled={isSaving}>
                {isSaving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {editingCustomer ? "保存修改" : "添加客户"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
