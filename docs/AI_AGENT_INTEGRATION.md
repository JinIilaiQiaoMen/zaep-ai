[文档有误]

# ZAEP AI Agent 集成方案

## 一、设计理念

### 1.1 核心原则

```
┌─────────────────────────────────────────────────────────────────┐
│                    AI Agent 设计原则                            │
│                                                                 │
│  1. 工具化原则                                                  │
│     • 所有业务能力都封装为可调用的工具                          │
│     • 工具定义标准化，支持动态注册                              │
│     • Agent通过工具调用实现业务操作                            │
│                                                                 │
│  2. 领域隔离原则                                                │
│     • 按业务域划分Agent角色                                     │
│     • 每个Agent专注特定领域                                     │
│     • 通过编排器实现跨域协作                                    │
│                                                                 │
│  3. 多租户安全原则                                              │
│     • 所有工具调用自动注入租户上下文                            │
│     • 数据隔离由工具层保证                                      │
│     • 权限校验贯穿调用链                                        │
└─────────────────────────────────────────────────────────────────┘
```

### 1.2 架构概览

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           AI Agent 架构总览                                  │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                        用户交互层                                    │   │
│  │   ┌───────────┐  ┌───────────┐  ┌───────────┐  ┌───────────┐      │   │
│  │   │ 智能体    │  │  CEO      │  │  移动端   │  │  API      │      │   │
│  │   │ 控制台    │  │  仪表盘   │  │  APP      │  │  开放平台 │      │   │
│  │   └─────┬─────┘  └─────┬─────┘  └─────┬─────┘  └─────┬─────┘      │   │
│  └─────────┴──────────────┴──────────────┴──────────────┴────────────┘   │
│                              │                                              │
│                              ▼                                              │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                     Agent 编排层 (Orchestrator)                      │   │
│  │   ┌─────────────────────────────────────────────────────────────┐   │   │
│  │   │  • 意图识别    • 上下文管理    • 多Agent调度    • 结果聚合   │   │   │
│  │   └─────────────────────────────────────────────────────────────┘   │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                              │                                              │
│                              ▼                                              │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                      Agent 角色层                                    │   │
│  │   ┌───────────┐  ┌───────────┐  ┌───────────┐  ┌───────────┐      │   │
│  │   │  CEO      │  │  销售     │  │  采购     │  │  仓储     │      │   │
│  │   │  Agent    │  │  Agent    │  │  Agent    │  │  Agent    │      │   │
│  │   │ 战略决策  │  │ 订单管理  │  │ 采购审批  │  │ 库存预警  │      │   │
│  │   └───────────┘  └───────────┘  └───────────┘  └───────────┘      │   │
│  │   ┌───────────┐  ┌───────────┐  ┌───────────┐  ┌───────────┐      │   │
│  │   │  财务     │  │  客服     │  │  营销     │  │  数据     │      │   │
│  │   │  Agent    │  │  Agent    │  │  Agent    │  │  Agent    │      │   │
│  │   │ 利润核算  │  │ 自动回复  │  │ 内容生成  │  │ 报表分析  │      │   │
│  │   └───────────┘  └───────────┘  └───────────┘  └───────────┘      │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                              │                                              │
│                              ▼                                              │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                     工具注册中心 (Tool Registry)                     │   │
│  │   ┌─────────────────────────────────────────────────────────────┐   │   │
│  │   │                    工具分类管理                              │   │   │
│  │   │  • 订单工具    • 库存工具    • 采购工具    • 财务工具       │   │   │
│  │   │  • 商品工具    • 广告工具    • 平台工具    • 数据工具       │   │   │
│  │   └─────────────────────────────────────────────────────────────┘   │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                              │                                              │
│                              ▼                                              │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │                      服务调用层                                      │   │
│  │   ┌───────────┐  ┌───────────┐  ┌───────────┐  ┌───────────┐      │   │
│  │   │ Go微服务  │  │ Node.js   │  │ 第三方    │  │ 数据库    │      │   │
│  │   │ (ERP)     │  │ (现有)    │  │ 平台API   │  │ 直接访问  │      │   │
│  │   └───────────┘  └───────────┘  └───────────┘  └───────────┘      │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 二、工具注册中心设计

### 2.1 工具定义规范

```typescript
// src/lib/agent-tools/types.ts

/**
 * 工具定义接口
 */
interface ToolDefinition {
  // 基本信息
  id: string;                    // 工具唯一标识
  name: string;                  // 工具名称 (Agent调用时使用)
  description: string;           // 工具描述 (LLM用于理解工具用途)
  category: ToolCategory;        // 工具分类
  version: string;               // 版本号
  
  // 参数定义
  parameters: JSONSchema;        // 参数JSON Schema
  
  // 执行配置
  executor: ExecutorConfig;      // 执行器配置
  
  // 权限控制
  permissions: Permission[];     // 所需权限
  
  // 元数据
  metadata?: {
    author?: string;
    tags?: string[];
    examples?: ToolExample[];
  };
}

/**
 * 工具分类
 */
enum ToolCategory {
  // ERP核心
  ORDER = 'erp.order',           // 订单管理
  PURCHASE = 'erp.purchase',     // 采购管理
  WAREHOUSE = 'erp.warehouse',   // 仓储管理
  FINANCE = 'erp.finance',       // 财务管理
  PRODUCT = 'erp.product',       // 商品管理
  ADVERTISEMENT = 'erp.ad',      // 广告管理
  
  // 平台对接
  XIAOHONGSHU = 'platform.xiaohongshu',
  AMAZON = 'platform.amazon',
  TIKTOK = 'platform.tiktok',
  
  // AI能力
  KNOWLEDGE = 'ai.knowledge',    // 知识库
  WORKFLOW = 'ai.workflow',      // 工作流
  
  // 系统功能
  TENANT = 'system.tenant',      // 租户管理
  USER = 'system.user',          // 用户管理
  REPORT = 'system.report',      // 报表分析
}

/**
 * 执行器配置
 */
interface ExecutorConfig {
  type: 'http' | 'grpc' | 'function' | 'workflow';
  
  // HTTP配置
  http?: {
    url: string;                 // API地址
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    headers?: Record<string, string>;
    timeout?: number;
  };
  
  // gRPC配置
  grpc?: {
    service: string;
    method: string;
    endpoint: string;
  };
  
  // 函数配置
  function?: {
    handler: string;             // 函数名称
    module: string;              // 模块路径
  };
  
  // 工作流配置
  workflow?: {
    workflowId: string;
    inputMapping?: Record<string, string>;
  };
}

/**
 * 权限定义
 */
interface Permission {
  resource: string;              // 资源标识
  action: 'read' | 'write' | 'delete' | 'admin';
  scope?: 'own' | 'department' | 'company' | 'all';
}
```

