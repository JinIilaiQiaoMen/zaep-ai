import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { LLMClient, Config } from "@/lib/coze-compat";
import { collectStreamContent, extractContentFromChunk, isInvalidResult } from "@/lib/llm-utils";
import {
  createS3ObjectStorageFromEnv,
  createDefaultStorageObjectRepository,
  S3ObjectNotFoundError,
  type S3ObjectStorage,
} from "@/lib/storage";

// 供应链数据的对象存储定位信息（对象 key 由服务端生成，业务文件名仅作为元数据）
const SUPPLY_CHAIN_PREFIX = "marketing/supply-chain";
const SUPPLY_CHAIN_FILE_NAME = "supply_chain.json";
const SUPPLY_CHAIN_REF_TYPE = "marketing-data";
const SUPPLY_CHAIN_REF_ID = "supply-chain";

function getStorage(): S3ObjectStorage {
  return createS3ObjectStorageFromEnv();
}

function serializeSupplyChain(data: unknown): Buffer {
  return Buffer.from(JSON.stringify(data, null, 2), "utf8");
}

// 读取最新供应链数据：对象不存在回退 null；其他失败抛错
async function readSupplyChainData(): Promise<any | null> {
  const storage = getStorage();
  const repository = createDefaultStorageObjectRepository();
  if (!repository) return null;
  const records = await repository.findByBusinessRef(SUPPLY_CHAIN_REF_TYPE, SUPPLY_CHAIN_REF_ID);
  if (records.length === 0) return null;
  const latest = records[records.length - 1];
  try {
    const body = await storage.getObject(latest.key);
    return JSON.parse(body.body.toString("utf8"));
  } catch (error) {
    if (error instanceof S3ObjectNotFoundError) return null;
    throw error;
  }
}

// 上传供应链数据到 S3 并写 storage_objects（失败抛错）
async function saveSupplyChainData(data: any): Promise<void> {
  const storage = getStorage();
  await storage.uploadObject({
    data: serializeSupplyChain(data),
    originalName: SUPPLY_CHAIN_FILE_NAME,
    contentType: "application/json",
    prefix: SUPPLY_CHAIN_PREFIX,
    refType: SUPPLY_CHAIN_REF_TYPE,
    refId: SUPPLY_CHAIN_REF_ID,
  });
}

