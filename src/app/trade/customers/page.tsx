"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
  Globe,
  Mail,
  Phone,
  Calendar,
  Star,
  TrendingUp,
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
import { useState, useMemo, useEffect } from "react";
import { cn } from "@/lib/utils";

// 统一客户数据类型
interface Customer {
  id: string;
  name: string;
  company: string;
  industry: string;
  country: string;
  email: string;
  phone: string;
  // 线索特有
  score?: number;
  source?: string;
  notes?: string;
  // 客户特有
  tier?: "VIP" | "Premium" | "Standard";
  totalOrders?: number;
  totalAmount?: number;
  // 通用
  status: "active" | "inactive" | "converted" | "lost";
  lifecycleStage: "lead" | "prospect" | "customer" | "churned";
  createdAt: string;
  lastContact?: string;
  tags: string[];
}

// 初始数据
const initialCustomers: Customer[] = [
  // 线索阶段
  {
    id: "1",
    name: "张伟",
    company: "上海科技有限公司",
    industry: "电子科技",
    country: "中国",
    email: "zhangwei@example.com",
    phone: "+86 138 0000 0001",
    score: 9.2,
    source: "展会",
    status: "active",
    lifecycleStage: "lead",
    createdAt: "2024-03-05",
    lastContact: "2024-03-04",
    tags: ["高潜力", "展会线索"],
    notes: "对产品非常感兴趣，计划下周来访"
  },
  {
    id: "2",
    name: "John Smith",
    company: "Tech Solutions Inc.",
    industry: "Software",
    country: "USA",
    email: "john.smith@example.com",
    phone: "+1 555 123 4567",
    score: 8.5,
    source: "网站",
    status: "active",
    lifecycleStage: "prospect",
    createdAt: "2024-03-04",
    lastContact: "2024-03-03",
    tags: ["北美", "网站线索"],
    notes: "已发送产品目录，等待回复"
  },
  {
    id: "3",
    name: "田中太郎",
    company: "東京商事株式会社",
    industry: "贸易",
    country: "日本",
    email: "tanaka@example.jp",
    phone: "+81 3 1234 5678",
    score: 7.8,
    source: "B2B平台",
    status: "active",
    lifecycleStage: "lead",
    createdAt: "2024-03-03",
    lastContact: "2024-03-01",
    tags: ["日本市场"],
    notes: "新线索，待联系"
  },
  // 成交客户
  {
    id: "4",
    name: "李明",
    company: "深圳创新科技",
    industry: "智能制造",
    country: "中国",
    email: "liming@example.com",
    phone: "+86 139 0000 0004",
    tier: "VIP",
    totalOrders: 45,
    totalAmount: 1250000,
    status: "active",
    lifecycleStage: "customer",
    createdAt: "2021-03-01",
    lastContact: "2024-03-01",
    tags: ["长期合作", "大客户"],
    notes: "合作3年，信誉良好"
  },
  {
    id: "5",
    name: "Emma Wilson",
    company: "Global Trade Ltd.",
    industry: "Import/Export",
    country: "UK",
    email: "emma.wilson@example.co.uk",
    phone: "+44 20 7123 4567",
    tier: "Premium",
    totalOrders: 28,
    totalAmount: 680000,
    status: "active",
    lifecycleStage: "customer",
    createdAt: "2023-01-15",
    lastContact: "2024-02-28",
    tags: ["欧洲市场", "分销商"],
    notes: "欧洲主要分销商"
  },
  {
    id: "6",
    name: "王芳",
    company: "北京数据服务",
    industry: "数据服务",
    country: "中国",
    email: "wangfang@example.com",
    phone: "+86 136 0000 0006",
    tier: "Standard",
    totalOrders: 8,
    totalAmount: 180000,
    status: "inactive",
    lifecycleStage: "churned",
    createdAt: "2022-06-01",
    lastContact: "2023-12-01",
    tags: ["流失风险"],
    notes: "6个月无订单，需要激活"
  },
  {
    id: "7",
    name: "Michael Brown",
    company: "Enterprise Solutions",
    industry: "Enterprise",
    country: "USA",
    email: "michael.brown@example.com",
    phone: "+1 555 987 6543",
    score: 6.5,
    source: "推荐",
    status: "active",
    lifecycleStage: "prospect",
    createdAt: "2024-02-28",
    lastContact: "2024-02-27",
    tags: ["推荐", "中型企业"],
    notes: "正在培育中，暂无紧急需求"
  },
  {
    id: "8",
    name: "陈静",
    company: "杭州数字营销",
    industry: "数字营销",
    country: "中国",
    email: "chenjing@example.com",
    phone: "+86 137 0000 0008",
    tier: "Premium",
    totalOrders: 35,
    totalAmount: 890000,
    status: "active",
    lifecycleStage: "customer",
    createdAt: "2022-09-01",
    lastContact: "2024-03-05",
    tags: ["数字营销", "KA客户"],
    notes: "快速增长客户"
  }
];

