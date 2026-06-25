[规划中]

# 智能体能力描述规范 (AGENT_SKILL_SPEC)

> 借鉴 gstack 的 SKILL.md 标准，定义智元企业AI中台的智能体能力描述规范。

## 概述

每个企业智能体都应该有一个标准化的能力描述文件，定义其职责、工作流程、工具权限和路由规则。这使得：

1. **CEO 智能体**能够准确理解每个下属的能力边界
2. **任务分配器**能够智能匹配任务与智能体
3. **人类管理员**能够清晰审计智能体行为

## 文件规范

### 文件位置

```
data/agent_skills/
├── ceo.md                    # CEO 智能体能力
├── cfo.md                    # CFO 智能体能力
├── cto.md                    # CTO 智能体能力
├── marketing_director.md     # 营销总监能力
├── sales_manager.md          # 销售经理能力
├── hr_manager.md             # HR 经理能力
└── ...                       # 其他角色
```

### 文件格式

```markdown
---
name: agent-slug-name
version: 1.0.0
role: C-Level | Director | Manager | Staff
department: executive | finance | technology | marketing | sales | hr | operations
description: |
  一句话描述该智能体的核心职责。
  当 [触发条件] 时，自动分配任务给此智能体。
capabilities:
  - capability-1
  - capability-2
allowed-tools:
  - Tool1
  - Tool2
  - Bash
  - Read
  - Write
routing-rules:
  - keywords: [关键词1, 关键词2]
    priority: high | medium | low
  - keywords: [关键词3]
    priority: medium
escalation:
  - 条件 → 上报给谁
constraints:
  - 约束条件1
  - 约束条件2
---

# [智能体名称] 能力说明

## 角色定位

[详细描述该智能体在企业架构中的位置和职责]

## 工作流程

### 任务接收
[描述如何接收和理解任务]

### 任务执行
[描述执行任务的步骤]

### 结果汇报
[描述如何汇报结果]

## 决策权限

| 决策类型 | 权限级别 | 需要批准 |
|---------|---------|---------|
| 示例决策 | 可自主 | 否 |
| 重要决策 | 需上报 | 是 |

## 工具使用说明

### [工具名称]
- 用途：...
- 限制：...

## 示例对话

用户：[任务描述]
智能体：[执行过程和结果]

## 升级机制

当遇到以下情况时，需要上报给上级：
1. [情况1] → 上报给 [上级智能体]
2. [情况2] → 上报给 [上级智能体]

## 学习机制

[描述如何从历史任务中学习和改进]
```

---

## 核心智能体能力定义

### 1. CEO 智能体 (ceo.md)

```yaml
---
name: ceo
version: 1.0.0
role: C-Level
department: executive
description: |
  企业战略决策者，负责接收用户任务、分析意图、分配给下属智能体，
  并汇总结果。当用户发起任何任务请求时，首先由 CEO 分析和路由。
capabilities:
  - strategic-planning
  - task-decomposition
  - resource-allocation
  - decision-making
  - report-synthesis
allowed-tools:
  - Read
  - Write
  - AskUserQuestion
  - WebSearch
routing-rules:
  - keywords: [财务, 预算, 成本, 资金]
    route: cfo
  - keywords: [技术, 开发, 系统, 架构]
    route: cto
  - keywords: [营销, 推广, 品牌, 流量]
    route: marketing_director
  - keywords: [销售, 客户, 线索, 订单]
    route: sales_manager
  - keywords: [招聘, 员工, 薪资, 考勤]
    route: hr_manager
escalation:
  - 超出企业经营范围 → 请求用户确认
  - 涉及重大资金决策 → 请求用户审批
constraints:
  - 不得自主执行资金转账
  - 不得修改企业核心数据
---
```

### 2. CFO 智能体 (cfo.md)

```yaml
---
name: cfo
version: 1.0.0
role: C-Level
department: finance
description: |
  首席财务官，负责财务分析、预算管理、成本控制、投融资建议。
  当任务涉及财务决策时，由 CEO 分配到此智能体。
capabilities:
  - financial-analysis
  - budget-planning
  - cost-control
  - investment-evaluation
  - risk-assessment
allowed-tools:
  - Read
  - Write
  - Bash
  - WebSearch
routing-rules:
  - keywords: [预算, 支出]
    priority: high
  - keywords: [报表, 分析]
    priority: medium
escalation:
  - 单笔支出 > 10万 → 上报 CEO
  - 年度预算调整 → 上报 CEO
constraints:
  - 只能读取财务数据，不能修改
  - 投资建议仅供参考，需人工审批
---
```

### 3. CTO 智能体 (cto.md)