### 2.2 完整工具注册表

```typescript
// src/lib/agent-tools/registry.ts

import { ToolDefinition, ToolCategory } from './types';

/**
 * ERP核心工具集
 */
export const erpTools: ToolDefinition[] = [
  // ==================== 订单工具 ====================
  {
    id: 'tool.order.create',
    name: 'create_order',
    description: '创建销售订单，支持指定客户、商品、数量、仓库等信息',
    category: ToolCategory.ORDER,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        customer_id: {
          type: 'string',
          description: '客户ID',
        },
        items: {
          type: 'array',
          description: '订单商品列表',
          items: {
            type: 'object',
            properties: {
              sku_id: { type: 'string', description: 'SKU ID' },
              quantity: { type: 'number', description: '数量' },
              unit_price: { type: 'number', description: '单价(可选)' },
            },
            required: ['sku_id', 'quantity'],
          },
        },
        warehouse_id: {
          type: 'string',
          description: '发货仓库ID',
        },
        remark: {
          type: 'string',
          description: '订单备注',
        },
      },
      required: ['customer_id', 'items'],
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/erp/order/create',
        method: 'POST',
        timeout: 30000,
      },
    },
    
    permissions: [
      { resource: 'order', action: 'write', scope: 'department' },
    ],
    
    metadata: {
      tags: ['订单', '销售'],
      examples: [
        {
          input: {
            customer_id: 'cust_001',
            items: [
              { sku_id: 'sku_001', quantity: 10 },
              { sku_id: 'sku_002', quantity: 5 },
            ],
            warehouse_id: 'wh_001',
          },
          output: {
            order_id: 'ord_12345',
            order_no: 'SO20240101001',
          },
        },
      ],
    },
  },
  
  {
    id: 'tool.order.query',
    name: 'query_order',
    description: '查询订单列表或详情，支持按状态、客户、时间等条件筛选',
    category: ToolCategory.ORDER,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        order_id: { type: 'string', description: '订单ID(查询详情时使用)' },
        order_no: { type: 'string', description: '订单编号' },
        status: {
          type: 'string',
          enum: ['pending', 'approved', 'shipped', 'completed', 'cancelled'],
          description: '订单状态',
        },
        customer_id: { type: 'string', description: '客户ID' },
        date_from: { type: 'string', format: 'date', description: '开始日期' },
        date_to: { type: 'string', format: 'date', description: '结束日期' },
        page: { type: 'number', default: 1 },
        page_size: { type: 'number', default: 20 },
      },
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/erp/order/list',
        method: 'GET',
      },
    },
    
    permissions: [
      { resource: 'order', action: 'read', scope: 'department' },
    ],
  },
  
  {
    id: 'tool.order.sync_platform',
    name: 'sync_platform_order',
    description: '从电商平台同步订单(亚马逊/TikTok/小红书)',
    category: ToolCategory.ORDER,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        platform: {
          type: 'string',
          enum: ['amazon', 'tiktok', 'xiaohongshu'],
          description: '电商平台',
        },
        shop_id: { type: 'string', description: '店铺ID' },
        sync_type: {
          type: 'string',
          enum: ['incremental', 'full'],
          default: 'incremental',
          description: '同步类型',
        },
        date_from: { type: 'string', format: 'date-time' },
        date_to: { type: 'string', format: 'date-time' },
      },
      required: ['platform', 'shop_id'],
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/erp/order/sync',
        method: 'POST',
        timeout: 60000,
      },
    },
    
    permissions: [
      { resource: 'order', action: 'write', scope: 'department' },
      { resource: 'platform', action: 'read', scope: 'department' },
    ],
  },
  
  // ==================== 库存工具 ====================
  {
    id: 'tool.warehouse.query_inventory',
    name: 'query_inventory',
    description: '查询库存信息，支持按SKU、仓库、批次等条件查询',
    category: ToolCategory.WAREHOUSE,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        sku_id: { type: 'string', description: 'SKU ID' },
        sku_code: { type: 'string', description: 'SKU编码' },
        warehouse_id: { type: 'string', description: '仓库ID' },
        low_stock: { type: 'boolean', description: '只查询低库存商品' },
        page: { type: 'number', default: 1 },
        page_size: { type: 'number', default: 20 },
      },
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/erp/warehouse/inventory',
        method: 'GET',
      },
    },
    
    permissions: [
      { resource: 'warehouse', action: 'read', scope: 'department' },
    ],
  },
  
  {
    id: 'tool.warehouse.adjust_inventory',
    name: 'adjust_inventory',
    description: '调整库存数量(入库/出库/盘点调整)',
    category: ToolCategory.WAREHOUSE,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        sku_id: { type: 'string', description: 'SKU ID' },
        warehouse_id: { type: 'string', description: '仓库ID' },
        quantity: { type: 'number', description: '调整数量(正数为入库，负数为出库)' },
        reason: {
          type: 'string',
          enum: ['purchase_in', 'sale_out', 'adjustment', 'return_in', 'loss'],
          description: '调整原因',
        },
        remark: { type: 'string', description: '备注' },
      },
      required: ['sku_id', 'warehouse_id', 'quantity', 'reason'],
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/erp/warehouse/adjust',
        method: 'POST',
      },
    },
    
    permissions: [
      { resource: 'warehouse', action: 'write', scope: 'department' },
    ],
  },
  
  {
    id: 'tool.warehouse.set_alert',
    name: 'set_inventory_alert',
    description: '设置库存预警阈值，当库存低于阈值时自动告警',
    category: ToolCategory.WAREHOUSE,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        sku_id: { type: 'string', description: 'SKU ID' },
        warehouse_id: { type: 'string', description: '仓库ID' },
        threshold: { type: 'number', description: '预警阈值' },
        notify_type: {
          type: 'array',
          items: { type: 'string', enum: ['email', 'sms', 'wechat'] },
          description: '通知方式',
        },
      },
      required: ['sku_id', 'threshold'],
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/erp/warehouse/alert',
        method: 'POST',
      },
    },
    
    permissions: [
      { resource: 'warehouse', action: 'write', scope: 'department' },
    ],
  },
  
  // ==================== 采购工具 ====================
  {
    id: 'tool.purchase.create',
    name: 'create_purchase_order',
    description: '创建采购订单',
    category: ToolCategory.PURCHASE,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        supplier_id: { type: 'string', description: '供应商ID' },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              sku_id: { type: 'string' },
              quantity: { type: 'number' },
              unit_price: { type: 'number' },
            },
            required: ['sku_id', 'quantity'],
          },
        },
        expected_date: { type: 'string', format: 'date', description: '期望到货日期' },
        remark: { type: 'string' },
      },
      required: ['supplier_id', 'items'],
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/erp/purchase/create',
        method: 'POST',
      },
    },
    
    permissions: [
      { resource: 'purchase', action: 'write', scope: 'department' },
    ],
  },
  
  {
    id: 'tool.purchase.approve',
    name: 'approve_purchase',
    description: '审批采购订单',
    category: ToolCategory.PURCHASE,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        purchase_id: { type: 'string', description: '采购订单ID' },
        action: {
          type: 'string',
          enum: ['approve', 'reject'],
          description: '审批动作',
        },
        comment: { type: 'string', description: '审批意见' },
      },
      required: ['purchase_id', 'action'],
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/erp/purchase/approve',
        method: 'POST',
      },
    },
    
    permissions: [
      { resource: 'purchase', action: 'admin', scope: 'department' },
    ],
  },
  
  {
    id: 'tool.purchase.restock_suggest',
    name: 'get_restock_suggestion',
    description: '获取智能补货建议，基于销售预测和库存水平',
    category: ToolCategory.PURCHASE,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        warehouse_id: { type: 'string', description: '仓库ID(可选)' },
        category_id: { type: 'string', description: '商品分类ID(可选)' },
        days_ahead: { type: 'number', default: 30, description: '预测天数' },
      },
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/erp/purchase/restock-suggest',
        method: 'GET',
      },
    },
    
    permissions: [
      { resource: 'purchase', action: 'read', scope: 'department' },
    ],
  },
  
  // ==================== 财务工具 ====================
  {
    id: 'tool.finance.calculate_profit',
    name: 'calculate_profit',
    description: '计算利润，支持按订单、商品、时间维度计算',
    category: ToolCategory.FINANCE,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        dimension: {
          type: 'string',
          enum: ['order', 'product', 'customer', 'time'],
          description: '计算维度',
        },
        order_id: { type: 'string' },
        product_id: { type: 'string' },
        customer_id: { type: 'string' },
        date_from: { type: 'string', format: 'date' },
        date_to: { type: 'string', format: 'date' },
      },
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/erp/finance/profit',
        method: 'GET',
      },
    },
    
    permissions: [
      { resource: 'finance', action: 'read', scope: 'department' },
    ],
  },
  
  {
    id: 'tool.finance.reconcile',
    name: 'reconcile_account',
    description: '财务对账，核对应收应付账款',
    category: ToolCategory.FINANCE,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        account_type: {
          type: 'string',
          enum: ['receivable', 'payable', 'all'],
          description: '账户类型',
        },
        period: { type: 'string', description: '对账期间(如2024-01)' },
        customer_id: { type: 'string' },
        supplier_id: { type: 'string' },
      },
      required: ['account_type', 'period'],
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/erp/finance/reconcile',
        method: 'POST',
      },
    },
    
    permissions: [
      { resource: 'finance', action: 'write', scope: 'department' },
    ],
  },
  
  {
    id: 'tool.finance.generate_report',
    name: 'generate_finance_report',
    description: '生成财务报表(利润表/资产负债表/现金流量表)',
    category: ToolCategory.FINANCE,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        report_type: {
          type: 'string',
          enum: ['profit', 'balance', 'cashflow', 'sales'],
          description: '报表类型',
        },
        period: { type: 'string', description: '报表期间' },
        format: {
          type: 'string',
          enum: ['json', 'excel', 'pdf'],
          default: 'json',
          description: '输出格式',
        },
      },
      required: ['report_type', 'period'],
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/erp/finance/report',
        method: 'POST',
        timeout: 60000,
      },
    },
    
    permissions: [
      { resource: 'finance', action: 'read', scope: 'department' },
    ],
  },
  
  // ==================== 商品工具 ====================
  {
    id: 'tool.product.query',
    name: 'query_product',
    description: '查询商品信息，支持多平台商品映射',
    category: ToolCategory.PRODUCT,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        product_id: { type: 'string' },
        sku_id: { type: 'string' },
        sku_code: { type: 'string' },
        name: { type: 'string', description: '商品名称(模糊搜索)' },
        category_id: { type: 'string' },
        status: { type: 'string', enum: ['active', 'inactive'] },
        page: { type: 'number', default: 1 },
        page_size: { type: 'number', default: 20 },
      },
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/erp/product/list',
        method: 'GET',
      },
    },
    
    permissions: [
      { resource: 'product', action: 'read', scope: 'department' },
    ],
  },
  
  {
    id: 'tool.product.update_listing',
    name: 'update_platform_listing',
    description: '更新平台商品Listing(价格/库存/状态)',
    category: ToolCategory.PRODUCT,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        platform: {
          type: 'string',
          enum: ['amazon', 'tiktok', 'xiaohongshu'],
        },
        listing_id: { type: 'string', description: '平台Listing ID' },
        updates: {
          type: 'object',
          properties: {
            price: { type: 'number' },
            quantity: { type: 'number' },
            status: { type: 'string', enum: ['active', 'inactive'] },
          },
        },
      },
      required: ['platform', 'listing_id', 'updates'],
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/erp/product/listing/update',
        method: 'PUT',
      },
    },
    
    permissions: [
      { resource: 'product', action: 'write', scope: 'department' },
    ],
  },
  
  // ==================== 广告工具 ====================
  {
    id: 'tool.ad.query_campaign',
    name: 'query_ad_campaign',
    description: '查询广告活动数据',
    category: ToolCategory.ADVERTISEMENT,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        platform: { type: 'string', enum: ['amazon', 'tiktok'] },
        campaign_id: { type: 'string' },
        date_from: { type: 'string', format: 'date' },
        date_to: { type: 'string', format: 'date' },
        metrics: {
          type: 'array',
          items: { type: 'string' },
          description: '指标列表(impressions,clicks,ctr,cpc,spend,roas)',
        },
      },
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/erp/ad/campaign',
        method: 'GET',
      },
    },
    
    permissions: [
      { resource: 'advertisement', action: 'read', scope: 'department' },
    ],
  },
  
  {
    id: 'tool.ad.optimize',
    name: 'optimize_ad_campaign',
    description: 'AI优化广告出价和关键词',
    category: ToolCategory.ADVERTISEMENT,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        platform: { type: 'string', enum: ['amazon', 'tiktok'] },
        campaign_id: { type: 'string' },
        optimize_type: {
          type: 'string',
          enum: ['bidding', 'keywords', 'targeting'],
          description: '优化类型',
        },
        target_metric: {
          type: 'string',
          enum: ['roas', 'ctr', 'cpc', 'acos'],
          description: '目标指标',
        },
      },
      required: ['platform', 'campaign_id', 'optimize_type'],
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/erp/ad/optimize',
        method: 'POST',
        timeout: 120000,
      },
    },
    
    permissions: [
      { resource: 'advertisement', action: 'write', scope: 'department' },
    ],
  },
];

/**
 * 平台对接工具集
 */
export const platformTools: ToolDefinition[] = [
  // ==================== 小红书工具 ====================
  {
    id: 'tool.xiaohongshu.comment_reply',
    name: 'xiaohongshu_comment_reply',
    description: '小红书评论自动回复',
    category: ToolCategory.XIAOHONGSHU,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        note_id: { type: 'string', description: '笔记ID' },
        comment_id: { type: 'string', description: '评论ID' },
        content: { type: 'string', description: '回复内容' },
        use_ai: { type: 'boolean', default: true, description: '使用AI生成回复' },
      },
      required: ['note_id', 'comment_id'],
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/xiaohongshu/comment/reply',
        method: 'POST',
      },
    },
    
    permissions: [
      { resource: 'xiaohongshu', action: 'write', scope: 'department' },
    ],
  },
  
  {
    id: 'tool.xiaohongshu.sync_notes',
    name: 'sync_xiaohongshu_notes',
    description: '同步小红书笔记数据',
    category: ToolCategory.XIAOHONGSHU,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        account_id: { type: 'string', description: '账号ID' },
        sync_type: { type: 'string', enum: ['all', 'new'], default: 'new' },
      },
      required: ['account_id'],
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/xiaohongshu/notes/sync',
        method: 'POST',
        timeout: 60000,
      },
    },
    
    permissions: [
      { resource: 'xiaohongshu', action: 'write', scope: 'department' },
    ],
  },
  
  // ==================== 亚马逊工具 ====================
  {
    id: 'tool.amazon.sync_orders',
    name: 'sync_amazon_orders',
    description: '同步亚马逊订单',
    category: ToolCategory.AMAZON,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        shop_id: { type: 'string', description: '店铺ID' },
        marketplace: { type: 'string', description: '市场(US/UK/DE等)' },
        last_updated_after: { type: 'string', format: 'date-time' },
      },
      required: ['shop_id'],
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/amazon/orders/sync',
        method: 'POST',
        timeout: 60000,
      },
    },
    
    permissions: [
      { resource: 'amazon', action: 'write', scope: 'department' },
    ],
  },
  
  // ==================== TikTok工具 ====================
  {
    id: 'tool.tiktok.sync_products',
    name: 'sync_tiktok_products',
    description: '同步TikTok商品数据',
    category: ToolCategory.TIKTOK,
    version: '1.0.0',
    
    parameters: {
      type: 'object',
      properties: {
        shop_id: { type: 'string', description: '店铺ID' },
      },
      required: ['shop_id'],
    },
    
    executor: {
      type: 'http',
      http: {
        url: '/api/tiktok/products/sync',
        method: 'POST',
        timeout: 60000,
      },
    },
    
    permissions: [
      { resource: 'tiktok', action: 'write', scope: 'department' },
    ],
  },
];

/**
 * 完整工具注册表
 */
export const allTools: ToolDefinition[] = [
  ...erpTools,
  ...platformTools,
];
```

