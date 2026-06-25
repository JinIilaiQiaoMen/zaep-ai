[规划中]

# 智能内容发布Agent设计方案

> **版本**: v1.0  
> **日期**: 2026-03-24  
> **模块路径**: `/marketing/publish`

---

## 一、整体架构

### 1.1 系统架构图

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          智能内容发布Agent系统                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐                  │
│  │  数据获取模块  │───▶│  数据分析引擎  │───▶│  内容生成Agent │                  │
│  │              │    │              │    │              │                  │
│  │ • 爬虫数据    │    │ • 趋势分析    │    │ • 风格适配    │                  │
│  │ • 市场报告    │    │ • 热点提取    │    │ • 长度控制    │                  │
│  │ • 竞品监控    │    │ • 机会识别    │    │ • 泛化处理    │                  │
│  └──────────────┘    └──────────────┘    └──────────────┘                  │
│                                                  │                          │
│                                                  ▼                          │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐                  │
│  │  发布计划配置  │───▶│  任务调度引擎  │───▶│  多渠道发布器  │                  │
│  │              │    │              │    │              │                  │
│  │ • 每日条数    │    │ • 定时任务    │    │ • 亚马逊      │                  │
│  │ • 发布时段    │    │ • 队列管理    │    │ • TikTok     │                  │
│  │ • 渠道选择    │    │ • 失败重试    │    │ • 抖音       │                  │
│  └──────────────┘    └──────────────┘    │ • 小红书     │                  │
│                                           │ • 微信公众号  │                  │
│                                           └──────────────┘                  │
│                                                                             │
│  ┌──────────────────────────────────────────────────────────────────┐      │
│  │                        内容审核与优化                               │      │
│  │  • 敏感词过滤  • 合规检查  • A/B测试  • 效果追踪  • 自动优化        │      │
│  └──────────────────────────────────────────────────────────────────┘      │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 1.2 核心流程

```
数据源 → 数据分析 → 内容生成 → 内容审核 → 发布调度 → 多渠道发布 → 效果追踪
    ↑                                                        │
    └───────────────────── 反馈优化 ←──────────────────────────┘
```

---

## 二、功能模块设计

### 2.1 内容生成Agent配置

#### 参数配置项

| 参数 | 类型 | 说明 | 选项值 |
|------|------|------|--------|
| **每日发布条数** | number | 每天自动生成发布的数量 | 1-50条 |
| **内容风格** | enum | 文案风格选择 | 专业严谨、轻松活泼、幽默风趣、情感共鸣、科普教育、营销促销 |
| **内容长度** | enum | 文案字数范围 | 短文(50-100字)、中文(100-300字)、长文(300-800字)、超长(800+字) |
| **泛化程度** | enum | 内容多样性程度 | 保守(高相似度)、适中、激进(高差异性) |
| **目标受众** | string[] | 受众标签 | 年轻白领、宝妈群体、企业高管、学生群体等 |
| **产品/服务关键词** | string[] | 核心关键词 | 自动融入内容 |
| **发布时段** | time[] | 定时发布时间点 | 如 09:00, 12:00, 18:00, 21:00 |
| **发布渠道** | string[] | 目标平台 | 亚马逊、TikTok、抖音、小红书等 |

#### 风格模板示例

```typescript
const CONTENT_STYLES = {
  professional: {
    name: "专业严谨",
    tone: "客观、专业、权威",
    vocabulary: "行业术语、数据支撑",
    structure: "问题-分析-解决方案",
    example: "根据最新市场数据显示，该产品在Q3季度销量增长32%..."
  },
  casual: {
    name: "轻松活泼",
    tone: "亲切、幽默、接地气",
    vocabulary: "网络流行语、表情符号",
    structure: "场景-痛点-产品-效果",
    example: "姐妹们！这个神器真的绝了！用了三天就..."
  },
  emotional: {
    name: "情感共鸣",
    tone: "温暖、感性、走心",
    vocabulary: "情感词汇、故事化表达",
    structure: "故事-情感-共鸣-产品",
    example: "那天深夜加班回家，看到桌上那盏灯还在亮着..."
  },
  // ...更多风格
};
```

### 2.2 数据分析引擎

#### 数据输入源

| 数据源 | 获取方式 | 分析维度 |
|--------|----------|----------|
| **市场趋势报告** | 数据获取模块 | 行业趋势、热点话题、竞争态势 |
| **竞品动态** | 定时爬虫 | 产品上新、营销活动、价格变化 |
| **用户反馈** | 评论抓取 | 痛点需求、好评差评、改进建议 |
| **平台热榜** | API接口 | 热门话题、流行标签、爆款内容 |
| **销售数据** | ERP对接 | 爆款产品、销售趋势、库存状态 |

