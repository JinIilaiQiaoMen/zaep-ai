"use client";

import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  TrendingUp,
  MoreHorizontal,
  Edit,
  Trash2,
  FileText,
  CheckCircle,
  Truck,
  Users,
} from "lucide-react";
import { useState, useMemo } from "react";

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

const initialOrders: Order[] = [
  {
    id: "1",
    orderNumber: "ORD-2024-0001",
    customerId: "1",
    customerName: "深圳创新科技",
    items: [
      { id: "1-1", productId: "1", productName: "智能无线耳机 Pro", sku: "TW-001", quantity: 100, price: 299.99 },
      { id: "1-2", productId: "2", productName: "便携充电宝 20000mAh", sku: "PB-002", quantity: 200, price: 49.99 },
    ],
    totalAmount: 39997.00,
    status: "delivered",
    paymentStatus: "paid",
    shippingAddress: "深圳市南山区科技园123号",
    notes: "重要客户订单，请优先处理",
    createdAt: "2024-02-15",
    updatedAt: "2024-02-28",
  },
  {
    id: "2",
    orderNumber: "ORD-2024-0002",
    customerId: "2",
    customerName: "Global Trade Ltd.",
    items: [
      { id: "2-1", productId: "4", productName: "防水运动手表", sku: "WT-004", quantity: 50, price: 149.99 },
    ],
    totalAmount: 7499.50,
    status: "shipped",
    paymentStatus: "paid",
    shippingAddress: "123 Business Ave, London, UK",
    notes: "国际快递，需要报关文件",
    createdAt: "2024-03-01",
    updatedAt: "2024-03-03",
  },
  {
    id: "3",
    orderNumber: "ORD-2024-0003",
    customerId: "3",
    customerName: "上海科技有限公司",
    items: [
      { id: "3-1", productId: "1", productName: "智能无线耳机 Pro", sku: "TW-001", quantity: 50, price: 299.99 },
    ],
    totalAmount: 14999.50,
    status: "processing",
    paymentStatus: "unpaid",
    shippingAddress: "上海市浦东新区张江高科技园区",
    notes: "",
    createdAt: "2024-03-05",
    updatedAt: "2024-03-05",
  },
  {
    id: "4",
    orderNumber: "ORD-2024-0004",
    customerId: "4",
    customerName: "北京数据服务",
    items: [
      { id: "4-1", productId: "2", productName: "便携充电宝 20000mAh", sku: "PB-002", quantity: 300, price: 49.99 },
      { id: "4-2", productId: "4", productName: "防水运动手表", sku: "WT-004", quantity: 100, price: 149.99 },
    ],
    totalAmount: 29996.00,
    status: "confirmed",
    paymentStatus: "paid",
    shippingAddress: "北京市海淀区中关村",
    notes: "老客户返单",
    createdAt: "2024-03-08",
    updatedAt: "2024-03-08",
  },
  {
    id: "5",
    orderNumber: "ORD-2024-0005",
    customerId: "5",
    customerName: "测试客户",
    items: [],
    totalAmount: 0,
    status: "cancelled",
    paymentStatus: "refunded",
    shippingAddress: "",
    notes: "测试订单，已取消",
    createdAt: "2024-03-10",
    updatedAt: "2024-03-10",
  },
];

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [paymentFilter, setPaymentFilter] = useState<string>("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [viewingOrder, setViewingOrder] = useState<Order | null>(null);

  const stats = useMemo(() => {
    const totalOrders = orders.length;
    const pendingOrders = orders.filter((o) => o.status === "pending").length;
    const totalRevenue = orders
      .filter((o) => o.paymentStatus === "paid" && o.status !== "cancelled")
      .reduce((sum, o) => sum + o.totalAmount, 0);
    const shippedOrders = orders.filter((o) => o.status === "shipped").length;
    return {
      totalOrders,
      pendingOrders,
      totalRevenue,
      shippedOrders,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const matchesSearch =
        order.orderNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
        order.customerName.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = statusFilter === "all" || order.status === statusFilter;
      const matchesPayment = paymentFilter === "all" || order.paymentStatus === paymentFilter;
      return matchesSearch && matchesStatus && matchesPayment;
    });
  }, [orders, searchTerm, statusFilter, paymentFilter]);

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

  const updateOrderStatus = (orderId: string, newStatus: Order["status"]) => {
    setOrders(
      orders.map((o) =>
        o.id === orderId
          ? { ...o, status: newStatus, updatedAt: new Date().toISOString().split("T")[0] }
          : o
      )
    );
  };

  const updatePaymentStatus = (orderId: string, newStatus: Order["paymentStatus"]) => {
    setOrders(
      orders.map((o) =>
        o.id === orderId
          ? { ...o, paymentStatus: newStatus, updatedAt: new Date().toISOString().split("T")[0] }
          : o
      )
    );
  };

  const viewOrderDetails = (order: Order) => {
    setViewingOrder(order);
    setIsDialogOpen(true);
  };

  return (
    <MainLayout>
      <div className="p-6 space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <ClipboardList className="h-7 w-7" />
              订单管理
            </h1>
            <p className="text-muted-foreground mt-1">
              管理销售订单和发货状态
            </p>
          </div>
          <Button className="gap-2">
            <Plus className="h-4 w-4" />
            新增订单
          </Button>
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
                    <TableCell>{order.createdAt}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => viewOrderDetails(order)}>
                            <FileText className="h-4 w-4 mr-2" />
                            查看详情
                          </DropdownMenuItem>
                          {order.status === "pending" && (
                            <DropdownMenuItem
                              onClick={() => updateOrderStatus(order.id, "confirmed")}
                            >
                              <CheckCircle className="h-4 w-4 mr-2" />
                              确认订单
                            </DropdownMenuItem>
                          )}
                          {order.status === "confirmed" && (
                            <DropdownMenuItem
                              onClick={() => updateOrderStatus(order.id, "processing")}
                            >
                              <Package className="h-4 w-4 mr-2" />
                              开始处理
                            </DropdownMenuItem>
                          )}
                          {order.status === "processing" && (
                            <DropdownMenuItem
                              onClick={() => updateOrderStatus(order.id, "shipped")}
                            >
                              <Truck className="h-4 w-4 mr-2" />
                              发货
                            </DropdownMenuItem>
                          )}
                          {order.status === "shipped" && (
                            <DropdownMenuItem
                              onClick={() => updateOrderStatus(order.id, "delivered")}
                            >
                              <CheckCircle className="h-4 w-4 mr-2" />
                              标记送达
                            </DropdownMenuItem>
                          )}
                          {order.paymentStatus === "unpaid" && (
                            <DropdownMenuItem
                              onClick={() => updatePaymentStatus(order.id, "paid")}
                            >
                              <DollarSign className="h-4 w-4 mr-2" />
                              标记已付款
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem>
                            <Edit className="h-4 w-4 mr-2" />
                            编辑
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
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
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
                    <p>{viewingOrder.createdAt}</p>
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
              <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                关闭
              </Button>
              <Button>编辑订单</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </MainLayout>
  );
}
