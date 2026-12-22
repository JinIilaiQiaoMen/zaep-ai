"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "@/components/Toast";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Truck,
  TrendingUp,
  Package,
  AlertTriangle,
  Sparkles,
  RefreshCw,
  Loader2,
  CheckCircle,
  XCircle,
  Clock,
  ShoppingCart,
  BarChart3,
  Zap,
  Link2,
  Globe,
  FileText,
} from "lucide-react";
import { useState, useCallback, useEffect } from "react";
import { cn } from "@/lib/utils";

interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  stock: number;
  minStock: number;
  maxStock: number;
  salesVelocity: number;
  daysOfStock: number;
  status: string;
  predictedSales: number;
  confidence: number;
  price: number;
  cost: number;
  totalSold: number;
  monthlySold: number;
  supplierNames: string[];
}

interface Alert {
  id: string;
  type: string;
  productName: string;
  message: string;
  currentStock?: number;
  recommendedOrder?: number;
  excessStock?: number;
  urgency: string;
  createdAt: string;
  orderCount?: number;
}

interface HotProduct {
  id: string;
  name: string;
  currentSales: number;
  predictedSales: number;
  growthRate: number;
  potential: string;
  reasons: string[];
  category: string;
  region: string;
}

interface Supplier {
  id: string;
  name: string;
  category: string;
  products: string[];
  rating: number;
  leadTime: number;
  onTimeRate: number;
  qualityRate: number;
  status: string;
  country: string;
  orderCount: number;
  totalSupply: number;
}

interface PurchaseRecommendation {
  id: string;
  productName: string;
  currentStock: number;
  recommendedOrder: number;
  estimatedCost: number;
  urgency: string;
  supplier: string;
  leadTime: number;
}

interface Stats {
  totalProducts: number;
  healthyProducts: number;
  alertProducts: number;
  totalSuppliers: number;
  avgLeadTime: number;
  avgFillRate: number;
}

interface InventoryOverview {
  healthScore: number;
  totalSku: number;
  lowStockCount: number;
  overstockCount: number;
  outOfStockCount: number;
}