#### 分析输出

```typescript
interface DataAnalysisResult {
  // 热点洞察
  hotTopics: {
    topic: string;        // 热点主题
    heat: number;         // 热度值 0-100
    trend: "rising" | "stable" | "declining";
    relatedKeywords: string[];
  }[];
  
  // 内容机会
  contentOpportunities: {
    type: "gap" | "trend" | "seasonal";
    description: string;
    urgency: "high" | "medium" | "low";
    suggestedAngle: string;
  }[];
  
  // 竞品动态
  competitorInsights: {
    competitor: string;
    action: string;
    impact: "positive" | "neutral" | "negative";
    counterStrategy: string;
  }[];
  
  // 推荐选题
  recommendedTopics: {
    topic: string;
    reason: string;
    priority: number;
    targetChannels: string[];
  }[];
}
```

### 2.3 内容生成策略

#### 泛化程度控制

```typescript
const GENERALIZATION_STRATEGIES = {
  conservative: {
    name: "保守模式",
    description: "高度相似，保持品牌一致性",
    diversity: 0.2,        // 差异度 20%
    templateAdherence: 0.8, // 模板遵循度 80%
    keywordVariation: 0.1,  // 关键词变化 10%
    structureVariation: 0.1, // 结构变化 10%
  },
  balanced: {
    name: "适中模式",
    description: "适度变化，平衡一致性与多样性",
    diversity: 0.5,
    templateAdherence: 0.5,
    keywordVariation: 0.3,
    structureVariation: 0.2,
  },
  aggressive: {
    name: "激进模式",
    description: "高度多样化，探索新方向",
    diversity: 0.8,
    templateAdherence: 0.2,
    keywordVariation: 0.5,
    structureVariation: 0.3,
  },
};
```

#### 内容生成Prompt模板

```markdown
你是一位专业的{style}内容创作专家。

## 任务
基于以下数据分析结果，生成{length}的营销文案。

## 数据输入
{analysisResult}

## 配置要求
- 风格：{style}
- 长度：{length} ({minWords}-{maxWords}字)
- 泛化程度：{generalization}
- 目标受众：{audience}
- 核心关键词：{keywords}
- 发布渠道：{channels}

## 输出要求
1. 标题（吸引眼球，包含关键词）
2. 正文（符合{style}风格，{minWords}-{maxWords}字）
3. 标签（5-8个相关标签）
4. 发布建议（最佳发布时段、配图建议）

## 注意事项
- 避免敏感词和违规内容
- 符合{channels}平台的内容规范
- 保持{generalization}的多样性水平
```

### 2.4 发布调度引擎

#### 调度配置

```typescript
interface PublishSchedule {
  id: string;
  name: string;
  
  // 发布规则
  dailyLimit: number;           // 每日发布上限
  publishWindows: {             // 发布时间窗口
    start: string;              // 如 "09:00"
    end: string;                // 如 "12:00"
    weight: number;             // 权重（该时段发布概率）
  }[];
  
  // 渠道配置
  channels: {
    platform: string;           // 平台标识
    enabled: boolean;
    accountId: string;          // 关联账号
    contentFormat: "original" | "adapted"; // 原创或适配
    publishDelay: number;       // 发布间隔（分钟）
  }[];
  
  // 审核配置
  reviewMode: "auto" | "manual" | "hybrid";
  autoReviewRules: {
    sensitiveWords: boolean;
    complianceCheck: boolean;
    qualityScore: number;       // 最低质量分
  };
  
  // 失败处理
  retryPolicy: {
    maxRetries: number;
    retryInterval: number;
    fallbackChannel?: string;
  };
}
```

### 2.5 多渠道适配

#### 渠道特性适配表

| 渠道 | 字数限制 | 图片要求 | 标签数 | 特色功能 | 发布频率限制 |
|------|----------|----------|--------|----------|--------------|
| 小红书 | 1000字 | 9张图 | 5-10个 | 种草笔记、话题 | 每日3篇 |
| 抖音 | 2200字 | - | 5个 | 短视频文案、挑战赛 | 每日5条 |
| 微信公众号 | 不限 | 20张 | - | 图文、原创声明 | 每日1篇 |
| TikTok | 2200字符 | - | 3-5个 | Trending、Duets | 每日3条 |
| 亚马逊 | 2000字符 | 7张 | 5个 | A+内容、QA | 不限 |
| 微博 | 2000字 | 18张 | 2个 | 话题、超话 | 每日10条 |

