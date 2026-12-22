import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { LLMClient, Config } from "@/lib/coze-compat";
import { collectStreamContent, extractContentFromChunk, isInvalidResult } from "@/lib/llm-utils";
import { tradeDataManager, type TradeProduct, type TradeSupplier, type TradeOrder } from "@/storage/database/tradeDataManager";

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

async function analyzeWithLLM(context: string): Promise<string> {
  const config = new Config();
  const client = new LLMClient(config);

  const prompt = `你是一位外贸供应链管理专家，请分析以下数据并给出建议：

${context}

请提供：
1. 关键发现（3-5条）
2. 风险提示
3. 行动建议

简洁专业，控制在500字以内。`;

  const messages = [{ role: "user" as const, content: prompt }];
  
  try {
    const stream = client.stream(messages, { temperature: 0.5 });
    let result = await collectStreamContent(stream);
    
    if (isInvalidResult(result)) {
      try {
        const response = await client.invoke(messages, { temperature: 0.5 });
        result = extractContentFromChunk(response);
      } catch (e) {
        console.error("[SupplyChain] Invoke fallback failed:", e);
      }
    }
    
    return result;
  } catch (error) {
    console.error("[SupplyChain] LLM call failed:", error);
    throw error;
  }
}

function calculateSalesVelocity(product: TradeProduct, orders: TradeOrder[]): { velocity: number; monthlySold: number; totalSold: number } {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  
  let totalQty = 0;
  let monthlyQty = 0;
  
  for (const order of orders) {
    const orderDate = new Date(order.createdAt);
    for (const item of order.items) {
      if (item.productId === product.id) {
        totalQty += item.quantity;
        if (orderDate >= thirtyDaysAgo) {
          monthlyQty += item.quantity;
        }
      }
    }
  }
  
  const velocity = Math.max(1, Math.round(monthlyQty / 30));
  
  return { velocity, monthlySold: monthlyQty, totalSold: totalQty };
}

function getProductStatus(stock: number, minStock: number, maxStock: number): string {
  if (stock === 0) return "out_of_stock";
  if (stock < minStock) return "low_stock";
  if (stock > maxStock) return "overstock";
  return "healthy";
}

function calculateDaysOfStock(stock: number, velocity: number): number {
  if (velocity === 0) return 0;
  return Math.floor(stock / velocity);
}

function calculatePredictedSales(velocity: number, monthlySold: number): { predicted: number; confidence: number } {
  const basePrediction = velocity * 30;
  const seasonalityFactor = 1 + (Math.random() - 0.5) * 0.3;
  const predicted = Math.round(basePrediction * seasonalityFactor);
  const confidence = Math.min(95, Math.max(70, 85 + Math.random() * 10));
  
  return { predicted, confidence };
}

function mapSupplierRating(rating: number): number {
  const ratingMap: Record<string, number> = {
    "S": 5.0,
    "A": 4.5,
    "B": 4.0,
    "C": 3.0,
  };
  if (typeof rating === "number") {
    return Math.min(5.0, Math.max(0, rating));
  }
  return ratingMap[rating] || 4.0;
}

function getSupplierStats(supplier: TradeSupplier, products: TradeProduct[], orders: TradeOrder[]): { orderCount: number; totalSupply: number; productNames: string[] } {
  let orderCount = 0;
  let totalSupply = 0;
  const productNames: string[] = [];
  
  const supplierProductIds = supplier.products || [];
  
  for (const product of products) {
    if (supplierProductIds.includes(product.id)) {
      productNames.push(product.name);
    }
  }
  
  for (const order of orders) {
    for (const item of order.items) {
      if (supplierProductIds.includes(item.productId)) {
        orderCount++;
        totalSupply += item.subtotal;
      }
    }
  }
  
  return { orderCount, totalSupply, productNames };
}