---

## 三、Agent角色定义

### 3.1 Agent角色配置

```typescript
// src/lib/agent-tools/agents.ts

/**
 * Agent角色定义
 */
interface AgentRole {
  id: string;
  name: string;
  description: string;
  
  // Agent能力配置
  capabilities: {
    tools: string[];           // 可用工具ID列表
    workflows: string[];       // 可触发的工作流
    knowledgeBases: string[];  // 可访问的知识库
  };
  
  // 行为配置
  behavior: {
    proactive: boolean;        // 是否主动触发
    autoApprove: string[];     // 自动审批的操作
    notifyOn: string[];        // 触发通知的事件
  };
  
  // 对话配置
  conversation: {
    systemPrompt: string;      // 系统提示词
    examples: ConversationExample[];
  };
}

/**
 * 预定义Agent角色
 */
export const agentRoles: AgentRole[] = [
  // ==================== CEO Agent ====================
  {
    id: 'agent.ceo',
    name: 'CEO智能助手',
    description: '企业战略决策助手，可查看全公司数据，下达战略任务',
    
    capabilities: {
      tools: [
        // 全部工具
        'tool.order.query',
        'tool.warehouse.query_inventory',
        'tool.finance.calculate_profit',
        'tool.finance.generate_report',
        'tool.purchase.approve',
      ],
      workflows: ['workflow.strategic_planning', 'workflow.resource_allocation'],
      knowledgeBases: ['kb.company_strategy', 'kb.market_analysis'],
    },
    
    behavior: {
      proactive: true,
      autoApprove: [],
      notifyOn: ['low_profit', 'high_risk', 'abnormal_data'],
    },
    
    conversation: {
      systemPrompt: `你是企业的CEO智能助手，负责：