---

## 三、页面设计

### 3.1 页面结构

```
/marketing/publish
├── 概览Dashboard（统计卡片 + 快捷操作）
├── Agent配置面板
│   ├── 基础配置（每日条数、风格、长度、泛化）
│   ├── 数据源选择
│   ├── 发布时段配置
│   └── 渠道选择与授权
├── 内容队列
│   ├── 待发布列表
│   ├── 发布中状态
│   └── 已完成历史
├── 内容预览与编辑
│   ├── AI生成内容预览
│   ├── 手动编辑
│   └── 一键重新生成
└── 效果分析
    ├── 发布统计
    ├── 渠道效果对比
    └── 内容表现排行
```

### 3.2 核心UI组件

#### Agent配置面板

```
┌─────────────────────────────────────────────────────────────────┐
│  🤖 内容Agent配置                                                │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────────┐  ┌─────────────────────┐              │
│  │ 📊 每日发布条数       │  │ 🎨 内容风格          │              │
│  │                     │  │                     │              │
│  │   [====●=====] 15   │  │  ○ 专业严谨          │              │
│  │   建议: 10-20条/天   │  │  ● 轻松活泼          │              │
│  └─────────────────────┘  │  ○ 情感共鸣          │              │
│                           │  ○ 幽默风趣          │              │
│  ┌─────────────────────┐  │  ○ 科普教育          │              │
│  │ 📏 内容长度           │  └─────────────────────┘              │
│  │                     │                                       │
│  │  ○ 短文 50-100字     │  ┌─────────────────────┐              │
│  │  ● 中文 100-300字    │  │ 🔄 泛化程度          │              │
│  │  ○ 长文 300-800字    │  │                     │              │
│  │  ○ 超长 800+字       │  │  保守 ●────适中──激进│              │
│  └─────────────────────┘  │  高一致性    高多样性 │              │
│                           └─────────────────────┘              │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 🎯 目标受众                                              │   │
│  │  [+年轻白领] [+宝妈群体] [+企业高管] [+学生群体]          │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 📌 核心关键词（自动融入内容）                              │   │
│  │  [+跨境电商] [+独立站] [+品牌出海] [+供应链]              │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

#### 发布时段配置

```
┌─────────────────────────────────────────────────────────────────┐
│  ⏰ 发布时段配置                                                 │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌───┬───┬───┬───┬───┬───┬───┬───┬───┬───┬───┬───┬───┬───┬───┐│
│  │   │ 6 │ 7 │ 8 │ 9 │10 │11 │12 │13 │14 │15 │16 │17 │18 │...││
│  ├───┼───┼───┼───┼───┼───┼───┼───┼───┼───┼───┼───┼───┼───┼───┤│
│  │早 │   │   │   │███│███│   │   │   │   │   │   │   │   │   ││
│  │中 │   │   │   │   │   │   │███│███│   │   │   │   │   │   ││
│  │晚 │   │   │   │   │   │   │   │   │   │   │   │███│███│███││
│  └───┴───┴───┴───┴───┴───┴───┴───┴───┴───┴───┴───┴───┴───┴───┘│
│                                                                 │
│  💡 智能建议: 根据您的受众活跃时间，建议重点投放 9:00-11:00      │
│                                                                 │
│  [+ 添加时段]                                                    │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

#### 渠道选择与授权

```
┌─────────────────────────────────────────────────────────────────┐
│  📢 发布渠道                                                     │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐             │
│  │ ☑ 小红书     │  │ ☑ 抖音      │  │ ☐ 微信公众号 │             │
│  │ ✓ 已授权    │  │ ✓ 已授权    │  │ 未授权      │             │
│  │ 每日 3 篇   │  │ 每日 5 条   │  │ [去授权]    │             │
│  └─────────────┘  └─────────────┘  └─────────────┘             │
│                                                                 │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐             │
│  │ ☑ TikTok    │  │ ☑ 亚马逊    │  │ ☐ 微博      │             │
│  │ ✓ 已授权    │  │ ✓ 已授权    │  │ 未授权      │             │
│  │ 每日 3 条   │  │ 不限       │  │ [去授权]    │             │
│  └─────────────┘  └─────────────┘  └─────────────┘             │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

#### 内容队列

```
┌─────────────────────────────────────────────────────────────────┐
│  📋 内容队列                                    [一键生成] [暂停]  │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  待发布 (8)  │  发布中 (2)  │  已完成 (156)                      │
│  ────────────┴──────────────┴─────────────                      │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 📝 跨境电商独立站运营指南：5个关键策略                     │   │
│  │ 风格: 专业严谨 | 长度: 中文 | 渠道: 小红书                 │   │
│  │ 计划发布: 今天 09:00                                      │   │
│  │                                [编辑] [重新生成] [删除]    │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 📝 姐妹们！这个神器让我的店铺销量翻倍！                    │   │
│  │ 风格: 轻松活泼 | 长度: 中文 | 渠道: 抖音, TikTok          │   │
│  │ 计划发布: 今天 12:00                                      │   │
│  │                                [编辑] [重新生成] [删除]    │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 四、API设计