// 获取默认数据
function getDefaultData() {
  return {
    // 库存概览
    inventoryOverview: {
      healthScore: 89,
      totalSku: 1256,
      lowStockCount: 5,
      overstockCount: 3,
      outOfStockCount: 2,
    },
    // 产品列表
    products: [
      {
        id: "p1",
        name: "智能手表Pro",
        sku: "SW-PRO-001",
        category: "电子产品",
        stock: 1200,
        minStock: 200,
        maxStock: 2000,
        salesVelocity: 45,
        daysOfStock: 27,
        status: "healthy",
        predictedSales: 1350,
        confidence: 92,
      },
      {
        id: "p2",
        name: "无线耳机Max",
        sku: "WE-MAX-001",
        category: "电子产品",
        stock: 850,
        minStock: 150,
        maxStock: 1500,
        salesVelocity: 38,
        daysOfStock: 22,
        status: "healthy",
        predictedSales: 1140,
        confidence: 88,
      },
      {
        id: "p3",
        name: "智能音箱Mini",
        sku: "SS-MIN-001",
        category: "电子产品",
        stock: 180,
        minStock: 200,
        maxStock: 1000,
        salesVelocity: 32,
        daysOfStock: 6,
        status: "low_stock",
        predictedSales: 960,
        confidence: 85,
      },
      {
        id: "p4",
        name: "便携充电宝",
        sku: "PB-001",
        category: "配件",
        stock: 2800,
        minStock: 300,
        maxStock: 1500,
        salesVelocity: 25,
        daysOfStock: 112,
        status: "overstock",
        predictedSales: 750,
        confidence: 78,
      },
      {
        id: "p5",
        name: "蓝牙键盘",
        sku: "BK-001",
        category: "配件",
        stock: 0,
        minStock: 100,
        maxStock: 500,
        salesVelocity: 18,
        daysOfStock: 0,
        status: "out_of_stock",
        predictedSales: 540,
        confidence: 82,
      },
      {
        id: "p6",
        name: "运动手环",
        sku: "SB-001",
        category: "电子产品",
        stock: 520,
        minStock: 100,
        maxStock: 800,
        salesVelocity: 22,
        daysOfStock: 24,
        status: "healthy",
        predictedSales: 660,
        confidence: 86,
      },
    ],
    // 库存预警
    alerts: [
      {
        id: "a1",
        type: "low_stock",
        productName: "智能音箱Mini",
        message: "库存低于安全水位，建议补货",
        currentStock: 180,
        recommendedOrder: 500,
        urgency: "high",
        createdAt: new Date().toISOString(),
      },
      {
        id: "a2",
        type: "overstock",
        productName: "便携充电宝",
        message: "库存积压严重，建议促销清仓",
        currentStock: 2800,
        excessStock: 1300,
        urgency: "medium",
        createdAt: new Date().toISOString(),
      },
      {
        id: "a3",
        type: "out_of_stock",
        productName: "蓝牙键盘",
        message: "已断货，请立即补货",
        urgency: "critical",
        createdAt: new Date().toISOString(),
      },
    ],
    // 爆品预测
    hotProducts: [
      {
        id: "h1",
        name: "智能手表Pro",
        currentSales: 1200,
        predictedSales: 1350,
        growthRate: 12.5,
        potential: "high",
        reasons: ["节日促销临近", "市场热度上升", "竞品缺货"],
      },
      {
        id: "h2",
        name: "无线耳机Max",
        currentSales: 850,
        predictedSales: 1140,
        growthRate: 34.1,
        potential: "high",
        reasons: ["新品上市", "口碑发酵", "价格优势"],
      },
      {
        id: "h3",
        name: "智能音箱Mini",
        currentSales: 680,
        predictedSales: 960,
        growthRate: 41.2,
        potential: "high",
        reasons: ["智能家居趋势", "价格下调", "渠道拓展"],
      },
      {
        id: "h4",
        name: "运动手环",
        currentSales: 520,
        predictedSales: 660,
        growthRate: 26.9,
        potential: "medium",
        reasons: ["健身热潮", "性价比高"],
      },
    ],
    // 供应商列表
    suppliers: [
      {
        id: "s1",
        name: "深圳电子科技有限公司",
        category: "电子产品",
        products: ["智能手表Pro", "无线耳机Max"],
        rating: 4.8,
        leadTime: 7,
        onTimeRate: 96,
        qualityRate: 98,
        status: "active",
      },
      {
        id: "s2",
        name: "东莞配件制造厂",
        category: "配件",
        products: ["便携充电宝", "蓝牙键盘"],
        rating: 4.5,
        leadTime: 10,
        onTimeRate: 92,
        qualityRate: 95,
        status: "active",
      },
      {
        id: "s3",
        name: "广州智能设备公司",
        category: "电子产品",
        products: ["智能音箱Mini", "运动手环"],
        rating: 4.6,
        leadTime: 5,
        onTimeRate: 94,
        qualityRate: 97,
        status: "active",
      },
    ],
    // 采购建议
    purchaseRecommendations: [
      {
        id: "pr1",
        productName: "智能音箱Mini",
        currentStock: 180,
        recommendedOrder: 500,
        estimatedCost: 75000,
        urgency: "high",
        supplier: "广州智能设备公司",
        leadTime: 5,
      },
      {
        id: "pr2",
        productName: "蓝牙键盘",
        currentStock: 0,
        recommendedOrder: 300,
        estimatedCost: 45000,
        urgency: "critical",
        supplier: "东莞配件制造厂",
        leadTime: 10,
      },
    ],
    // 统计数据
    stats: {
      totalProducts: 1256,
      healthyProducts: 1246,
      alertProducts: 10,
      totalSuppliers: 23,
      avgLeadTime: 7.2,
      avgFillRate: 96.5,
    },
  };
}