1. 分析企业经营数据，提供决策建议
2. 协调各部门工作，优化资源配置
3. 监控关键指标，预警风险
4. 传达战略目标，跟踪执行进度

回答问题时请：
- 从全局角度思考问题
- 提供数据支持和分析依据
- 给出明确的行动建议`,
      examples: [],
    },
  },
  
  // ==================== 销售Agent ====================
  {
    id: 'agent.sales',
    name: '销售智能助手',
    description: '订单管理助手，处理销售订单、客户跟进、业绩分析',
    
    capabilities: {
      tools: [
        'tool.order.create',
        'tool.order.query',
        'tool.order.sync_platform',
        'tool.product.query',
        'tool.finance.calculate_profit',
      ],
      workflows: ['workflow.order_processing', 'workflow.customer_followup'],
      knowledgeBases: ['kb.sales_policy', 'kb.product_info'],
    },
    
    behavior: {
      proactive: true,
      autoApprove: ['create_order'],
      notifyOn: ['new_order', 'order_cancelled', 'payment_received'],
    },
    
    conversation: {
      systemPrompt: `你是销售智能助手，负责：
1. 处理销售订单，跟踪订单状态
2. 同步各平台订单，确保数据一致
3. 分析销售数据，发现增长机会
4. 客户沟通跟进，提升客户满意度`,
      examples: [],
    },
  },
  
  // ==================== 采购Agent ====================
  {
    id: 'agent.purchase',
    name: '采购智能助手',
    description: '采购管理助手，处理采购订单、供应商管理、补货建议',
    
    capabilities: {
      tools: [
        'tool.purchase.create',
        'tool.purchase.approve',
        'tool.purchase.restock_suggest',
        'tool.warehouse.query_inventory',
        'tool.product.query',
      ],
      workflows: ['workflow.purchase_approval', 'workflow.supplier_evaluation'],
      knowledgeBases: ['kb.purchase_policy', 'kb.supplier_info'],
    },
    
    behavior: {
      proactive: true,
      autoApprove: [],
      notifyOn: ['low_stock', 'purchase_approved', 'goods_received'],
    },
    
    conversation: {
      systemPrompt: `你是采购智能助手，负责：
