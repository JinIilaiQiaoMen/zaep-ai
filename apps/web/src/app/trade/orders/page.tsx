"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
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
  ClipboardList,
  Search,
  Plus,
  Package,
  DollarSign,
  MoreHorizontal,
  Edit,
  Trash2,
  FileText,
  CheckCircle,
  Truck,
  Users,
  Loader2,
} from "lucide-react";
import { useState, useMemo, useEffect, useCallback } from "react";

interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  price: number;
}

interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  items: OrderItem[];
  totalAmount: number;
  status: "pending" | "confirmed" | "processing" | "shipped" | "delivered" | "cancelled";
  paymentStatus: "unpaid" | "paid" | "partial" | "refunded";
  shippingAddress: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

// 简化版客户/产品缓存（用于订单表单下拉选择）
interface SimpleCustomer {
  id: string;
  name: string;
}
interface SimpleProduct {
  id: string;
  name: string;
  price: number;
}

const ORDERS_API = "/api/trade/orders";
const CUSTOMERS_API = "/api/trade/customers";
const PRODUCTS_API = "/api/trade/products";

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [paymentFilter, setPaymentFilter] = useState<string>("all");
  const [isSaving, setIsSaving] = useState(false);

  // 对话框状态
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);

  // 客户/产品缓存
  const [customers, setCustomers] = useState<SimpleCustomer[]>([]);
  const [products, setProducts] = useState<SimpleProduct[]>([]);

  // 新增/编辑表单
  const [formData, setFormData] = useState({
    customerId: "",
    customerName: "",
    shippingAddress: "",
    notes: "",
    items: [] as { productId: string; productName: string; quantity: number; price: number }[],
  });

  // ========== API 加载 ==========
  const fetchOrders = useCallback(async () => {
    try {
      setIsLoading(true);
      setLoadError(null);
      const res = await fetch(ORDERS_API);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setOrders(data);
    } catch (err: any) {
      console.error("加载订单失败:", err);
      setLoadError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const fetchCustomersAndProducts = useCallback(async () => {
    try {
      const [custRes, prodRes] = await Promise.all([
        fetch(CUSTOMERS_API),
        fetch(PRODUCTS_API),
      ]);
      if (custRes.ok) {
        const custData = await custRes.json();
        setCustomers(custData.map((c: any) => ({ id: c.id, name: c.name })));
      }
      if (prodRes.ok) {
        const prodData = await prodRes.json();
        setProducts(prodData.map((p: any) => ({ id: p.id, name: p.name, price: p.price })));
      }
    } catch (err) {
      console.error("加载客户/产品失败:", err);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
    fetchCustomersAndProducts();
  }, [fetchOrders, fetchCustomersAndProducts]);

  // ========== 统计 ==========
  const stats = useMemo(() => {
    const totalOrders = orders.length;
    const pendingOrders = orders.filter((o) => o.status === "pending" || o.status === "processing").length;
    const totalRevenue = orders
      .filter((o) => o.paymentStatus === "paid" && o.status !== "cancelled")
      .reduce((sum, o) => sum + o.totalAmount, 0);
    const shippedOrders = orders.filter((o) => o.status === "shipped").length;
    return { totalOrders, pendingOrders, totalRevenue, shippedOrders };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const matchesSearch =
        order.orderNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        order.customerName?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = statusFilter === "all" || order.status === statusFilter;
      const matchesPayment = paymentFilter === "all" || order.paymentStatus === paymentFilter;
      return matchesSearch && matchesStatus && matchesPayment;
    });
  }, [orders, searchTerm, statusFilter, paymentFilter]);

  // ========== 状态更新（调用 API） ==========
  const updateOrderStatus = async (orderId: string, newStatus: Order["status"]) => {
    try {
      await fetch(`${ORDERS_API}?id=${orderId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      await fetchOrders();
    } catch (err: any) {
      alert(`状态更新失败: ${err.message}`);
    }
  };

  const updatePaymentStatus = async (orderId: string, newStatus: Order["paymentStatus"]) => {
    try {
      await fetch(`${ORDERS_API}?id=${orderId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentStatus: newStatus }),
      });
      await fetchOrders();
    } catch (err: any) {
      alert(`支付状态更新失败: ${err.message}`);
    }
  };

  // ========== 删除 ==========
  const handleDelete = async (id: string) => {
    if (!confirm("确定要删除这个订单吗？")) return;
    try {
      await fetch(`${ORDERS_API}?id=${id}`, { method: "DELETE" });
      await fetchOrders();
    } catch (err: any) {
      alert(`删除失败: ${err.message}`);
    }
  };

  // ========== 打开新增对话框 ==========
  const openCreateDialog = () => {
    setFormData({
      customerId: "",
      customerName: "",
      shippingAddress: "",
      notes: "",
      items: [{ productId: "", productName: "", quantity: 1, price: 0 }],
    });
    setIsCreateOpen(true);
  };

  // ========== 打开编辑对话框 ==========
  const openEditDialog = (order: Order) => {
    setEditingOrder(order);
    setFormData({
      customerId: order.customerId,
      customerName: order.customerName,
      shippingAddress: order.shippingAddress || "",
      notes: order.notes || "",
      items: order.items.map((item) => ({
        productId: item.productId,
        productName: item.productName,
        quantity: item.quantity,
        price: item.price,
      })),
    });
    setIsEditOpen(true);
  };

  // ========== 打开查看详情 ==========
  const viewOrderDetails = (order: Order) => {
    setViewingOrder(order);
    setIsViewOpen(true);
  };

  // ========== 表单：添加产品行 ==========
  const addItemRow = () => {
    setFormData((prev) => ({
      ...prev,
      items: [...prev.items, { productId: "", productName: "", quantity: 1, price: 0 }],
    }));
  };

  const removeItemRow = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  const updateItemRow = (index: number, field: string, value: any) => {
    setFormData((prev) => {
      const newItems = [...prev.items];
      newItems[index] = { ...newItems[index], [field]: value };
      // 如果选了产品，自动填入名称和价格
      if (field === "productId") {
        const prod = products.find((p) => p.id === value);
        if (prod) {
          newItems[index].productName = prod.name;
          newItems[index].price = prod.price;
        }
      }
      return { ...prev, items: newItems };
    });
  };

  // ========== 计算总金额 ==========
  const totalAmount = formData.items.reduce(
    (sum, item) => sum + item.quantity * item.price,
    0
  );

  // ========== 提交新增 ==========
  const handleCreate = async () => {
    if (!formData.customerId || !formData.customerName) {
      alert("请选择客户");
      return;
    }
    if (formData.items.length === 0 || formData.items.every((i) => !i.productId)) {
      alert("请至少添加一个产品");
      return;
    }
    setIsSaving(true);
    try {
      const res = await fetch(ORDERS_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: formData.customerId,
          customerName: formData.customerName,
          items: formData.items.filter((i) => i.productId),
          totalAmount,
          status: "pending",
          paymentStatus: "unpaid",
          shippingAddress: formData.shippingAddress,
          notes: formData.notes,
        }),
      });
      if (!res.ok) throw new Error("新增失败");
      await fetchOrders();
      setIsCreateOpen(false);
    } catch (err: any) {
      alert(`新增订单失败: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  // ========== 提交编辑 ==========
  const handleEdit = async () => {
    if (!editingOrder) return;
    setIsSaving(true);
    try {
      const res = await fetch(`${ORDERS_API}?id=${editingOrder.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: formData.customerName,
          items: formData.items.filter((i) => i.productId),
          totalAmount,
          shippingAddress: formData.shippingAddress,
          notes: formData.notes,
        }),
      });
      if (!res.ok) throw new Error("更新失败");
      await fetchOrders();
      setIsEditOpen(false);
    } catch (err: any) {
      alert(`编辑订单失败: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  // ========== 徽章渲染 ==========
  const getStatusBadge = (status: Order["status"]) => {
    switch (status) {
      case "pending":
        return <Badge className="bg-yellow-100 text-yellow-700">待确认</Badge>;
      case "confirmed":
        return <Badge className="bg-blue-100 text-blue-700">已确认</Badge>;
      case "processing":
        return <Badge className="bg-purple-100 text-purple-700">处理中</Badge>;
      case "shipped":
        return <Badge className="bg-cyan-100 text-cyan-700">已发货</Badge>;
      case "delivered":
        return <Badge className="bg-green-100 text-green-700">已送达</Badge>;
      case "cancelled":
        return <Badge variant="secondary">已取消</Badge>;
    }
  };

  const getPaymentBadge = (paymentStatus: Order["paymentStatus"]) => {
    switch (paymentStatus) {
      case "unpaid":
        return <Badge className="bg-red-100 text-red-700">未付款</Badge>;
      case "paid":
        return <Badge className="bg-green-100 text-green-700">已付款</Badge>;
      case "partial":
        return <Badge className="bg-yellow-100 text-yellow-700">部分付款</Badge>;
      case "refunded":
        return <Badge variant="secondary">已退款</Badge>;
    }
  };

  // ========== 加载中 ==========
  if (isLoading && orders.length === 0) {
    return (
      <MainLayout>
        <div className="p-6 flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <Loader2 className="h-8 w-8 animate-spin mx-auto mb-3 text-primary" />
            <p className="text-muted-foreground">正在加载订单数据...</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  if (loadError && orders.length === 0) {
    return (
      <MainLayout>
        <div className="p-6 flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <p className="text-red-600 mb-3">加载失败: {loadError}</p>
            <Button data-testid="orders-retry" onClick={fetchOrders} variant="outline">重试</Button>
          </div>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout>
      <div className="p-6 space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <ClipboardList className="h-7 w-7" />
              订单管理
            </h1>
            <p className="text-muted-foreground mt-1">管理销售订单和发货状态</p>
          </div>
          <div className="flex gap-2">
            {isLoading && <Loader2 className="h-4 w-4 animate-spin self-center mr-2" />}
            <Button data-testid="orders-add" onClick={openCreateDialog} className="gap-2">
              <Plus className="h-4 w-4" />
              新增订单
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">总订单数</p>
                  <p className="text-2xl font-bold">{stats.totalOrders}</p>
                </div>
                <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center">
                  <ClipboardList className="h-5 w-5 text-blue-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">待处理</p>
                  <p className="text-2xl font-bold text-yellow-600">{stats.pendingOrders}</p>
                </div>
                <div className="h-10 w-10 rounded-full bg-yellow-100 flex items-center justify-center">
                  <Package className="h-5 w-5 text-yellow-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">总收入</p>
                  <p className="text-2xl font-bold text-green-600">
                    ${stats.totalRevenue.toFixed(2)}
                  </p>
                </div>
                <div className="h-10 w-10 rounded-full bg-green-100 flex items-center justify-center">
                  <DollarSign className="h-5 w-5 text-green-600" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">运输中</p>
                  <p className="text-2xl font-bold text-cyan-600">{stats.shippedOrders}</p>
                </div>
                <div className="h-10 w-10 rounded-full bg-cyan-100 flex items-center justify-center">
                  <Truck className="h-5 w-5 text-cyan-600" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col md:flex-row gap-4 justify-between">
          <div className="flex gap-2">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-36">
                <SelectValue placeholder="订单状态" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部状态</SelectItem>
                <SelectItem value="pending">待确认</SelectItem>
                <SelectItem value="confirmed">已确认</SelectItem>
                <SelectItem value="processing">处理中</SelectItem>
                <SelectItem value="shipped">已发货</SelectItem>
                <SelectItem value="delivered">已送达</SelectItem>
                <SelectItem value="cancelled">已取消</SelectItem>
              </SelectContent>
            </Select>
            <Select value={paymentFilter} onValueChange={setPaymentFilter}>
              <SelectTrigger className="w-36">
                <SelectValue placeholder="付款状态" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部状态</SelectItem>
                <SelectItem value="unpaid">未付款</SelectItem>
                <SelectItem value="paid">已付款</SelectItem>
                <SelectItem value="partial">部分付款</SelectItem>
                <SelectItem value="refunded">已退款</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="relative flex-1 md:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="搜索订单号或客户..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>

        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>订单号</TableHead>
                  <TableHead>客户</TableHead>
                  <TableHead>订单金额</TableHead>
                  <TableHead>订单状态</TableHead>
                  <TableHead>付款状态</TableHead>
                  <TableHead>创建日期</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredOrders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="font-medium">{order.orderNumber}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-muted-foreground" />
                        {order.customerName}
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">
                      ${order.totalAmount.toFixed(2)}
                    </TableCell>
                    <TableCell>{getStatusBadge(order.status)}</TableCell>
                    <TableCell>{getPaymentBadge(order.paymentStatus)}</TableCell>
                    <TableCell>{order.createdAt?.split("T")[0] || order.createdAt}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button data-testid="orders-detail" variant="ghost" size="icon">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => viewOrderDetails(order)}>
                            <FileText className="h-4 w-4 mr-2" />
                            查看详情
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => openEditDialog(order)}>
                            <Edit className="h-4 w-4 mr-2" />
                            编辑
                          </DropdownMenuItem>
                          {order.status === "pending" && (
                            <DropdownMenuItem onClick={() => updateOrderStatus(order.id, "confirmed")}>
                              <CheckCircle className="h-4 w-4 mr-2" />
                              确认订单
                            </DropdownMenuItem>
                          )}
                          {order.status === "confirmed" && (
                            <DropdownMenuItem onClick={() => updateOrderStatus(order.id, "processing")}>
                              <Package className="h-4 w-4 mr-2" />
                              开始处理
                            </DropdownMenuItem>
                          )}
                          {order.status === "processing" && (
                            <DropdownMenuItem onClick={() => updateOrderStatus(order.id, "shipped")}>
                              <Truck className="h-4 w-4 mr-2" />
                              发货
                            </DropdownMenuItem>
                          )}
                          {order.status === "shipped" && (
                            <DropdownMenuItem onClick={() => updateOrderStatus(order.id, "delivered")}>
                              <CheckCircle className="h-4 w-4 mr-2" />
                              标记送达
                            </DropdownMenuItem>
                          )}
                          {order.paymentStatus === "unpaid" && (
                            <DropdownMenuItem onClick={() => updatePaymentStatus(order.id, "paid")}>
                              <DollarSign className="h-4 w-4 mr-2" />
                              标记已付款
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            onClick={() => handleDelete(order.id)}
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
                {filteredOrders.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8">
                      <div className="text-muted-foreground">
                        <ClipboardList className="h-12 w-12 mx-auto mb-2 opacity-50" />
                        <p>暂无订单数据</p>
                        <Button data-testid="orders-create" variant="link" onClick={openCreateDialog} className="mt-2">
                          创建第一个订单
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* ========== 新增订单对话框 ========== */}
        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>新增订单</DialogTitle>
              <DialogDescription>创建新的销售订单</DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              {/* 选择客户 */}
              <div className="space-y-2">
                <Label htmlFor="customer">客户 *</Label>
                <Select
                  value={formData.customerId}
                  onValueChange={(v) => {
                    const cust = customers.find((c) => c.id === v);
                    setFormData((prev) => ({
                      ...prev,
                      customerId: v,
                      customerName: cust?.name || "",
                    }));
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="选择客户" />
                  </SelectTrigger>
                  <SelectContent>
                    {customers.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                    {customers.length === 0 && (
                      <SelectItem value="_none" disabled>暂无客户数据</SelectItem>
                    )}
                  </SelectContent>
                </Select>
                {formData.customerName && (
                  <p className="text-sm text-muted-foreground">已选: {formData.customerName}</p>
                )}
              </div>

              {/* 产品列表 */}
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label>订单产品 *</Label>
                  <Button data-testid="orders-add-2" variant="outline" size="sm" onClick={addItemRow}>
                    <Plus className="h-3 w-3 mr-1" />
                    添加产品
                  </Button>
                </div>
                {formData.items.map((item, idx) => (
                  <div key={idx} className="flex gap-2 items-start border rounded-lg p-3">
                    <div className="flex-1 space-y-2">
                      <Select
                        value={item.productId}
                        onValueChange={(v) => updateItemRow(idx, "productId", v)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="选择产品" />
                        </SelectTrigger>
                        <SelectContent>
                          {products.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name} (${p.price})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="w-20">
                      <Label className="text-xs">数量</Label>
                      <Input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(e) =>
                          updateItemRow(idx, "quantity", parseInt(e.target.value) || 1)
                        }
                      />
                    </div>
                    <div className="w-20 text-right pt-5">
                      <span className="text-sm font-medium">
                        ${(item.quantity * item.price).toFixed(2)}
                      </span>
                    </div>
                    {formData.items.length > 1 && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="mt-4"
                        onClick={() => removeItemRow(idx)}
                      >
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="shippingAddress">收货地址</Label>
                  <Input
                    id="shippingAddress"
                    value={formData.shippingAddress}
                    onChange={(e) => setFormData({ ...formData, shippingAddress: e.target.value })}
                    placeholder="收货地址"
                  />
                </div>
                <div className="space-y-2 text-right">
                  <Label>订单总额</Label>
                  <p className="text-2xl font-bold">${totalAmount.toFixed(2)}</p>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="notes">备注</Label>
                <Textarea
                  id="notes"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="订单备注..."
                  rows={2}
                />
              </div>
            </div>
            <DialogFooter>
              <Button data-testid="orders-cancel" variant="outline" onClick={() => setIsCreateOpen(false)}>
                取消
              </Button>
              <Button onClick={handleCreate} disabled={isSaving}>
                {isSaving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                创建订单
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ========== 查看详情对话框 ========== */}
        <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
          <DialogContent className="sm:max-w-[800px]">
            <DialogHeader>
              <DialogTitle>订单详情</DialogTitle>
              <DialogDescription>{viewingOrder?.orderNumber}</DialogDescription>
            </DialogHeader>
            {viewingOrder && (
              <div className="space-y-6 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>客户</Label>
                    <p className="font-medium">{viewingOrder.customerName}</p>
                  </div>
                  <div>
                    <Label>创建日期</Label>
                    <p>{viewingOrder.createdAt?.split("T")[0] || viewingOrder.createdAt}</p>
                  </div>
                  <div>
                    <Label>订单状态</Label>
                    <div className="mt-1">{getStatusBadge(viewingOrder.status)}</div>
                  </div>
                  <div>
                    <Label>付款状态</Label>
                    <div className="mt-1">{getPaymentBadge(viewingOrder.paymentStatus)}</div>
                  </div>
                </div>
                <div>
                  <Label>收货地址</Label>
                  <p className="mt-1">{viewingOrder.shippingAddress || "-"}</p>
                </div>
                <div>
                  <Label>订单商品</Label>
                  <div className="mt-2 border rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>商品</TableHead>
                          <TableHead>SKU</TableHead>
                          <TableHead>数量</TableHead>
                          <TableHead>单价</TableHead>
                          <TableHead>小计</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {viewingOrder.items.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={5} className="text-center py-4 text-muted-foreground">
                              无商品
                            </TableCell>
                          </TableRow>
                        ) : (
                          viewingOrder.items.map((item) => (
                            <TableRow key={item.id}>
                              <TableCell>{item.productName}</TableCell>
                              <TableCell>{item.sku}</TableCell>
                              <TableCell>{item.quantity}</TableCell>
                              <TableCell>${item.price.toFixed(2)}</TableCell>
                              <TableCell>${(item.quantity * item.price).toFixed(2)}</TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
                <div className="flex justify-between items-center border-t pt-4">
                  <span className="text-lg font-medium">总计</span>
                  <span className="text-2xl font-bold">
                    ${viewingOrder.totalAmount.toFixed(2)}
                  </span>
                </div>
                {viewingOrder.notes && (
                  <div>
                    <Label>备注</Label>
                    <p className="mt-1 text-muted-foreground">{viewingOrder.notes}</p>
                  </div>
                )}
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsViewOpen(false)}>
                关闭
              </Button>
              {viewingOrder && (
                <Button
                  onClick={() => {
                    setIsViewOpen(false);
                    setTimeout(() => openEditDialog(viewingOrder), 100);
                  }}
                >
                  编辑订单
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* ========== 编辑订单对话框 ========== */}
        <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
          <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>编辑订单</DialogTitle>
              <DialogDescription>
                {editingOrder?.orderNumber} — {editingOrder?.customerName}
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <Label>产品</Label>
                {formData.items.map((item, idx) => (
                  <div key={idx} className="flex gap-2 items-start border rounded-lg p-3">
                    <div className="flex-1 space-y-2">
                      <Select
                        value={item.productId}
                        onValueChange={(v) => updateItemRow(idx, "productId", v)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="选择产品" />
                        </SelectTrigger>
                        <SelectContent>
                          {products.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name} (${p.price})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="w-20">
                      <Label className="text-xs">数量</Label>
                      <Input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(e) =>
                          updateItemRow(idx, "quantity", parseInt(e.target.value) || 1)
                        }
                      />
                    </div>
                    <div className="w-20 text-right pt-5">
                      <span className="text-sm font-medium">
                        ${(item.quantity * item.price).toFixed(2)}
                      </span>
                    </div>
                    {formData.items.length > 1 && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="mt-4"
                        onClick={() => removeItemRow(idx)}
                      >
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                    )}
                  </div>
                ))}
                <Button variant="outline" size="sm" onClick={addItemRow}>
                  <Plus className="h-3 w-3 mr-1" />
                  添加产品
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>收货地址</Label>
                  <Input
                    value={formData.shippingAddress}
                    onChange={(e) => setFormData({ ...formData, shippingAddress: e.target.value })}
                  />
                </div>
                <div className="space-y-2 text-right">
                  <Label>订单总额</Label>
                  <p className="text-2xl font-bold">${totalAmount.toFixed(2)}</p>
                </div>
              </div>

              <div className="space-y-2">
                <Label>备注</Label>
                <Textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  rows={2}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsEditOpen(false)}>取消</Button>
              <Button onClick={handleEdit} disabled={isSaving}>
                {isSaving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                保存修改
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