### 4.1 核心API端点

```
POST   /api/publish/agent/config          # 保存Agent配置
GET    /api/publish/agent/config          # 获取Agent配置
POST   /api/publish/agent/start           # 启动Agent
POST   /api/publish/agent/stop            # 停止Agent
GET    /api/publish/agent/status          # 获取Agent状态

POST   /api/publish/content/generate      # 生成内容（流式）
POST   /api/publish/content/regenerate    # 重新生成
POST   /api/publish/content/approve       # 审批通过
POST   /api/publish/content/reject        # 审批拒绝
GET    /api/publish/content/queue         # 获取内容队列

POST   /api/publish/schedule/create       # 创建发布计划
GET    /api/publish/schedule/list         # 获取发布计划列表
PUT    /api/publish/schedule/:id          # 更新发布计划
DELETE /api/publish/schedule/:id          # 删除发布计划

POST   /api/publish/channel/authorize     # 渠道授权
GET    /api/publish/channel/list          # 获取渠道列表
DELETE /api/publish/channel/revoke        # 取消授权

GET    /api/publish/analytics/overview    # 发布概览统计
GET    /api/publish/analytics/channel     # 渠道效果分析
GET    /api/publish/analytics/content     # 内容表现分析
```

### 4.2 内容生成API（流式）

```typescript
// POST /api/publish/content/generate
// Request
{
  "configId": "cfg_xxx",
  "dataSource": {
    "type": "report" | "trend" | "product" | "custom",
    "reportId": "report_xxx"  // 数据报告ID
  },
  "count": 3,  // 生成数量
  "stream": true
}

// Response (SSE流式)
event: analysis
data: {"step": "analyzing", "progress": 10, "message": "正在分析数据报告..."}

event: analysis
data: {"step": "analyzing", "progress": 30, "message": "提取热点话题..."}

event: generation
data: {"step": "generating", "progress": 50, "contentId": "cnt_xxx", "title": "..."}

event: generation
data: {"step": "generating", "progress": 70, "content": "内容片段..."}

event: complete
data: {"step": "complete", "progress": 100, "contents": [...]}
```

---

## 五、数据库设计

### 5.1 核心表结构