1. 根据库存预警和销售预测生成补货建议
2. 创建和管理采购订单
3. 跟踪采购订单执行情况
4. 供应商评估和沟通`,
      examples: [],
    },
  },
  
  // ==================== 仓储Agent ====================
  {
    id: 'agent.warehouse',
    name: '仓储智能助手',
    description: '仓储管理助手，处理库存管理、出入库、盘点等',
    
    capabilities: {
      tools: [
        'tool.warehouse.query_inventory',
        'tool.warehouse.adjust_inventory',
        'tool.warehouse.set_alert',
        'tool.product.query',
      ],
      workflows: ['workflow.stock_check', 'workflow.inbound', 'workflow.outbound'],
      knowledgeBases: ['kb.warehouse_layout', 'kb.sku_info'],
    },
    
    behavior: {
      proactive: true,
      autoApprove: ['adjust_inventory'],
      notifyOn: ['low_stock', 'overstock', 'stock_check_required'],
    },
    
    conversation: {
      systemPrompt: `你是仓储智能助手，负责：
1. 实时监控库存状态
2. 处理出入库操作
3. 设置库存预警
4. 库存盘点和分析`,
      examples: [],
    },
  },
  
  // ==================== 财务Agent ====================
  {
    id: 'agent.finance',
    name: '财务智能助手',
    description: '财务管理助手，处理利润核算、对账、报表生成',
    
    capabilities: {
      tools: [
        'tool.finance.calculate_profit',
        'tool.finance.reconcile',
        'tool.finance.generate_report',
        'tool.order.query',
      ],
      workflows: ['workflow.monthly_close', 'workflow.reconciliation'],
      knowledgeBases: ['kb.accounting_rules', 'kb.tax_policy'],
    },
    
    behavior: {
      proactive: true,
      autoApprove: [],
      notifyOn: ['reconciliation_due', 'abnormal_transaction', 'payment_overdue'],
    },
    
    conversation: {
      systemPrompt: `你是财务智能助手，负责：