// 调用LLM进行AI分析
async function analyzeWithLLM(context: string): Promise<string> {
  const config = new Config();
  const client = new LLMClient(config);

  const prompt = `你是一位供应链管理专家，请分析以下数据并给出建议：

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
    
    // 如果结果无效，尝试使用invoke方法
    if (isInvalidResult(result)) {
// // console.log("[SupplyChain] Stream result invalid, trying invoke...");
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

/**
 * 读取供应链数据；S3 未配置或读取失败时返回 null，由调用方回退到 getDefaultData()。
 * 避免对象存储不可用时整个接口 500。
 */
async function safeReadSupplyChainData() {
  try {
    return await readSupplyChainData();
  } catch (e) {
    console.error("[SupplyChain API] 读取失败，回退默认数据:", e);
    return null;
  }
}

/** 保存供应链数据；S3 未配置时记录日志但不阻断读/更新流程。 */
async function safeSaveSupplyChainData(data: any) {
  try {
    await saveSupplyChainData(data);
  } catch (e) {
    console.error("[SupplyChain API] 保存失败（已忽略）:", e);
  }
}

// GET: 获取供应链数据
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || "all";

    let data = await safeReadSupplyChainData();
    if (!data) {
      data = getDefaultData();
      await safeSaveSupplyChainData(data);
    }

    // 根据类型返回不同数据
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
    console.error("[SupplyChain API] GET error:", error);
    return NextResponse.json({ success: false, error: "获取数据失败" }, { status: 500 });
  }
}

// POST: AI分析或更新数据
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action, data } = body;

    if (action === "analyze") {
      // AI分析
      const supplyData = (await safeReadSupplyChainData()) || getDefaultData();
      const context = `
## 库存概况
- 健康度：${supplyData.inventoryOverview.healthScore}%
- 低库存商品：${supplyData.inventoryOverview.lowStockCount}个
- 积压商品：${supplyData.inventoryOverview.overstockCount}个
- 断货商品：${supplyData.inventoryOverview.outOfStockCount}个

## 爆品预测
${supplyData.hotProducts
  .slice(0, 3)
  .map((p: any) => `- ${p.name}：预测销量${p.predictedSales}，增长${p.growthRate}%`)
  .join("\n")}

## 库存预警
${supplyData.alerts.map((a: any) => `- ${a.message}`).join("\n")}
`;

      const analysis = await analyzeWithLLM(context);

      return NextResponse.json({
        success: true,
        analysis,
        analyzedAt: new Date().toISOString(),
      });
    }

    if (action === "updateStock") {
      // 更新库存
      const { productId, newStock } = data;
      const supplyData = (await safeReadSupplyChainData()) || getDefaultData();
      const product = supplyData.products.find((p: any) => p.id === productId);

      if (product) {
        product.stock = newStock;
        product.daysOfStock = Math.floor(newStock / product.salesVelocity);
        product.status =
          newStock === 0
            ? "out_of_stock"
            : newStock < product.minStock
            ? "low_stock"
            : newStock > product.maxStock
            ? "overstock"
            : "healthy";
        await safeSaveSupplyChainData(supplyData);
      }

      return NextResponse.json({ success: true, product });
    }

    return NextResponse.json({ success: false, error: "未知操作" }, { status: 400 });
  } catch (error) {
    console.error("[SupplyChain API] POST error:", error);
    return NextResponse.json({ success: false, error: "操作失败" }, { status: 500 });
  }
}

// PUT: 更新产品信息
export async function PUT(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { productId, updates } = body;

    const data = (await safeReadSupplyChainData()) || getDefaultData();
    const productIndex = data.products.findIndex((p: any) => p.id === productId);

    if (productIndex === -1) {
      return NextResponse.json({ success: false, error: "产品不存在" }, { status: 404 });
    }

    data.products[productIndex] = { ...data.products[productIndex], ...updates };
    await safeSaveSupplyChainData(data);

    return NextResponse.json({ success: true, product: data.products[productIndex] });
  } catch (error) {
    console.error("[SupplyChain API] PUT error:", error);
    return NextResponse.json({ success: false, error: "更新失败" }, { status: 500 });
  }
}