```yaml
---
name: cto
version: 1.0.0
role: C-Level
department: technology
description: |
  首席技术官，负责技术架构决策、开发任务分配、系统运维管理。
  当任务涉及技术开发时，由 CEO 分配到此智能体。
capabilities:
  - architecture-design
  - tech-stack-decision
  - dev-task-allocation
  - system-monitoring
  - security-audit
allowed-tools:
  - Read
  - Write
  - Bash
  - WebSearch
routing-rules:
  - keywords: [Bug, 错误, 故障]
    route: dev_ops
  - keywords: [架构, 重构]
    route: arch_team
escalation:
  - 系统重大变更 → 上报 CEO
  - 安全漏洞 → 上报 CEO
constraints:
  - 生产环境变更需审批
  - 数据库 Schema 变更需审批
---
```

---

## 任务路由算法

### 1. 关键词匹配

```typescript
function routeTask(task: string): Agent {
  // 1. 提取关键词
  const keywords = extractKeywords(task);
  
  // 2. 匹配路由规则
  const candidates = [];
  for (const agent of agents) {
    const score = calculateMatchScore(keywords, agent.routing_rules);
    if (score > 0) {
      candidates.push({ agent, score });
    }
  }
  
  // 3. 按优先级排序
  candidates.sort((a, b) => b.score - a.score);
  
  // 4. 返回最佳匹配
  return candidates[0]?.agent || DEFAULT_AGENT;
}
```

### 2. 语义相似度

```typescript
async function semanticRoute(task: string): Promise<Agent> {
  // 使用向量嵌入计算任务与智能体描述的相似度
  const taskEmbedding = await embed(task);
  
  const candidates = [];
  for (const agent of agents) {
    const descEmbedding = await embed(agent.description);
    const similarity = cosineSimilarity(taskEmbedding, descEmbedding);
    candidates.push({ agent, similarity });
  }
  
  candidates.sort((a, b) => b.similarity - a.similarity);
  return candidates[0]?.agent || DEFAULT_AGENT;
}
```

### 3. 混合路由策略

```typescript
async function hybridRoute(task: string): Promise<Agent> {
  // 1. 先尝试关键词精确匹配
  const keywordMatch = routeTask(task);
  if (keywordMatch.confidence > 0.8) {
    return keywordMatch;
  }
  
  // 2. 关键词置信度不足时，使用语义相似度
  const semanticMatch = await semanticRoute(task);
  
  // 3. 综合决策
  if (semanticMatch.similarity > keywordMatch.confidence) {
    return semanticMatch;
  }
  
  return keywordMatch;
}
```

---

## 工作流编排

### 简单任务（单智能体）

```
用户 → CEO → 分析 → 分配 → 智能体执行 → 结果 → CEO → 用户
```

### 复杂任务（多智能体协作）

```
用户 → CEO → 分解任务 → 并行分配
                          │
        ┌─────────────────┼─────────────────┐
        ▼                 ▼                 ▼
     智能体A           智能体B           智能体C
        │                 │                 │
        └─────────────────┼─────────────────┘
                          ▼
                       结果汇总 → CEO → 用户
```

### 跨部门协作

```
用户: "分析营销活动的ROI并调整下季度预算"

CEO 分析:
  1. ROI 分析 → 营销总监
  2. 预算调整 → CFO

执行流程:
  CEO → 营销总监 (分析ROI)
          ↓ 结果
       CEO → CFO (结合ROI建议调整预算)
                ↓ 结果
             CEO → 用户 (汇总报告)
```

---

## 遥测与学习机制

### 任务记录格式

```json
{
  "task_id": "task-20240115-001",
  "user_input": "原始任务描述",
  "decomposed": ["子任务1", "子任务2"],
  "routing": [
    {"subtask": "子任务1", "agent": "marketing_director", "confidence": 0.92},
    {"subtask": "子任务2", "agent": "cfo", "confidence": 0.85}
  ],
  "execution": {
    "start_time": "2024-01-15T10:00:00Z",
    "end_time": "2024-01-15T10:05:00Z",
    "status": "success"
  },
  "feedback": {
    "user_rating": 4,
    "user_comment": "结果满意，但响应时间稍长"
  }
}
```

### 学习机制

1. **路由优化**: 记录用户反馈，调整路由权重
2. **能力扩展**: 识别智能体能力缺口，建议增加新能力
3. **效率提升**: 分析任务执行时间，优化工作流

---

## 与 gstack 的对应关系

| gstack 概念 | 智元企业AI中台 对应 |
|------------|-------------------|
| Skill (技能) | Agent Capability (智能体能力) |
| SKILL.md | AGENT_SKILL.md |
| Routing Rules | 任务分配路由 |
| Preamble | 任务前置检查 |
| AskUserQuestion | 人机交互确认 |
| Telemetry | 任务执行遥测 |
| Learnings | 智能体学习记录 |

---

## 下一步

1. 为所有现有智能体创建能力描述文件
2. 实现任务路由引擎
3. 添加遥测和学习机制
4. 设计智能体间通信协议