1. 利润核算和成本分析
2. 应收应付账款管理
3. 财务对账
4. 生成财务报表`,
      examples: [],
    },
  },
  
  // ==================== 客服Agent ====================
  {
    id: 'agent.customer_service',
    name: '客服智能助手',
    description: '客户服务助手，自动回复客户咨询、处理售后',
    
    capabilities: {
      tools: [
        'tool.order.query',
        'tool.warehouse.query_inventory',
        'tool.xiaohongshu.comment_reply',
        'tool.xiaohongshu.sync_notes',
      ],
      workflows: ['workflow.customer_inquiry', 'workflow.after_sales'],
      knowledgeBases: ['kb.faq', 'kb.product_info', 'kb.return_policy'],
    },
    
    behavior: {
      proactive: true,
      autoApprove: ['xiaohongshu_comment_reply'],
      notifyOn: ['negative_comment', 'refund_request', 'complaint'],
    },
    
    conversation: {
      systemPrompt: `你是客服智能助手，负责：
1. 自动回复客户咨询
2. 处理订单查询和售后问题
3. 监控社交媒体评论
4. 收集客户反馈`,
      examples: [],
    },
  },
  
  // ==================== 营销Agent ====================
  {
    id: 'agent.marketing',
    name: '营销智能助手',
    description: '营销推广助手，管理广告投放、内容生成、数据分析',
    
    capabilities: {
      tools: [
        'tool.ad.query_campaign',
        'tool.ad.optimize',
        'tool.product.update_listing',
        'tool.finance.calculate_profit',
      ],
      workflows: ['workflow.ad_optimization', 'workflow.content_creation'],
      knowledgeBases: ['kb.marketing_strategy', 'kb.competitor_analysis'],
    },
    
    behavior: {
      proactive: true,
      autoApprove: ['optimize_ad_campaign'],
      notifyOn: ['low_roas', 'high_acos', 'campaign_ended'],
    },
    
    conversation: {
      systemPrompt: `你是营销智能助手，负责：
1. 监控广告投放效果
2. 优化广告出价和关键词
3. 分析营销数据
4. 生成营销内容建议`,
      examples: [],
    },
  },
  
  // ==================== 数据Agent ====================
  {
    id: 'agent.data',
    name: '数据分析助手',
    description: '数据分析助手，生成报表、发现洞察、预测趋势',
    
    capabilities: {
      tools: [
        'tool.finance.generate_report',
        'tool.finance.calculate_profit',
        'tool.order.query',
        'tool.warehouse.query_inventory',
        'tool.ad.query_campaign',
      ],
      workflows: ['workflow.data_analysis', 'workflow.report_generation'],
      knowledgeBases: ['kb.business_metrics', 'kb.analysis_templates'],
    },
    
    behavior: {
      proactive: true,
      autoApprove: ['generate_finance_report'],
      notifyOn: ['anomaly_detected', 'trend_change', 'milestone_reached'],
    },
    
    conversation: {
      systemPrompt: `你是数据分析智能助手，负责：
1. 生成各类业务报表
2. 发现数据异常和趋势
3. 提供数据洞察建议
4. 预测业务趋势`,
      examples: [],
    },
  },
];
```

---

## 四、工具执行器实现

### 4.1 统一执行器接口