```sql
-- 内容Agent配置表
CREATE TABLE content_agent_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  
  -- 基础配置
  daily_limit INTEGER DEFAULT 10,
  content_style VARCHAR(50) DEFAULT 'professional',
  content_length VARCHAR(50) DEFAULT 'medium',
  generalization VARCHAR(50) DEFAULT 'balanced',
  
  -- 受众与关键词
  target_audience JSONB DEFAULT '[]',
  keywords JSONB DEFAULT '[]',
  
  -- 发布时段
  publish_windows JSONB DEFAULT '[]',
  
  -- 渠道配置
  channels JSONB DEFAULT '[]',
  
  -- 审核配置
  review_mode VARCHAR(50) DEFAULT 'hybrid',
  auto_review_rules JSONB DEFAULT '{}',
  
  -- 状态
  is_active BOOLEAN DEFAULT false,
  last_run_at TIMESTAMP,
  
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 内容队列表
CREATE TABLE content_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  config_id UUID REFERENCES content_agent_configs(id),
  
  -- 内容信息
  title VARCHAR(500),
  content TEXT NOT NULL,
  tags JSONB DEFAULT '[]',
  
  -- 生成配置快照
  style VARCHAR(50),
  length VARCHAR(50),
  channels JSONB DEFAULT '[]',
  
  -- 数据来源
  data_source_type VARCHAR(50),
  data_source_id VARCHAR(255),
  analysis_result JSONB,
  
  -- 状态
  status VARCHAR(50) DEFAULT 'pending', -- pending, approved, publishing, published, failed
  quality_score DECIMAL(3,2),
  
  -- 发布信息
  scheduled_at TIMESTAMP,
  published_at TIMESTAMP,
  publish_results JSONB DEFAULT '{}', -- 各渠道发布结果
  
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 发布渠道授权表
CREATE TABLE channel_authorizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform VARCHAR(50) NOT NULL, -- xiaohongshu, douyin, wechat, tiktok, amazon
  account_name VARCHAR(255),
  account_id VARCHAR(255),
  
  -- 授权信息（加密存储）
  access_token TEXT,
  refresh_token TEXT,
  token_expires_at TIMESTAMP,
  
  -- 配置
  daily_limit INTEGER,
  content_format VARCHAR(50) DEFAULT 'adapted',
  
  -- 状态
  is_active BOOLEAN DEFAULT true,
  last_publish_at TIMESTAMP,
  
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 发布记录表
CREATE TABLE publish_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_id UUID REFERENCES content_queue(id),
  channel_id UUID REFERENCES channel_authorizations(id),
  
  -- 发布信息
  platform VARCHAR(50),
  published_url VARCHAR(1000),
  platform_content_id VARCHAR(255),
  
  -- 效果数据
  views INTEGER DEFAULT 0,
  likes INTEGER DEFAULT 0,
  comments INTEGER DEFAULT 0,
  shares INTEGER DEFAULT 0,
  clicks INTEGER DEFAULT 0,
  
  -- 状态
  status VARCHAR(50) DEFAULT 'success',
  error_message TEXT,
  
  published_at TIMESTAMP DEFAULT NOW(),
  stats_updated_at TIMESTAMP
);

-- 发布计划表
CREATE TABLE publish_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  config_id UUID REFERENCES content_agent_configs(id),
  
  name VARCHAR(255),
  description TEXT,
  
  -- 执行规则
  cron_expression VARCHAR(100), -- 定时表达式
  execution_rules JSONB DEFAULT '{}',
  
  -- 状态
  is_active BOOLEAN DEFAULT true,
  next_run_at TIMESTAMP,
  last_run_at TIMESTAMP,
  
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
```

---

## 六、实现步骤

### 阶段一：基础框架（预计工作量：核心功能）

1. **创建数据表和API**
   - 创建数据库迁移文件
   - 实现基础CRUD API
   - 创建类型定义

2. **实现Agent配置页面**
   - 基础配置面板
   - 风格/长度/泛化选择器
   - 时段配置组件

3. **实现内容生成核心逻辑**
   - 数据分析接口
   - LLM内容生成（流式）
   - 内容队列管理

### 阶段二：渠道集成

1. **渠道授权**
   - OAuth授权流程
   - Token管理
   - 授权状态管理

2. **发布功能**
   - 各平台API对接
   - 内容适配转换
   - 发布结果追踪

### 阶段三：调度与优化

1. **定时任务**
   - 任务调度引擎
   - 失败重试机制
   - 队列管理

2. **效果追踪**
   - 数据采集
   - 效果分析
   - 自动优化建议

---

## 七、技术要点

### 7.1 流式内容生成

```typescript
// 使用SSE实现流式输出
async function* generateContentStream(config: AgentConfig, data: AnalysisResult) {
  // Step 1: 数据分析
  yield { step: 'analysis', progress: 10, message: '正在分析数据...' };
  const analysis = await analyzeData(data);
  
  yield { step: 'analysis', progress: 30, message: '提取关键洞察...' };
  const insights = await extractInsights(analysis);
  
  // Step 2: 内容生成
  for (let i = 0; i < config.dailyLimit; i++) {
    yield { step: 'generation', progress: 50 + (i * 20 / config.dailyLimit), index: i };
    
    const content = await generateContent({
      style: config.style,
      length: config.length,
      generalization: config.generalization,
      insights,
    });
    
    yield { step: 'content', content };
  }
  
  yield { step: 'complete', progress: 100 };
}
```

### 7.2 泛化控制实现

```typescript
function calculateDiversityParams(generalization: string) {
  const params = {
    conservative: { temperature: 0.3, topP: 0.8, frequencyPenalty: 0.2 },
    balanced: { temperature: 0.6, topP: 0.9, frequencyPenalty: 0.5 },
    aggressive: { temperature: 0.9, topP: 0.95, frequencyPenalty: 0.8 },
  };
  return params[generalization] || params.balanced;
}
```

---

## 八、界面访问

- **全渠道发布页面**: `http://localhost:5000/marketing/publish`
- **数据分析页面**: `http://localhost:5000/marketing/analytics`

