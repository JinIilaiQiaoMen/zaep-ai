"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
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
  Package,
  AlertTriangle,
  CheckCircle,
  Plus,
  QrCode,
  MoreHorizontal,
  Edit,
  Trash2,
  RefreshCw,
  Search,
  Loader2,
  MapPin,
  DollarSign,
  Calendar,
  User,
  ScanLine,
  Check,
  X,
} from "lucide-react";
import { useState, useCallback, useEffect } from "react";
import { cn } from "@/lib/utils";

// 类型定义
interface Asset {
  id: string;
  assetNo: string;
  name: string;
  category: string;
  brand?: string;
  model?: string;
  serialNo?: string;
  purchaseDate?: string;
  purchasePrice?: string;
  currentValue?: string;
  status: string;
  location?: string;
  assignedToId?: string;
  assignedAt?: string;
  warrantyExpiry?: string;
  notes?: string;
  image?: string;
  metadata?: Record<string, unknown>;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
}

interface Stats {
  total: number;
  available: number;
  inUse: number;
  maintenance: number;
}

// 状态配置
const statusConfig: Record<string, { label: string; color: string; bgColor: string }> = {
  available: { label: "可用", color: "text-green-600", bgColor: "bg-green-100" },
  in_use: { label: "使用中", color: "text-blue-600", bgColor: "bg-blue-100" },
  maintenance: { label: "维修中", color: "text-amber-600", bgColor: "bg-amber-100" },
  disposed: { label: "已处置", color: "text-gray-600", bgColor: "bg-gray-100" },
};

// 类别配置
const categoryOptions = [
  { value: "electronics", label: "电子设备" },
  { value: "furniture", label: "办公家具" },
  { value: "vehicle", label: "交通工具" },
  { value: "equipment", label: "机械设备" },
  { value: "other", label: "其他" },
];