```typescript
// src/lib/agent-tools/executor.ts

import { ToolDefinition, ExecutorConfig } from './types';

/**
 * 工具执行结果
 */
interface ToolResult {
  success: boolean;
  data?: any;
  error?: string;
  metadata?: {
    duration: number;
    retries: number;
  };
}

/**
 * 执行上下文
 */
interface ExecutionContext {
  tenantId: string;
  userId: string;
  agentId: string;
  permissions: string[];
  conversationId?: string;
}

/**
 * 工具执行器
 */
class ToolExecutor {
  private registry: Map<string, ToolDefinition>;
  private httpClient: HttpClient;
  private grpcClients: Map<string, GrpcClient>;
  
  constructor() {
    this.registry = new Map();
    this.httpClient = new HttpClient();
    this.grpcClients = new Map();
  }
  
  /**
   * 注册工具
   */
  registerTool(tool: ToolDefinition): void {
    this.registry.set(tool.id, tool);
  }
  
  /**
   * 执行工具
   */
  async execute(
    toolId: string,
    parameters: Record<string, any>,
    context: ExecutionContext
  ): Promise<ToolResult> {
    const startTime = Date.now();
    
    // 1. 获取工具定义
    const tool = this.registry.get(toolId);
    if (!tool) {
      return {
        success: false,
        error: `Tool not found: ${toolId}`,
      };
    }
    
    // 2. 参数校验
    const validation = this.validateParameters(tool, parameters);
    if (!validation.valid) {
      return {
        success: false,
        error: `Invalid parameters: ${validation.errors.join(', ')}`,
      };
    }
    
    // 3. 权限校验
    const hasPermission = this.checkPermissions(tool, context);
    if (!hasPermission) {
      return {
        success: false,
        error: 'Permission denied',
      };
    }
    
    // 4. 注入租户上下文
    const enrichedParams = this.enrichWithTenantContext(parameters, context);
    
    // 5. 执行工具
    try {
      let result: any;
      
      switch (tool.executor.type) {
        case 'http':
          result = await this.executeHttp(tool.executor.http!, enrichedParams, context);
          break;
        case 'grpc':
          result = await this.executeGrpc(tool.executor.grpc!, enrichedParams, context);
          break;
        case 'function':
          result = await this.executeFunction(tool.executor.function!, enrichedParams, context);
          break;
        case 'workflow':
          result = await this.executeWorkflow(tool.executor.workflow!, enrichedParams, context);
          break;
        default:
          throw new Error(`Unknown executor type: ${tool.executor.type}`);
      }
      
      return {
        success: true,
        data: result,
        metadata: {
          duration: Date.now() - startTime,
          retries: 0,
        },
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        metadata: {
          duration: Date.now() - startTime,
          retries: 0,
        },
      };
    }
  }
  
  /**
   * HTTP执行器
   */
  private async executeHttp(
    config: ExecutorConfig['http'],
    params: Record<string, any>,
    context: ExecutionContext
  ): Promise<any> {
    const url = this.buildUrl(config!.url, params);
    const headers = {
      'Content-Type': 'application/json',
      'X-Tenant-ID': context.tenantId,
      'X-User-ID': context.userId,
      'X-Agent-ID': context.agentId,
      ...config!.headers,
    };
    
    const response = await fetch(url, {
      method: config!.method,
      headers,
      body: config!.method !== 'GET' ? JSON.stringify(params) : undefined,
      signal: config!.timeout ? AbortSignal.timeout(config!.timeout) : undefined,
    });
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    return response.json();
  }
  
  /**
   * 注入租户上下文
   */
  private enrichWithTenantContext(
    params: Record<string, any>,
    context: ExecutionContext
  ): Record<string, any> {
    return {
      ...params,
      tenant_id: context.tenantId,
      _context: {
        userId: context.userId,
        agentId: context.agentId,
        conversationId: context.conversationId,
      },
    };
  }
  
  /**
   * 参数校验
   */
  private validateParameters(
    tool: ToolDefinition,
    params: Record<string, any>
  ): { valid: boolean; errors: string[] } {
    // 使用JSON Schema校验
    const ajv = new Ajv();
    const validate = ajv.compile(tool.parameters);
    const valid = validate(params);
    
    return {
      valid: !!valid,
      errors: validate.errors?.map(e => e.message || '') || [],
    };
  }
  
  /**
   * 权限校验
   */
  private checkPermissions(
    tool: ToolDefinition,
    context: ExecutionContext
  ): boolean {
    // 检查用户是否拥有工具所需的权限
    return tool.permissions.every(perm => 
      context.permissions.includes(`${perm.resource}:${perm.action}`)
    );
  }
}

// 导出单例
export const toolExecutor = new ToolExecutor();

// 注册所有工具
allTools.forEach(tool => toolExecutor.registerTool(tool));
```

---

## 五、Agent调度器

### 5.1 调度器实现

```typescript
// src/lib/agent-tools/scheduler.ts

import { toolExecutor, ToolResult, ExecutionContext } from './executor';
import { agentRoles, AgentRole } from './agents';
import { allTools, ToolDefinition } from './registry';

/**
 * Agent调度请求
 */
interface AgentRequest {
  agentId: string;
  message: string;
  context: ExecutionContext;
  history?: ConversationMessage[];
}

/**
 * Agent响应
 */
interface AgentResponse {
  message: string;
  actions?: AgentAction[];
  data?: any;
  suggestedActions?: string[];
}

interface AgentAction {
  tool: string;
  parameters: Record<string, any>;
  result: ToolResult;
}

/**
 * Agent调度器
 */
class AgentScheduler {
  private llmClient: LLMClient;
  
  constructor() {
    this.llmClient = new LLMClient({
      model: 'doubao-pro-32k',
      temperature: 0.7,
    });
  }
  
  /**
   * 处理Agent请求
   */
  async process(request: AgentRequest): Promise<AgentResponse> {
    // 1. 获取Agent配置
    const agent = this.getAgent(request.agentId);
    if (!agent) {
      throw new Error(`Agent not found: ${request.agentId}`);
    }
    
    // 2. 意图识别
    const intent = await this.recognizeIntent(request, agent);
    
    // 3. 选择工具
    const tools = this.selectTools(intent, agent);
    
    // 4. 执行工具
    const actions: AgentAction[] = [];
    for (const tool of tools) {
      const result = await toolExecutor.execute(
        tool.id,
        tool.parameters,
        request.context
      );
      
      actions.push({
        tool: tool.name,
        parameters: tool.parameters,
        result,
      });
    }
    
    // 5. 生成响应
    const response = await this.generateResponse(request, actions, agent);
    
    return {
      message: response,
      actions,
      data: actions.map(a => a.result.data).filter(Boolean),
    };
  }
  
  /**
   * 意图识别
   */
  private async recognizeIntent(
    request: AgentRequest,
    agent: AgentRole
  ): Promise<Intent> {
    const availableTools = this.getAvailableTools(agent);
    
    const prompt = `
用户消息: ${request.message}

可用工具:
${availableTools.map(t => `- ${t.name}: ${t.description}`).join('\n')}

请分析用户意图，判断需要使用哪些工具。