function generateHotProductReasons(productName: string): string[] {
  const allReasons = [
    "节日促销临近",
    "市场热度上升",
    "竞品缺货",
    "新品上市",
    "口碑发酵",
    "价格优势",
    "智能家居趋势",
    "价格下调",
    "渠道拓展",
    "健身热潮",
    "性价比高",
    "电商大促",
    "跨境电商增长",
    "社交媒体曝光",
    "季节性需求",
  ];
  
  const shuffled = [...allReasons].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, Math.floor(Math.random() * 2) + 2);
}

function getRegionFromOrders(productId: string, orders: TradeOrder[]): string {
  const regionCounts: Record<string, number> = {};
  
  for (const order of orders) {
    const region = order.shippingAddress.split(",")[0] || "其他";
    for (const item of order.items) {
      if (item.productId === productId) {
        regionCounts[region] = (regionCounts[region] || 0) + item.quantity;
      }
    }
  }
  
  let maxRegion = "其他";
  let maxCount = 0;
  
  for (const [region, count] of Object.entries(regionCounts)) {
    if (count > maxCount) {
      maxCount = count;
      maxRegion = region;
    }
  }
  
  return maxRegion;
}

function calculateHealthScore(products: Product[]): number {
  if (products.length === 0) return 0;
  
  let totalScore = 0;
  
  for (const product of products) {
    switch (product.status) {
      case "healthy":
        totalScore += 100;
        break;
      case "low_stock":
        totalScore += 50;
        break;
      case "overstock":
        totalScore += 30;
        break;
      case "out_of_stock":
        totalScore += 0;
        break;
    }
  }
  
  return Math.round(totalScore / products.length);
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || "all";

    const [products, suppliers, orders] = await Promise.all([
      tradeDataManager.getProducts(),
      tradeDataManager.getSuppliers(),
      tradeDataManager.getOrders(),
    ]);

    const mappedProducts: Product[] = products.map((product) => {
      const salesInfo = calculateSalesVelocity(product, orders);
      const status = getProductStatus(product.stock, Math.floor(product.stock * 0.2), Math.floor(product.stock * 2));
      const daysOfStock = calculateDaysOfStock(product.stock, salesInfo.velocity);
      const prediction = calculatePredictedSales(salesInfo.velocity, salesInfo.monthlySold);
      
      const supplierNames = suppliers
        .filter((s) => (s.products || []).includes(product.id))
        .map((s) => s.name);

      return {
        id: product.id,
        name: product.name,
        sku: product.sku,
        category: product.category,
        stock: product.stock,
        minStock: Math.floor(product.stock * 0.2),
        maxStock: Math.floor(product.stock * 2),
        salesVelocity: salesInfo.velocity,
        daysOfStock,
        status,
        predictedSales: prediction.predicted,
        confidence: prediction.confidence,
        price: product.price,
        cost: product.cost,
        totalSold: salesInfo.totalSold,
        monthlySold: salesInfo.monthlySold,
        supplierNames,
      };
    });

    const mappedSuppliers: Supplier[] = suppliers.map((supplier) => {
      const stats = getSupplierStats(supplier, products, orders);
      return {
        id: supplier.id,
        name: supplier.name,
        category: supplier.category || "其他",
        products: stats.productNames,
        rating: mapSupplierRating(supplier.rating),
        leadTime: supplier.avgLeadTime || 7,
        onTimeRate: supplier.fulfillmentRate || 95,
        qualityRate: 95,
        status: supplier.status === "active" ? "active" : "inactive",
        country: supplier.country || "中国",
        orderCount: stats.orderCount,
        totalSupply: stats.totalSupply,
      };
    });

    const alerts: Alert[] = mappedProducts
      .filter((p) => p.status !== "healthy")
      .map((product) => {
        let type: string;
        let message: string;
        let urgency: string;
        let recommendedOrder: number | undefined;
        let excessStock: number | undefined;
        let orderCount: number | undefined;

        const pendingOrders = orders.filter((o) => o.status !== "delivered" && o.status !== "cancelled");
        const pendingQty = pendingOrders.reduce((sum, order) => {
          return sum + order.items.filter((i) => i.productId === product.id).reduce((s, i) => s + i.quantity, 0);
        }, 0);

        orderCount = pendingQty > 0 ? pendingOrders.length : undefined;

        if (product.status === "out_of_stock") {
          type = "out_of_stock";
          message = "已断货，请立即补货";
          urgency = "critical";
          recommendedOrder = Math.max(product.predictedSales, pendingQty + 100);
        } else if (product.status === "low_stock") {
          type = "low_stock";
          message = "库存低于安全水位，建议补货";
          urgency = "high";
          recommendedOrder = Math.max(product.predictedSales - product.stock, 100);
        } else {
          type = "overstock";
          message = "库存积压严重，建议促销清仓";
          urgency = "medium";
          excessStock = product.stock - product.maxStock;
        }

        return {
          id: `alert-${product.id}`,
          type,
          productName: product.name,
          message,
          currentStock: product.stock,
          recommendedOrder,
          excessStock,
          urgency,
          createdAt: new Date().toISOString(),
          orderCount,
        };
      });

    const sortedProducts = [...mappedProducts].sort((a, b) => b.monthlySold - a.monthlySold);
    const hotProducts: HotProduct[] = sortedProducts.slice(0, 5).map((product) => {
      const growthRate = product.totalSold > 0 ? ((product.monthlySold * 12) / product.totalSold - 1) * 100 : 20;
      const region = getRegionFromOrders(product.id, orders);
      
      return {
        id: product.id,
        name: product.name,
        currentSales: product.monthlySold,
        predictedSales: product.predictedSales,
        growthRate: Math.round(growthRate * 10) / 10,
        potential: product.monthlySold > 100 ? "high" : "medium",
        reasons: generateHotProductReasons(product.name),
        category: product.category,
        region,
      };
    });

    const purchaseRecommendations: PurchaseRecommendation[] = alerts
      .filter((a) => a.recommendedOrder && (a.type === "low_stock" || a.type === "out_of_stock"))
      .map((alert, index) => {
        const product = mappedProducts.find((p) => p.name === alert.productName);
        const supplier = mappedSuppliers.find((s) => s.products.includes(alert.productName));
        
        return {
          id: `pr-${index}`,
          productName: alert.productName,
          currentStock: alert.currentStock || 0,
          recommendedOrder: alert.recommendedOrder || 100,
          estimatedCost: (alert.recommendedOrder || 100) * (product?.cost || 0),
          urgency: alert.urgency,
          supplier: supplier?.name || "未指定",
          leadTime: supplier?.leadTime || 7,
        };
      });

    const healthScore = calculateHealthScore(mappedProducts);

    const inventoryOverview: InventoryOverview = {
      healthScore,
      totalSku: mappedProducts.length,
      lowStockCount: mappedProducts.filter((p) => p.status === "low_stock").length,
      overstockCount: mappedProducts.filter((p) => p.status === "overstock").length,
      outOfStockCount: mappedProducts.filter((p) => p.status === "out_of_stock").length,
    };

    const stats: Stats = {
      totalProducts: mappedProducts.length,
      healthyProducts: mappedProducts.filter((p) => p.status === "healthy").length,
      alertProducts: alerts.length,
      totalSuppliers: mappedSuppliers.length,
      avgLeadTime: Math.round(mappedSuppliers.reduce((sum, s) => sum + s.leadTime, 0) / Math.max(mappedSuppliers.length, 1)),
      avgFillRate: Math.round(mappedSuppliers.reduce((sum, s) => sum + s.onTimeRate, 0) / Math.max(mappedSuppliers.length, 1)),
    };

    const data = {
      inventoryOverview,
      products: mappedProducts,
      alerts,
      hotProducts,
      suppliers: mappedSuppliers,
      purchaseRecommendations,
      stats,
    };

    if (type === "inventory") {
      return NextResponse.json({
        success: true,
        data: {
          overview: data.inventoryOverview,
          products: data.products,
          alerts: data.alerts,
        },
      });
    }
    if (type === "predictions") {
      return NextResponse.json({ success: true, data: data.hotProducts });
    }
    if (type === "suppliers") {
      return NextResponse.json({ success: true, data: data.suppliers });
    }
    if (type === "recommendations") {
      return NextResponse.json({ success: true, data: data.purchaseRecommendations });
    }
    if (type === "stats") {
      return NextResponse.json({ success: true, data: data.stats });
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("[Trade SupplyChain API] GET error:", error);
    return NextResponse.json({ success: false, error: "获取数据失败" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action, data } = body;

    if (action === "analyze") {
      const [products, suppliers, orders] = await Promise.all([
        tradeDataManager.getProducts(),
        tradeDataManager.getSuppliers(),
        tradeDataManager.getOrders(),
      ]);

      const mappedProducts: Product[] = products.map((product) => {
        const salesInfo = calculateSalesVelocity(product, orders);
        const status = getProductStatus(product.stock, Math.floor(product.stock * 0.2), Math.floor(product.stock * 2));
        return {
          id: product.id,
          name: product.name,
          stock: product.stock,
          status,
          monthlySold: salesInfo.monthlySold,
          supplierNames: suppliers.filter((s) => (s.products || []).includes(product.id)).map((s) => s.name),
        } as Product;
      });

      const alerts = mappedProducts.filter((p) => p.status !== "healthy");
      const hotProducts = [...mappedProducts].sort((a, b) => b.monthlySold - a.monthlySold).slice(0, 3);

      const context = `
## 外贸业务库存概况
- 健康度：${calculateHealthScore(mappedProducts)}%
- 低库存商品：${mappedProducts.filter((p) => p.status === "low_stock").length}个
- 积压商品：${mappedProducts.filter((p) => p.status === "overstock").length}个
- 断货商品：${mappedProducts.filter((p) => p.status === "out_of_stock").length}个
- 总供应商数：${suppliers.length}家

## 爆品预测
${hotProducts.map((p) => `- ${p.name}：月销量${p.monthlySold}`).join("\n")}

## 库存预警
${alerts.map((a) => `- ${a.name}: ${a.status === "out_of_stock" ? "断货" : a.status === "low_stock" ? "低库存" : "积压"}，库存${a.stock}`).join("\n")}

## 供应商情况
${suppliers.slice(0, 3).map((s) => `- ${s.name}: 评分${mapSupplierRating(s.rating)}，准时率${s.fulfillmentRate || 95}%`).join("\n")}

## 订单数据
- 总订单数：${orders.length}
- 待处理订单：${orders.filter((o) => o.status === "pending" || o.status === "confirmed").length}
`;

      const analysis = await analyzeWithLLM(context);

      return NextResponse.json({
        success: true,
        analysis,
        analyzedAt: new Date().toISOString(),
      });
    }

    if (action === "updateStock") {
      const products = await tradeDataManager.getProducts();
      const { productId, newStock } = data;
      const product = products.find((p: any) => p.id === productId);

      if (product) {
        product.stock = newStock;
      }

      return NextResponse.json({ success: true, product });
    }

    return NextResponse.json({ success: false, error: "未知操作" }, { status: 400 });
  } catch (error) {
    console.error("[Trade SupplyChain API] POST error:", error);
    return NextResponse.json({ success: false, error: "操作失败" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { productId, updates } = body;

    const products = await tradeDataManager.getProducts();
    const productIndex = products.findIndex((p: any) => p.id === productId);

    if (productIndex === -1) {
      return NextResponse.json({ success: false, error: "产品不存在" }, { status: 404 });
    }

    const updatedProduct = { ...products[productIndex], ...updates };
    
    await tradeDataManager.updateProduct(productId, {
      stock: updatedProduct.stock,
    });

    return NextResponse.json({ success: true, product: updatedProduct });
  } catch (error) {
    console.error("[Trade SupplyChain API] PUT error:", error);
    return NextResponse.json({ success: false, error: "更新失败" }, { status: 500 });
  }
}