export default function CustomerPage() {
  const [customers, setCustomers] = useState<Customer[]>(initialCustomers);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState<string>("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [isConverting, setIsConverting] = useState<string | null>(null);
  const [importCount, setImportCount] = useState(0);
  
  // 检查是否有批量导入的数据
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('import') === 'true') {
      const importData = sessionStorage.getItem('batchImportCustomers');
      if (importData) {
        try {
          const batchCustomers = JSON.parse(importData);
          const newCustomers: Customer[] = batchCustomers.map((biz: {
            name: string;
            address: string;
            type: string;
            phone: string;
            rating: number;
            employees: string;
          }, index: number) => ({
            id: `batch-${Date.now()}-${index}`,
            name: biz.name,
            company: biz.name,
            email: biz.phone,
            phone: biz.phone,
            industry: biz.type,
            country: "中国",
            companySize: biz.employees,
            status: "active" as const,
            lifecycleStage: "lead" as const,
            tags: ["批量导入", biz.type],
            notes: `地址：${biz.address} | 评分：${biz.rating}⭐`,
            leadScore: Math.round(biz.rating * 20),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }));
          
          setCustomers(prev => [...newCustomers, ...prev]);
          setImportCount(newCustomers.length);
          
          // 清除 sessionStorage
          sessionStorage.removeItem('batchImportCustomers');
          
          // 清除 URL 参数
          window.history.replaceState({}, '', '/trade/customers');
          
          // 3秒后清除导入提示
          setTimeout(() => setImportCount(0), 5000);
        } catch (e) {
          console.error('导入失败', e);
        }
      }
    }
  }, []);
  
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

  // 统计数据
  const stats = useMemo(() => {
    const leads = customers.filter(c => c.lifecycleStage === "lead");
    const prospects = customers.filter(c => c.lifecycleStage === "prospect");
    const activeCustomers = customers.filter(c => c.lifecycleStage === "customer" && c.status === "active");
    const churned = customers.filter(c => c.lifecycleStage === "churned" || c.status === "inactive");
    const totalRevenue = customers
      .filter(c => c.totalAmount)
      .reduce((sum, c) => sum + (c.totalAmount || 0), 0);
    
    return {
      leads: leads.length,
      prospects: prospects.length,
      activeCustomers: activeCustomers.length,
      churned: churned.length,
      totalRevenue,
      avgScore: leads.length > 0 
        ? (leads.reduce((sum, c) => sum + (c.score || 0), 0) / leads.length).toFixed(1)
        : "0"
    };
  }, [customers]);

  // 筛选客户
  const filteredCustomers = useMemo(() => {
    return customers.filter(c => {
      // 搜索过滤
      const matchesSearch = 
        c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.company.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.email.toLowerCase().includes(searchTerm.toLowerCase());
      
      // 生命周期阶段过滤
      const matchesTab = 
        activeTab === "all" ||
        (activeTab === "lead" && c.lifecycleStage === "lead") ||
        (activeTab === "prospect" && c.lifecycleStage === "prospect") ||
        (activeTab === "customer" && c.lifecycleStage === "customer") ||
        (activeTab === "churned" && (c.lifecycleStage === "churned" || c.status === "inactive"));
      
      return matchesSearch && matchesTab;
    });
  }, [customers, searchTerm, activeTab]);

  // 打开新增对话框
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

  // 打开编辑对话框
  const openEditDialog = (customer: Customer) => {
    setEditingCustomer(customer);
    setFormData({ ...customer });
    setIsDialogOpen(true);
  };

  // 保存客户
  const handleSave = () => {
    if (editingCustomer) {
      // 更新
      setCustomers(prev => prev.map(c => 
        c.id === editingCustomer.id ? { ...c, ...formData } as Customer : c
      ));
    } else {
      // 新增
      const newCustomer: Customer = {
        id: Date.now().toString(),
        createdAt: new Date().toISOString().split("T")[0],
        status: "active",
        tags: [],
        ...formData,
      } as Customer;
      setCustomers(prev => [...prev, newCustomer]);
    }
    setIsDialogOpen(false);
  };

  // 转化线索为客户
  const convertToCustomer = (customer: Customer) => {
    setIsConverting(customer.id);
    setTimeout(() => {
      setCustomers(prev => prev.map(c => 
        c.id === customer.id 
          ? { 
              ...c, 
              lifecycleStage: "customer",
              tier: "Standard",
              totalOrders: 0,
              totalAmount: 0,
              score: undefined,
              source: undefined,
            } as Customer
          : c
      ));
      setIsConverting(null);
    }, 500);
  };

  // 标记为流失
  const markAsChurned = (customer: Customer) => {
    setCustomers(prev => prev.map(c => 
      c.id === customer.id 
        ? { ...c, status: "inactive", lifecycleStage: "churned" } as Customer
        : c
    ));
  };

  // 删除
  const handleDelete = (id: string) => {
    setCustomers(prev => prev.filter(c => c.id !== id));
  };

  // 获取状态徽章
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

  // 获取评分颜色
  const getScoreColor = (score: number) => {
    if (score >= 8) return "text-green-600";
    if (score >= 6) return "text-yellow-600";
    return "text-red-600";
  };

  // 获取等级颜色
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
          <Button onClick={openNewDialog} className="gap-2">
            <Plus className="h-4 w-4" />
            新增客户
          </Button>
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
              onClick={() => window.location.href = "/trade/due-diligence"}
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
                        <p className="text-xs text-muted-foreground mt-1">
                          来源: {customer.source}
                        </p>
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
                          
                          {(customer.lifecycleStage === "customer" || customer.lifecycleStage === "prospect") && (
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
                        <Button 
                          variant="link" 
                          onClick={openNewDialog}
                          className="mt-2"
                        >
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
              <DialogTitle>
                {editingCustomer ? "编辑客户" : "新增客户"}
              </DialogTitle>
              <DialogDescription>
                {editingCustomer 
                  ? "修改客户信息" 
                  : "添加新的线索或客户"}
              </DialogDescription>
            </DialogHeader>
            
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name">姓名</Label>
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
                  <Input
                    id="country"
                    value={formData.country || ""}
                    onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                    placeholder="国家或地区"
                  />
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
                    onValueChange={(v) => setFormData({ ...formData, lifecycleStage: v as Customer["lifecycleStage"] })}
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
              <Button onClick={handleSave}>
                {editingCustomer ? "保存修改" : "添加客户"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