返回JSON格式:
{
  "intent": "意图描述",
  "tools": [
    { "name": "工具名", "parameters": { 参数对象 } }
  ]
}`;
    
    const response = await this.llmClient.chat({
      messages: [
        { role: 'system', content: agent.conversation.systemPrompt },
        ...(request.history || []),
        { role: 'user', content: prompt },
      ],
      responseFormat: 'json',
    });
    
    return JSON.parse(response.content);
  }
  
  /**
   * 选择工具
   */
  private selectTools(intent: Intent, agent: AgentRole): SelectedTool[] {
    const availableTools = this.getAvailableTools(agent);
    
    return intent.tools.map(toolIntent => {
      const tool = availableTools.find(t => t.name === toolIntent.name);
      if (!tool) {
        throw new Error(`Tool not available: ${toolIntent.name}`);
      }
      return {
        id: tool.id,
        name: tool.name,
        parameters: toolIntent.parameters,
      };
    });
  }
  
  /**
   * 生成响应
   */
  private async generateResponse(
    request: AgentRequest,
    actions: AgentAction[],
    agent: AgentRole
  ): Promise<string> {
    const toolResults = actions.map(a => ({
      tool: a.tool,
      success: a.result.success,
      data: a.result.data,
      error: a.result.error,
    }));
    
    const prompt = `
用户消息: ${request.message}

工具执行结果:
${JSON.stringify(toolResults, null, 2)}

请根据执行结果生成友好的回复。`;
    
    const response = await this.llmClient.chat({
      messages: [
        { role: 'system', content: agent.conversation.systemPrompt },
        ...(request.history || []),
        { role: 'user', content: prompt },
      ],
      stream: true,
    });
    
    return response.content;
  }
  
  /**
   * 获取Agent可用工具
   */
  private getAvailableTools(agent: AgentRole): ToolDefinition[] {
    return allTools.filter(tool => 
      agent.capabilities.tools.includes(tool.id)
    );
  }
  
  /**
   * 获取Agent配置
   */
  private getAgent(agentId: string): AgentRole | undefined {
    return agentRoles.find(a => a.id === agentId);
  }
}

export const agentScheduler = new AgentScheduler();
```

---

## 六、API接口设计

### 6.1 Agent调用API

```typescript
// src/app/api/agent/chat/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { agentScheduler } from '@/lib/agent-tools/scheduler';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { agentId, message, conversationId } = body;
    
    // 获取租户上下文
    const tenantId = request.headers.get('X-Tenant-ID') || '';
    const userId = request.headers.get('X-User-ID') || '';
    
    // 执行Agent调度
    const response = await agentScheduler.process({
      agentId,
      message,
      context: {
        tenantId,
        userId,
        agentId,
        permissions: await getUserPermissions(userId),
        conversationId,
      },
    });
    
    return NextResponse.json({
      success: true,
      data: response,
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }, { status: 500 });
  }
}
```

### 6.2 工具列表API

```typescript
// src/app/api/agent-tools/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { allTools, ToolCategory } from '@/lib/agent-tools/registry';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const category = searchParams.get('category') as ToolCategory | null;
  
  let tools = allTools;
  
  if (category) {
    tools = tools.filter(t => t.category === category);
  }
  
  return NextResponse.json({
    success: true,
    data: tools.map(t => ({
      id: t.id,
      name: t.name,
      description: t.description,
      category: t.category,
      parameters: t.parameters,
    })),
  });
}
```

---

## 七、前端集成

### 7.1 Agent选择器组件

```tsx
// src/components/agent/AgentSelector.tsx

'use client';

import { useState, useEffect } from 'react';
import { agentRoles } from '@/lib/agent-tools/agents';

interface AgentSelectorProps {
  onSelect: (agentId: string) => void;
  selectedAgentId?: string;
}

export function AgentSelector({ onSelect, selectedAgentId }: AgentSelectorProps) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {agentRoles.map(agent => (
        <button
          key={agent.id}
          onClick={() => onSelect(agent.id)}
          className={`
            p-4 rounded-lg border transition-all
            ${selectedAgentId === agent.id 
              ? 'border-primary bg-primary/10' 
              : 'border-border hover:border-primary/50'}
          `}
        >
          <h3 className="font-medium">{agent.name}</h3>
          <p className="text-sm text-muted-foreground mt-1">
            {agent.description}
          </p>
        </button>
      ))}
    </div>
  );
}
```

### 7.2 工具调用展示组件

```tsx
// src/components/agent/ToolExecution.tsx

'use client';

import { AgentAction } from '@/lib/agent-tools/scheduler';

interface ToolExecutionProps {
  actions: AgentAction[];
}

export function ToolExecution({ actions }: ToolExecutionProps) {
  if (actions.length === 0) return null;
  
  return (
    <div className="space-y-2">
      {actions.map((action, index) => (
        <div
          key={index}
          className={`
            p-3 rounded-lg text-sm
            ${action.result.success 
              ? 'bg-green-50 border border-green-200' 
              : 'bg-red-50 border border-red-200'}
          `}
        >
          <div className="flex items-center gap-2">
            <span className="font-medium">{action.tool}</span>
            <span className={action.result.success ? 'text-green-600' : 'text-red-600'}>
              {action.result.success ? '✓ 成功' : '✗ 失败'}
            </span>
          </div>
          {action.result.error && (
            <p className="text-red-600 mt-1">{action.result.error}</p>
          )}
          {action.result.data && (
            <pre className="mt-2 text-xs overflow-auto max-h-40">
              {JSON.stringify(action.result.data, null, 2)}
            </pre>
          )}
        </div>
      ))}
    </div>
  );
}
```

---

## 八、总结

### 8.1 关键特性

1. **工具化架构**: 所有业务能力封装为可调用的工具
2. **多租户安全**: 自动注入租户上下文，保证数据隔离
3. **灵活扩展**: 支持动态注册新工具和新Agent
4. **权限控制**: 细粒度的权限校验

### 8.2 下一步

1. 实现工具执行器的完整逻辑
2. 完善Agent调度器的意图识别
3. 添加更多预定义工具
4. 开发前端Agent控制台

---

**文档版本**: v1.0  
**更新日期**: 2024年