export default function TradeSupplyChainPage() {
  const [isLoading, setIsLoading] = useState(true);
  const [inventoryOverview, setInventoryOverview] = useState<InventoryOverview | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [hotProducts, setHotProducts] = useState<HotProduct[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchaseRecommendations, setPurchaseRecommendations] = useState<PurchaseRecommendation[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<string | null>(null);
  const [isAnalysisDialogOpen, setIsAnalysisDialogOpen] = useState(false);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isProductDetailOpen, setIsProductDetailOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    stock: 0,
    minStock: 0,
    maxStock: 0,
  });
  const [isSaving, setIsSaving] = useState(false);

  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [isSupplierDetailOpen, setIsSupplierDetailOpen] = useState(false);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetch("/api/trade/supply-chain");
      const result = await response.json();

      if (result.success) {
        setInventoryOverview(result.data.inventoryOverview);
        setProducts(result.data.products);
        setAlerts(result.data.alerts);
        setHotProducts(result.data.hotProducts);
        setSuppliers(result.data.suppliers);
        setPurchaseRecommendations(result.data.purchaseRecommendations);
        setStats(result.data.stats);
      }
    } catch (error) {
      console.error("Load supply chain data error:", error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleViewProduct = (product: Product) => {
    setSelectedProduct(product);
    setEditForm({
      stock: product.stock,
      minStock: product.minStock,
      maxStock: product.maxStock,
    });
    setIsEditing(false);
    setIsProductDetailOpen(true);
  };

  const handleSaveProduct = async () => {
    if (!selectedProduct) return;
    
    setIsSaving(true);
    try {
      const response = await fetch("/api/trade/supply-chain", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: selectedProduct.id,
          updates: editForm,
        }),
      });

      const result = await response.json();
      if (result.success) {
        setProducts(products.map(p => 
          p.id === selectedProduct.id ? { ...p, ...editForm } : p
        ));
        setSelectedProduct({ ...selectedProduct, ...editForm });
        setIsEditing(false);
        toast.success("保存成功");
      } else {
        toast.error(result.error || "保存失败");
      }
    } catch (error) {
      console.error("Save product error:", error);
      toast.error("网络错误，请重试");
    } finally {
      setIsSaving(false);
    }
  };

  const handleViewSupplier = (supplier: Supplier) => {
    setSelectedSupplier(supplier);
    setIsSupplierDetailOpen(true);
  };

  const handleAnalyze = async () => {
    setIsAnalyzing(true);
    try {
      const response = await fetch("/api/trade/supply-chain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "analyze" }),
      });

      const result = await response.json();
      if (result.success) {
        setAnalysisResult(result.analysis);
        setIsAnalysisDialogOpen(true);
      } else {
        toast.error(result.error || "分析失败");
      }
    } catch (error) {
      console.error("Analyze error:", error);
      toast.error("网络错误，请重试");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const getStatusConfig = (status: string) => {
    const configs: Record<string, { label: string; color: string; bgColor: string; icon: React.ReactNode }> = {
      healthy: { label: "健康", color: "text-green-600", bgColor: "bg-green-100", icon: <CheckCircle className="h-4 w-4" /> },
      low_stock: { label: "低库存", color: "text-amber-600", bgColor: "bg-amber-100", icon: <AlertTriangle className="h-4 w-4" /> },
      overstock: { label: "积压", color: "text-blue-600", bgColor: "bg-blue-100", icon: <Package className="h-4 w-4" /> },
      out_of_stock: { label: "断货", color: "text-red-600", bgColor: "bg-red-100", icon: <XCircle className="h-4 w-4" /> },
    };
    return configs[status] || configs.healthy;
  };

  const getUrgencyConfig = (urgency: string) => {
    const configs: Record<string, { label: string; color: string }> = {
      critical: { label: "紧急", color: "text-red-600" },
      high: { label: "高", color: "text-amber-600" },
      medium: { label: "中", color: "text-blue-600" },
      low: { label: "低", color: "text-gray-600" },
    };
    return configs[urgency] || configs.medium;
  };

  if (isLoading) {
    return (
      <MainLayout title="供应链智能">
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout title="供应链智能">
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-4">
          <Card className="hover:shadow-md transition-shadow">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{inventoryOverview?.healthScore}%</p>
                  <p className="text-sm text-muted-foreground">库存健康度</p>
                </div>
                <div className="h-12 w-12 rounded-full bg-green-100 dark:bg-green-900 flex items-center justify-center">
                  <CheckCircle className="h-6 w-6 text-green-500" />
                </div>
              </div>
              <Progress value={inventoryOverview?.healthScore || 0} className="mt-2 h-1" />
            </CardContent>
          </Card>
          <Card className="hover:shadow-md transition-shadow">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{hotProducts.length}</p>
                  <p className="text-sm text-muted-foreground">爆品预测</p>
                </div>
                <TrendingUp className="h-8 w-8 text-amber-500" />
              </div>
            </CardContent>
          </Card>
          <Card className="hover:shadow-md transition-shadow">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{alerts.length}</p>
                  <p className="text-sm text-muted-foreground">库存预警</p>
                </div>
                <AlertTriangle className="h-8 w-8 text-red-500" />
              </div>
            </CardContent>
          </Card>
          <Card className="hover:shadow-md transition-shadow">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-bold">{suppliers.length}</p>
                  <p className="text-sm text-muted-foreground">供应商</p>
                </div>
                <Truck className="h-8 w-8 text-blue-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border-primary/20">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-full bg-primary/20 flex items-center justify-center">
                <Sparkles className="h-6 w-6 text-primary" />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold mb-1">AI供应链分析</h3>
                <p className="text-sm text-muted-foreground">
                  智能分析库存状况，预测爆品趋势，优化供应链决策
                </p>
              </div>
              <Button className="gap-2" onClick={handleAnalyze} disabled={isAnalyzing}>
                {isAnalyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    分析中...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    AI分析
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Tabs defaultValue="predictions" className="space-y-4">
          <TabsList>
            <TabsTrigger value="predictions" className="gap-2">
              <TrendingUp className="h-4 w-4" />
              爆品预测
            </TabsTrigger>
            <TabsTrigger value="alerts" className="gap-2">
              <AlertTriangle className="h-4 w-4" />
              库存预警
            </TabsTrigger>
            <TabsTrigger value="inventory" className="gap-2">
              <Package className="h-4 w-4" />
              库存管理
            </TabsTrigger>
            <TabsTrigger value="suppliers" className="gap-2">
              <Truck className="h-4 w-4" />
              供应商
            </TabsTrigger>
          </TabsList>

          <TabsContent value="predictions">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>爆品预测</CardTitle>
                    <CardDescription>基于外贸订单数据和市场趋势的智能预测</CardDescription>
                  </div>
                  <Button variant="outline" size="sm" onClick={loadData}>
                    <RefreshCw className="h-4 w-4 mr-2" />
                    刷新
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {hotProducts.map((product) => (
                    <div
                      key={product.id}
                      className="flex items-start justify-between p-4 rounded-lg border hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <h4 className="font-medium">{product.name}</h4>
                          <Badge
                            className={cn(
                              product.potential === "high"
                                ? "bg-green-100 text-green-600"
                                : "bg-amber-100 text-amber-600"
                            )}
                          >
                            {product.potential === "high" ? "高潜力" : "中潜力"}
                          </Badge>
                          <Badge variant="outline" className="text-xs">
                            <Globe className="h-3 w-3 mr-1" />
                            {product.region}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-6 text-sm text-muted-foreground mb-2">
                          <span>当前销量: {product.currentSales}</span>
                          <span>预测销量: {product.predictedSales}</span>
                          <span className="flex items-center gap-1 text-green-600">
                            <TrendingUp className="h-3 w-3" />
                            增长 {product.growthRate}%
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {product.reasons.map((reason, i) => (
                            <Badge key={i} variant="outline" className="text-xs">
                              {reason}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <Button variant="outline" size="sm">
                        <ShoppingCart className="h-4 w-4 mr-2" />
                        补货
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="alerts">
            <Card>
              <CardHeader>
                <CardTitle>库存预警</CardTitle>
                <CardDescription>需要立即处理的库存问题</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {alerts.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <CheckCircle className="h-12 w-12 mx-auto mb-4 text-green-500" />
                      <p>暂无库存预警</p>
                    </div>
                  ) : (
                    alerts.map((alert) => {
                      const urgencyConfig = getUrgencyConfig(alert.urgency);
                      return (
                        <div
                          key={alert.id}
                          className={cn(
                            "flex items-start justify-between p-4 rounded-lg border",
                            alert.urgency === "critical" && "border-red-200 bg-red-50 dark:bg-red-900/20"
                          )}
                        >
                          <div className="flex items-start gap-4">
                            <div
                              className={cn(
                                "h-10 w-10 rounded-full flex items-center justify-center",
                                alert.type === "out_of_stock"
                                  ? "bg-red-100"
                                  : alert.type === "low_stock"
                                  ? "bg-amber-100"
                                  : "bg-blue-100"
                              )}
                            >
                              {alert.type === "out_of_stock" ? (
                                <XCircle className="h-5 w-5 text-red-600" />
                              ) : alert.type === "low_stock" ? (
                                <AlertTriangle className="h-5 w-5 text-amber-600" />
                              ) : (
                                <Package className="h-5 w-5 text-blue-600" />
                              )}
                            </div>
                            <div>
                              <div className="flex items-center gap-2 mb-1">
                                <h4 className="font-medium">{alert.productName}</h4>
                                <Badge variant="outline" className={urgencyConfig.color}>
                                  {urgencyConfig.label}
                                </Badge>
                              </div>
                              <p className="text-sm text-muted-foreground">{alert.message}</p>
                              {alert.currentStock !== undefined && (
                                <p className="text-sm mt-1">
                                  当前库存: <span className="font-medium">{alert.currentStock}</span>
                                  {alert.recommendedOrder && (
                                    <span className="ml-2">
                                      建议补货: <span className="font-medium text-green-600">{alert.recommendedOrder}</span>
                                    </span>
                                  )}
                                </p>
                              )}
                              {alert.orderCount !== undefined && alert.orderCount > 0 && (
                                <p className="text-sm mt-1 text-amber-600">
                                  <ShoppingCart className="h-3 w-3 inline mr-1" />
                                  待发货订单: {alert.orderCount} 单
                                </p>
                              )}
                            </div>
                          </div>
                          <Button variant="outline" size="sm">
                            处理
                          </Button>
                        </div>
                      );
                    })
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="inventory">
            <Card>
              <CardHeader>
                <CardTitle>库存列表</CardTitle>
                <CardDescription>
                  共 {products.length} 个SKU，健康 {products.filter(p => p.status === "healthy").length} 个
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[400px]">
                  <div className="space-y-2 pr-4">
                    {products.map((product) => {
                      const statusConfig = getStatusConfig(product.status);
                      return (
                        <div
                          key={product.id}
                          className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50 transition-colors cursor-pointer"
                          onClick={() => handleViewProduct(product)}
                        >
                          <div className="flex items-center gap-3">
                            <div className={cn("p-2 rounded-lg", statusConfig.bgColor)}>
                              {statusConfig.icon}
                            </div>
                            <div>
                              <h4 className="font-medium text-sm">{product.name}</h4>
                              <p className="text-xs text-muted-foreground">{product.sku}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-4 text-sm">
                            <div className="text-center">
                              <p className="font-medium">{product.stock}</p>
                              <p className="text-xs text-muted-foreground">库存</p>
                            </div>
                            <div className="text-center">
                              <p className="font-medium">{product.daysOfStock}天</p>
                              <p className="text-xs text-muted-foreground">周转</p>
                            </div>
                            <div className="text-center">
                              <p className="font-medium">{product.predictedSales}</p>
                              <p className="text-xs text-muted-foreground">预测销量</p>
                            </div>
                            <div className="text-center">
                              <p className="font-medium text-green-600">¥{product.price}</p>
                              <p className="text-xs text-muted-foreground">单价</p>
                            </div>
                            <Badge variant="outline" className={statusConfig.color}>
                              {statusConfig.label}
                            </Badge>
                            <Button variant="ghost" size="sm" className="ml-2">
                              <BarChart3 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="suppliers">
            <Card>
              <CardHeader>
                <CardTitle>供应商列表</CardTitle>
                <CardDescription>共 {suppliers.length} 家合作供应商</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {suppliers.map((supplier) => (
                    <div
                      key={supplier.id}
                      className="flex items-start justify-between p-4 rounded-lg border hover:bg-muted/50 transition-colors cursor-pointer"
                      onClick={() => handleViewSupplier(supplier)}
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <h4 className="font-medium">{supplier.name}</h4>
                          <Badge variant="outline">{supplier.category}</Badge>
                          <Badge variant="secondary" className="text-xs">
                            <Globe className="h-3 w-3 mr-1" />
                            {supplier.country}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-6 text-sm text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            交期 {supplier.leadTime} 天
                          </span>
                          <span>准时率 {supplier.onTimeRate}%</span>
                          <span>质量率 {supplier.qualityRate}%</span>
                          <span className="flex items-center gap-1 text-blue-600">
                            <ShoppingCart className="h-3 w-3" />
                            {supplier.orderCount} 单
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1 mt-2">
                          {supplier.products.map((product, i) => (
                            <Badge key={i} variant="secondary" className="text-xs">
                              {product}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-center">
                          <div className="text-2xl font-bold text-amber-500">{supplier.rating}</div>
                          <p className="text-xs text-muted-foreground">评分</p>
                        </div>
                        <Button variant="ghost" size="sm">
                          <BarChart3 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <Dialog open={isAnalysisDialogOpen} onOpenChange={setIsAnalysisDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5" />
                AI供应链分析报告
              </DialogTitle>
              <DialogDescription>
                基于当前库存和销售数据的智能分析
              </DialogDescription>
            </DialogHeader>
            <ScrollArea className="max-h-[50vh]">
              <div className="p-4 bg-muted rounded-lg whitespace-pre-wrap text-sm">
                {analysisResult}
              </div>
            </ScrollArea>
            <DialogFooter>
              <Button onClick={() => setIsAnalysisDialogOpen(false)}>
                关闭
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={isProductDetailOpen} onOpenChange={setIsProductDetailOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Package className="h-5 w-5" />
                {isEditing ? "编辑库存" : "产品详情"}
              </DialogTitle>
              <DialogDescription>
                {selectedProduct?.name} ({selectedProduct?.sku})
              </DialogDescription>
            </DialogHeader>
            {selectedProduct && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">品类</Label>
                    <p className="font-medium">{selectedProduct.category}</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">状态</Label>
                    <div>
                      <Badge variant="outline" className={getStatusConfig(selectedProduct.status).color}>
                        {getStatusConfig(selectedProduct.status).label}
                      </Badge>
                    </div>
                  </div>
                </div>

                <Separator />

                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">销售价格</Label>
                    <p className="font-medium text-green-600">¥{selectedProduct.price}</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">成本价</Label>
                    <p className="font-medium">¥{selectedProduct.cost}</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">毛利率</Label>
                    <p className="font-medium">
                      {selectedProduct.price > 0 && selectedProduct.cost > 0
                        ? (((selectedProduct.price - selectedProduct.cost) / selectedProduct.price) * 100).toFixed(1)
                        : 0}%
                    </p>
                  </div>
                </div>

                <Separator />

                {isEditing ? (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="stock">当前库存</Label>
                      <Input
                        id="stock"
                        type="number"
                        value={editForm.stock}
                        onChange={(e) => setEditForm({ ...editForm, stock: parseInt(e.target.value) || 0 })}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="minStock">最低库存</Label>
                        <Input
                          id="minStock"
                          type="number"
                          value={editForm.minStock}
                          onChange={(e) => setEditForm({ ...editForm, minStock: parseInt(e.target.value) || 0 })}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="maxStock">最高库存</Label>
                        <Input
                          id="maxStock"
                          type="number"
                          value={editForm.maxStock}
                          onChange={(e) => setEditForm({ ...editForm, maxStock: parseInt(e.target.value) || 0 })}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-1 p-3 bg-muted rounded-lg text-center">
                      <p className="text-2xl font-bold">{selectedProduct.stock}</p>
                      <p className="text-xs text-muted-foreground">当前库存</p>
                    </div>
                    <div className="space-y-1 p-3 bg-muted rounded-lg text-center">
                      <p className="text-2xl font-bold">{selectedProduct.minStock}</p>
                      <p className="text-xs text-muted-foreground">最低库存</p>
                    </div>
                    <div className="space-y-1 p-3 bg-muted rounded-lg text-center">
                      <p className="text-2xl font-bold">{selectedProduct.maxStock}</p>
                      <p className="text-xs text-muted-foreground">最高库存</p>
                    </div>
                  </div>
                )}

                <Separator />

                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">日销售速度</Label>
                    <p className="font-medium">{selectedProduct.salesVelocity} 件/天</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">库存周转</Label>
                    <p className="font-medium">{selectedProduct.daysOfStock} 天</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">预测销量</Label>
                    <p className="font-medium">{selectedProduct.predictedSales} 件</p>
                  </div>
                </div>

                <Separator />

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">累计销量</Label>
                    <p className="font-medium">{selectedProduct.totalSold} 件</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-muted-foreground">月销量</Label>
                    <p className="font-medium">{selectedProduct.monthlySold} 件</p>
                  </div>
                </div>

                {selectedProduct.supplierNames && selectedProduct.supplierNames.length > 0 && (
                  <>
                    <Separator />
                    <div className="space-y-2">
                      <Label className="text-muted-foreground">供应商</Label>
                      <div className="flex flex-wrap gap-2">
                        {selectedProduct.supplierNames.map((name, i) => (
                          <Badge key={i} variant="secondary">
                            <Link2 className="h-3 w-3 mr-1" />
                            {name}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-muted-foreground">预测置信度</Label>
                    <span className="font-medium">{selectedProduct.confidence}%</span>
                  </div>
                  <Progress value={selectedProduct.confidence} className="h-2" />
                </div>
              </div>
            )}
            <DialogFooter className="gap-2">
              {isEditing ? (
                <>
                  <Button variant="outline" onClick={() => setIsEditing(false)}>
                    取消
                  </Button>
                  <Button onClick={handleSaveProduct} disabled={isSaving}>
                    {isSaving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        保存中...
                      </>
                    ) : (
                      "保存"
                    )}
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" onClick={() => setIsProductDetailOpen(false)}>
                    关闭
                  </Button>
                  <Button
                    onClick={() => {
                      setIsEditing(true);
                      setEditForm({
                        stock: selectedProduct?.stock || 0,
                        minStock: selectedProduct?.minStock || 0,
                        maxStock: selectedProduct?.maxStock || 0,
                      });
                    }}
                  >
                    编辑
                  </Button>
                </>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={isSupplierDetailOpen} onOpenChange={setIsSupplierDetailOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Truck className="h-5 w-5" />
                供应商详情
              </DialogTitle>
              <DialogDescription>
                {selectedSupplier?.name}
              </DialogDescription>
            </DialogHeader>
            {selectedSupplier && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{selectedSupplier.category}</Badge>
                    <Badge variant="secondary" className="text-xs">
                      <Globe className="h-3 w-3 mr-1" />
                      {selectedSupplier.country}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={selectedSupplier.status === "active" ? "text-green-600" : "text-gray-600"}
                    >
                      {selectedSupplier.status === "active" ? "合作中" : "已停用"}
                    </Badge>
                  </div>
                  <div className="text-right">
                    <div className="text-3xl font-bold text-amber-500">{selectedSupplier.rating}</div>
                    <p className="text-xs text-muted-foreground">综合评分</p>
                  </div>
                </div>

                <Separator />

                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-1 p-3 bg-muted rounded-lg text-center">
                    <p className="text-xl font-bold">{selectedSupplier.leadTime}</p>
                    <p className="text-xs text-muted-foreground">交期(天)</p>
                  </div>
                  <div className="space-y-1 p-3 bg-muted rounded-lg text-center">
                    <p className="text-xl font-bold text-green-600">{selectedSupplier.onTimeRate}%</p>
                    <p className="text-xs text-muted-foreground">准时率</p>
                  </div>
                  <div className="space-y-1 p-3 bg-muted rounded-lg text-center">
                    <p className="text-xl font-bold text-blue-600">{selectedSupplier.qualityRate}%</p>
                    <p className="text-xs text-muted-foreground">质量率</p>
                  </div>
                </div>

                <Separator />

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1 p-3 bg-muted rounded-lg text-center">
                    <p className="text-xl font-bold text-blue-600">{selectedSupplier.orderCount}</p>
                    <p className="text-xs text-muted-foreground">服务订单数</p>
                  </div>
                  <div className="space-y-1 p-3 bg-muted rounded-lg text-center">
                    <p className="text-xl font-bold text-green-600">¥{selectedSupplier.totalSupply.toLocaleString()}</p>
                    <p className="text-xs text-muted-foreground">总供货额</p>
                  </div>
                </div>

                <Separator />

                <div className="space-y-2">
                  <Label className="text-muted-foreground">供应产品</Label>
                  <div className="flex flex-wrap gap-2">
                    {selectedSupplier.products.map((product, i) => (
                      <Badge key={i} variant="secondary">
                        {product}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsSupplierDetailOpen(false)}>
                关闭
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}