export default function AssetsPage() {
  // 数据状态
  const [assets, setAssets] = useState<Asset[]>([]);
  const [stats, setStats] = useState<Stats>({
    total: 0,
    available: 0,
    inUse: 0,
    maintenance: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 对话框状态
  const [isAssetDialogOpen, setIsAssetDialogOpen] = useState(false);
  const [isScanDialogOpen, setIsScanDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isScanning, setIsScanning] = useState(false);

  // 编辑状态
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [scannedAsset, setScannedAsset] = useState<Asset | null>(null);

  // 搜索和筛选
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  // 表单数据
  const [assetForm, setAssetForm] = useState({
    assetNo: "",
    name: "",
    category: "electronics",
    brand: "",
    model: "",
    serialNo: "",
    purchaseDate: "",
    purchasePrice: "",
    currentValue: "",
    status: "available",
    location: "",
    warrantyExpiry: "",
    notes: "",
  });

  // 扫码输入
  const [scanInput, setScanInput] = useState("");

  // 加载数据
  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/enterprise/assets");
      const data = await response.json();

      if (data.success) {
        setAssets(data.assets || []);
        setStats(data.stats || {
          total: 0,
          available: 0,
          inUse: 0,
          maintenance: 0,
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

  // 筛选资产
  const filteredAssets = assets.filter((asset) => {
    const matchesSearch =
      asset.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      asset.assetNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (asset.brand?.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (asset.model?.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesStatus = filterStatus === "all" || asset.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  // 保存资产
  const handleSaveAsset = useCallback(async () => {
    if (!assetForm.name.trim()) {
      toast.error("请输入资产名称");
      return;
    }

    setIsSubmitting(true);
    try {
      const url = editingAsset
        ? `/api/enterprise/assets/${editingAsset.id}`
        : "/api/enterprise/assets";
      const method = editingAsset ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(assetForm),
      });

      const data = await response.json();
      if (data.success) {
        toast.success(editingAsset ? "资产信息已更新" : "资产创建成功");
        loadData();
        setIsAssetDialogOpen(false);
        setEditingAsset(null);
        setAssetForm({
          assetNo: "",
          name: "",
          category: "electronics",
          brand: "",
          model: "",
          serialNo: "",
          purchaseDate: "",
          purchasePrice: "",
          currentValue: "",
          status: "available",
          location: "",
          warrantyExpiry: "",
          notes: "",
        });
      } else {
        toast.error(data.error || "操作失败，请稍后重试");
      }
    } catch (err) {
      console.error("Save asset error:", err);
      toast.error("网络错误，请检查连接后重试");
    } finally {
      setIsSubmitting(false);
    }
  }, [assetForm, editingAsset, loadData]);

  // 删除资产
  const handleDeleteAsset = useCallback(async (id: string) => {
    if (!confirm("确定要删除此资产吗？")) {
      return;
    }

    try {
      const response = await fetch(`/api/enterprise/assets/${id}`, {
        method: "DELETE",
      });

      const data = await response.json();
      if (data.success) {
        toast.success("资产已删除");
        loadData();
      } else {
        toast.error(data.error || "删除失败，请稍后重试");
      }
    } catch (err) {
      console.error("Delete asset error:", err);
      toast.error("网络错误，请检查连接后重试");
    }
  }, [loadData]);

  // 扫码盘点
  const handleScanAsset = useCallback(async () => {
    if (!scanInput.trim()) {
      toast.error("请输入或扫描资产编号");
      return;
    }

    setIsScanning(true);
    try {
      const response = await fetch("/api/enterprise/assets/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetNo: scanInput.trim() }),
      });

      const data = await response.json();
      if (data.success) {
        setScannedAsset(data.asset);
        toast.success("盘点成功");
        loadData();
      } else {
        toast.error(data.error || "未找到该资产");
      }
    } catch (err) {
      console.error("Scan asset error:", err);
      toast.error("网络错误，请检查连接后重试");
    } finally {
      setIsScanning(false);
    }
  }, [scanInput, loadData]);

  // 打开编辑资产对话框
  const openEditAsset = useCallback((asset: Asset) => {
    setEditingAsset(asset);
    setAssetForm({
      assetNo: asset.assetNo,
      name: asset.name,
      category: asset.category,
      brand: asset.brand || "",
      model: asset.model || "",
      serialNo: asset.serialNo || "",
      purchaseDate: asset.purchaseDate || "",
      purchasePrice: asset.purchasePrice || "",
      currentValue: asset.currentValue || "",
      status: asset.status,
      location: asset.location || "",
      warrantyExpiry: asset.warrantyExpiry || "",
      notes: asset.notes || "",
    });
    setIsAssetDialogOpen(true);
  }, []);

  // 打开新增资产对话框
  const openNewAsset = useCallback(() => {
    setEditingAsset(null);
    setAssetForm({
      assetNo: "",
      name: "",
      category: "electronics",
      brand: "",
      model: "",
      serialNo: "",
      purchaseDate: "",
      purchasePrice: "",
      currentValue: "",
      status: "available",
      location: "",
      warrantyExpiry: "",
      notes: "",
    });
    setIsAssetDialogOpen(true);
  }, []);

  // 打开扫码盘点对话框
  const openScanDialog = useCallback(() => {
    setScanInput("");
    setScannedAsset(null);
    setIsScanDialogOpen(true);
  }, []);

  // 计算资产总值
  const totalValue = assets.reduce((sum, asset) => {
    const value = parseFloat(asset.currentValue || asset.purchasePrice || "0");
    return sum + (isNaN(value) ? 0 : value);
  }, 0);

  if (isLoading) {
    return (
      <MainLayout title="资产管理">
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </MainLayout>
    );
  }

  if (error) {
    return (
      <MainLayout title="资产管理">
        <div className="flex flex-col items-center justify-center h-64 gap-4">
          <AlertTriangle className="h-12 w-12 text-amber-500" />
          <p className="text-muted-foreground">{error}</p>
          <Button onClick={loadData} variant="outline" className="gap-2">
            <RefreshCw className="h-4 w-4" />
            重新加载
          </Button>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout title="资产管理">
      <div className="space-y-6">
        {/* 统计卡片 */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats.total}</p>
                  <p className="text-sm text-muted-foreground">资产总数</p>
                </div>
                <Package className="h-8 w-8 text-muted-foreground" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats.available}</p>
                  <p className="text-sm text-muted-foreground">可用资产</p>
                </div>
                <CheckCircle className="h-8 w-8 text-green-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{stats.inUse}</p>
                  <p className="text-sm text-muted-foreground">使用中</p>
                </div>
                <User className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">¥{(totalValue / 10000).toFixed(1)}万</p>
                  <p className="text-sm text-muted-foreground">资产总值</p>
                </div>
                <DollarSign className="h-8 w-8 text-amber-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 资产列表 */}
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <CardTitle>资产清单</CardTitle>
                <div className="flex gap-2">
                  <Button variant="outline" className="gap-2" onClick={openScanDialog}>
                    <QrCode className="h-4 w-4" />
                    扫码盘点
                  </Button>
                  <Button className="gap-2" onClick={openNewAsset}>
                    <Plus className="h-4 w-4" />
                    新增资产
                  </Button>
                </div>
              </div>
              <div className="flex gap-4">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="搜索资产名称、编号、品牌、型号..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <Select value={filterStatus} onValueChange={setFilterStatus}>
                  <SelectTrigger className="w-32">
                    <SelectValue placeholder="状态筛选" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">全部状态</SelectItem>
                    <SelectItem value="available">可用</SelectItem>
                    <SelectItem value="in_use">使用中</SelectItem>
                    <SelectItem value="maintenance">维修中</SelectItem>
                    <SelectItem value="disposed">已处置</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {filteredAssets.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                {assets.length === 0 ? "暂无资产数据，请先添加资产" : "没有匹配的资产"}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredAssets.map((asset) => (
                  <div
                    key={asset.id}
                    className="flex items-center justify-between p-4 rounded-lg border hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center">
                        <Package className="h-6 w-6 text-muted-foreground" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-medium">{asset.name}</h3>
                          <Badge variant="outline" className="text-xs">
                            {asset.assetNo}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-4 mt-1 text-sm text-muted-foreground">
                          {asset.brand && <span>{asset.brand}</span>}
                          {asset.model && <span>{asset.model}</span>}
                          {asset.location && (
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {asset.location}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="font-medium">
                          {asset.currentValue || asset.purchasePrice
                            ? `¥${parseFloat(asset.currentValue || asset.purchasePrice || "0").toLocaleString()}`
                            : "-"}
                        </p>
                        <Badge
                          variant="outline"
                          className={cn(
                            statusConfig[asset.status]?.color,
                            statusConfig[asset.status]?.bgColor
                          )}
                        >
                          {statusConfig[asset.status]?.label || asset.status}
                        </Badge>
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => openEditAsset(asset)}>
                            <Edit className="h-4 w-4 mr-2" />
                            编辑
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => handleDeleteAsset(asset.id)}
                            className="text-red-600"
                          >
                            <Trash2 className="h-4 w-4 mr-2" />
                            删除
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 新增/编辑资产对话框 */}
        <Dialog open={isAssetDialogOpen} onOpenChange={setIsAssetDialogOpen}>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{editingAsset ? "编辑资产" : "新增资产"}</DialogTitle>
              <DialogDescription>
                {editingAsset ? "修改资产信息" : "添加新资产"}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-6 pt-4">
              {/* 基本信息 */}
              <div>
                <h4 className="font-medium mb-3 flex items-center gap-2">
                  <Package className="h-4 w-4" />
                  基本信息
                </h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="assetNo">资产编号</Label>
                    <Input
                      id="assetNo"
                      value={assetForm.assetNo}
                      onChange={(e) => setAssetForm({ ...assetForm, assetNo: e.target.value })}
                      placeholder="留空自动生成"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="name">资产名称 *</Label>
                    <Input
                      id="name"
                      value={assetForm.name}
                      onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })}
                      placeholder="请输入资产名称"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="category">资产类别</Label>
                    <Select
                      value={assetForm.category}
                      onValueChange={(v) => setAssetForm({ ...assetForm, category: v })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="选择类别" />
                      </SelectTrigger>
                      <SelectContent>
                        {categoryOptions.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="status">状态</Label>
                    <Select
                      value={assetForm.status}
                      onValueChange={(v) => setAssetForm({ ...assetForm, status: v })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="选择状态" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="available">可用</SelectItem>
                        <SelectItem value="in_use">使用中</SelectItem>
                        <SelectItem value="maintenance">维修中</SelectItem>
                        <SelectItem value="disposed">已处置</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="brand">品牌</Label>
                    <Input
                      id="brand"
                      value={assetForm.brand}
                      onChange={(e) => setAssetForm({ ...assetForm, brand: e.target.value })}
                      placeholder="请输入品牌"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="model">型号</Label>
                    <Input
                      id="model"
                      value={assetForm.model}
                      onChange={(e) => setAssetForm({ ...assetForm, model: e.target.value })}
                      placeholder="请输入型号"
                    />
                  </div>
                  <div className="space-y-2 col-span-2">
                    <Label htmlFor="serialNo">序列号</Label>
                    <Input
                      id="serialNo"
                      value={assetForm.serialNo}
                      onChange={(e) => setAssetForm({ ...assetForm, serialNo: e.target.value })}
                      placeholder="请输入序列号"
                    />
                  </div>
                </div>
              </div>

              {/* 位置和价值 */}
              <div>
                <h4 className="font-medium mb-3 flex items-center gap-2">
                  <DollarSign className="h-4 w-4" />
                  位置和价值
                </h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2 col-span-2">
                    <Label htmlFor="location">存放位置</Label>
                    <Input
                      id="location"
                      value={assetForm.location}
                      onChange={(e) => setAssetForm({ ...assetForm, location: e.target.value })}
                      placeholder="请输入存放位置"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="purchaseDate">购买日期</Label>
                    <Input
                      id="purchaseDate"
                      type="date"
                      value={assetForm.purchaseDate}
                      onChange={(e) => setAssetForm({ ...assetForm, purchaseDate: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="warrantyExpiry">保修到期</Label>
                    <Input
                      id="warrantyExpiry"
                      type="date"
                      value={assetForm.warrantyExpiry}
                      onChange={(e) => setAssetForm({ ...assetForm, warrantyExpiry: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="purchasePrice">购买价格</Label>
                    <Input
                      id="purchasePrice"
                      type="number"
                      value={assetForm.purchasePrice}
                      onChange={(e) => setAssetForm({ ...assetForm, purchasePrice: e.target.value })}
                      placeholder="0.00"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="currentValue">当前价值</Label>
                    <Input
                      id="currentValue"
                      type="number"
                      value={assetForm.currentValue}
                      onChange={(e) => setAssetForm({ ...assetForm, currentValue: e.target.value })}
                      placeholder="0.00"
                    />
                  </div>
                </div>
              </div>

              {/* 备注 */}
              <div className="space-y-2">
                <Label htmlFor="notes">备注</Label>
                <Textarea
                  id="notes"
                  value={assetForm.notes}
                  onChange={(e) => setAssetForm({ ...assetForm, notes: e.target.value })}
                  placeholder="请输入备注信息"
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter className="mt-4">
              <Button variant="outline" onClick={() => setIsAssetDialogOpen(false)}>
                取消
              </Button>
              <Button onClick={handleSaveAsset} disabled={isSubmitting}>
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

        {/* 扫码盘点对话框 */}
        <Dialog open={isScanDialogOpen} onOpenChange={setIsScanDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <QrCode className="h-5 w-5" />
                扫码盘点
              </DialogTitle>
              <DialogDescription>
                输入或扫描资产编号进行盘点
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <ScanLine className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="输入资产编号..."
                    value={scanInput}
                    onChange={(e) => setScanInput(e.target.value)}
                    className="pl-9"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        handleScanAsset();
                      }
                    }}
                  />
                </div>
                <Button onClick={handleScanAsset} disabled={isScanning}>
                  {isScanning ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                </Button>
              </div>

              {/* 扫描结果 */}
              {scannedAsset && (
                <div className="p-4 rounded-lg border bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800">
                  <div className="flex items-center gap-2 mb-2">
                    <Check className="h-5 w-5 text-green-600" />
                    <span className="font-medium text-green-700 dark:text-green-400">盘点成功</span>
                  </div>
                  <div className="space-y-1 text-sm">
                    <p><span className="text-muted-foreground">资产编号：</span>{scannedAsset.assetNo}</p>
                    <p><span className="text-muted-foreground">资产名称：</span>{scannedAsset.name}</p>
                    <p><span className="text-muted-foreground">当前状态：</span>
                      <Badge variant="outline" className={cn("ml-1", statusConfig[scannedAsset.status]?.color)}>
                        {statusConfig[scannedAsset.status]?.label}
                      </Badge>
                    </p>
                    {scannedAsset.location && (
                      <p><span className="text-muted-foreground">存放位置：</span>{scannedAsset.location}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsScanDialogOpen(false)}>
                关闭
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
