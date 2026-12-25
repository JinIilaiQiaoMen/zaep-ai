[部分实现]

# 任务分配路由设计

> 基于 gstack 的技能路由理念，设计智元企业AI中台的任务分配路由系统。

## 设计理念

借鉴 gstack 的核心思想：

> "When the user's request matches an available skill, ALWAYS invoke it using the Skill tool as your FIRST action."

**核心原则**：当用户任务匹配某个智能体的能力时，**立即路由**，不做直接回答。

---

## 路由架构

```
┌─────────────────────────────────────────────────────────────┐
│                      用户任务输入                            │
└─────────────────────────┬───────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────┐
│                    CEO 智能体 (路由决策层)                    │
│  ┌─────────────────────────────────────────────────────┐    │
│  │ 1. 任务理解 (LLM)                                    │    │
│  │ 2. 意图分类                                          │    │
│  │ 3. 复杂度评估                                        │    │
│  │ 4. 路由决策                                          │    │
│  └─────────────────────────────────────────────────────┘    │
└─────────────────────────┬───────────────────────────────────┘
                          │
          ┌───────────────┼───────────────┐
          ▼               ▼               ▼
    ┌──────────┐    ┌──────────┐    ┌──────────┐
    │   CFO    │    │   CTO    │    │  营销总监 │
    └──────────┘    └──────────┘    └──────────┘
          │               │               │
          └───────────────┼───────────────┘
                          ▼
                    结果汇总层
                          │
                          ▼
                    返回给用户
```

---

## 路由规则表

### 第一层：部门路由

| 关键词模式 | 路由目标 | 置信度阈值 |
|-----------|---------|-----------|
| `财务`, `预算`, `成本`, `资金`, `投资`, `报表` | CFO | 0.85 |
| `技术`, `开发`, `系统`, `架构`, `Bug`, `部署` | CTO | 0.85 |
| `营销`, `推广`, `品牌`, `流量`, `广告`, `内容` | 营销总监 | 0.85 |
| `销售`, `客户`, `线索`, `订单`, `合同` | 销售经理 | 0.85 |
| `招聘`, `员工`, `薪资`, `考勤`, `绩效` | HR经理 | 0.85 |
| `采购`, `供应商`, `库存`, `物流` | 运营经理 | 0.85 |

### 第二层：子任务路由（示例：CTO）

| 关键词模式 | 路由目标 | 置信度阈值 |
|-----------|---------|-----------|
| `Bug`, `错误`, `故障`, `宕机` | 运维工程师 | 0.80 |
| `开发`, `功能`, `需求` | 开发工程师 | 0.80 |
| `架构`, `重构`, `性能` | 架构师 | 0.80 |
| `安全`, `漏洞`, `渗透` | 安全工程师 | 0.80 |

### 第三层：任务类型路由

| 任务类型 | 处理方式 |
|---------|---------|
| **信息查询** | 直接查询 → 格式化返回 |
| **数据分析** | 获取数据 → 分析 → 可视化 |
| **内容生成** | 模板选择 → 生成 → 审核 |
| **流程审批** | 检查规则 → 自动审批/上报 |
| **系统操作** | 权限检查 → 执行 → 记录日志 |

---

## 路由决策流程

```typescript
interface TaskRoutingResult {
  taskId: string;
  mainAgent: Agent;
  subTasks: SubTaskAssignment[];
  complexity: 'simple' | 'medium' | 'complex';
  requiresApproval: boolean;
  estimatedTime: number; // 分钟
}

async function routeTask(userInput: string): Promise<TaskRoutingResult> {
  // Step 1: 任务理解
  const understanding = await understandTask(userInput);
  
  // Step 2: 复杂度评估
  const complexity = assessComplexity(understanding);
  
  // Step 3: 任务分解（如需要）
  const subTasks = complexity === 'complex' 
    ? await decomposeTask(understanding)
    : [understanding];
  
  // Step 4: 路由匹配
  const assignments = await Promise.all(
    subTasks.map(task => matchAgent(task))
  );
  
  // Step 5: 审批需求判断
  const requiresApproval = assignments.some(a => a.requiresApproval);
  
  return {
    taskId: generateTaskId(),
    mainAgent: assignments[0].agent,
    subTasks: assignments,
    complexity,
    requiresApproval,
    estimatedTime: calculateEstimatedTime(assignments)
  };
}
```

---

## 任务分解策略

### 简单任务 (Simple)

**特征**：
- 单一意图
- 单一部门
- 明确的执行路径

**示例**：
```
用户: "查询本月销售总额"
路由: CEO → 销售经理 → 查询数据 → 返回
```

### 中等任务 (Medium)

**特征**：
- 单一意图
- 需要跨部门协作
- 或需要多步操作

**示例**：
```
用户: "分析营销活动效果并给出改进建议"
路由: CEO → 营销总监 (分析效果)
           ↓
       营销总监 → 数据分析师 (获取数据)
           ↓
       营销总监 (生成建议) → CEO → 用户
```

### 复杂任务 (Complex)

**特征**：
- 多意图
- 多部门协作
- 需要任务分解

**示例**：
```
用户: "制定下季度业务增长计划，包括营销预算和技术支持方案"
分解:
  子任务1: 制定营销预算 → CFO + 营销总监
  子任务2: 制定技术支持方案 → CTO
  
执行:
  并行执行子任务1和子任务2
      ↓
  CEO 汇总结果
      ↓
  返回完整计划给用户
```

---

## 路由规则配置文件

```yaml
# config/routing_rules.yaml

routing_rules:
  # 财务相关
  - patterns:
      - "预算"
      - "成本"
      - "支出"
      - "收入"
      - "利润"
      - "财务报表"
    agent: cfo
    confidence_threshold: 0.85
    
  - patterns:
      - "投资"
      - "融资"
      - "资金"
    agent: cfo
    confidence_threshold: 0.85
    requires_approval: true
    
  # 技术相关
  - patterns:
      - "Bug"
      - "错误"
      - "故障"
      - "宕机"
    agent: cto
    sub_route: dev_ops
    confidence_threshold: 0.80
    
  - patterns:
      - "架构"
      - "重构"
      - "性能优化"
    agent: cto
    sub_route: architect
    confidence_threshold: 0.80
    
  # 营销相关
  - patterns:
      - "营销活动"
      - "推广"
      - "广告投放"
    agent: marketing_director
    confidence_threshold: 0.85
    
  - patterns:
      - "内容创作"
      - "文案"
      - "视频"
    agent: marketing_director
    sub_route: content_team
    confidence_threshold: 0.80
    
  # 销售相关
  - patterns:
      - "客户"
      - "线索"
      - "跟进"
    agent: sales_manager
    confidence_threshold: 0.85
    
  - patterns:
      - "合同"
      - "报价"
    agent: sales_manager
    requires_approval: true
    
  # HR相关
  - patterns:
      - "招聘"
      - "面试"
    agent: hr_manager
    sub_route: recruitment
    confidence_threshold: 0.80
    
  - patterns:
      - "薪资"
      - "绩效"
      - "考勤"
    agent: hr_manager
    confidence_threshold: 0.85

# 默认路由
default_agent: ceo

# 降级策略
fallback:
  - confidence_below: 0.5
    action: ask_user_clarification
  - no_match:
    action: route_to_ceo
```

---

## 人机交互确认

借鉴 gstack 的 `AskUserQuestion` 格式：

### 场景1：路由不明确

```typescript
// 当置信度低于阈值时
async function askRoutingClarification(task: string, candidates: Agent[]) {
  const question = {
    context: `您提到"${task}"，我需要确认应该由哪个部门处理。`,
    options: candidates.map(a => ({
      label: `${a.name} - ${a.description}`,
      value: a.id
    })),
    recommendation: candidates[0].id,
    reason: `基于关键词匹配，${candidates[0].name} 的置信度最高 (${candidates[0].confidence})`
  };
  
  return await askUserQuestion(question);
}
```

### 场景2：需要审批

```typescript
// 当任务需要人工审批时
async function askApproval(task: Task, reason: string) {
  const question = {
    context: `任务"${task.description}"需要您的审批。`,
    reason: reason,
    options: [
      { label: "批准执行", value: "approve" },
      { label: "拒绝", value: "reject" },
      { label: "修改后执行", value: "modify" }
    ],
    recommendation: "approve",
    riskLevel: task.riskLevel
  };
  
  return await askUserQuestion(question);
}
```

### 场景3：任务分解确认

```typescript
// 当任务需要分解时
async function confirmTaskDecomposition(task: string, subTasks: SubTask[]) {
  const question = {
    context: `"${task}" 是一个复杂任务，我计划分解为以下子任务：`,
    subTasks: subTasks.map(st => ({
      description: st.description,
      assignedAgent: st.agent.name,
      estimatedTime: st.estimatedTime
    })),
    options: [
      { label: "确认分解方案", value: "confirm" },
      { label: "修改分解方案", value: "modify" },
      { label: "取消", value: "cancel" }
    ],
    recommendation: "confirm"
  };
  
  return await askUserQuestion(question);
}
```

---

## 遥测与监控

### 路由遥测数据

```json
{
  "timestamp": "2024-01-15T10:00:00Z",
  "task_id": "task-001",
  "user_input_hash": "sha256:abc123",
  "routing_decision": {
    "main_agent": "marketing_director",
    "confidence": 0.92,
    "method": "keyword_match"
  },
  "execution": {
    "start_time": "2024-01-15T10:00:05Z",
    "end_time": "2024-01-15T10:00:30Z",
    "status": "success",
    "steps": 3
  },
  "feedback": {
    "user_satisfied": true,
    "response_time_ms": 25000
  }
}
```

### 路由效果监控

```typescript
interface RoutingMetrics {
  totalTasks: number;
  successfulRoutes: number;
  avgConfidence: number;
  avgExecutionTime: number;
  escalationRate: number; // 需要人工介入的比例
  userSatisfaction: number; // 1-5
}

// 按智能体统计
const agentMetrics: Record<string, RoutingMetrics> = {
  cfo: { totalTasks: 150, successfulRoutes: 145, ... },
  cto: { totalTasks: 200, successfulRoutes: 195, ... },
  marketing_director: { totalTasks: 180, successfulRoutes: 175, ... },
  ...
};
```

---

## 学习与优化

### 路由权重学习

```typescript
// 基于用户反馈调整路由权重
function learnFromFeedback(task: Task, agent: Agent, feedback: Feedback) {
  const keywords = extractKeywords(task.userInput);
  
  for (const keyword of keywords) {
    const currentWeight = getRoutingWeight(keyword, agent);
    
    if (feedback.satisfied) {
      // 正反馈：增加权重
      updateRoutingWeight(keyword, agent, currentWeight + 0.01);
    } else {
      // 负反馈：降低权重
      updateRoutingWeight(keyword, agent, currentWeight - 0.02);
    }
  }
  
  // 记录学习日志
  logLearning({
    task: task.id,
    keyword,
    agent: agent.id,
    feedback: feedback.satisfied,
    weightChange: feedback.satisfied ? +0.01 : -0.02
  });
}
```

### 新能力发现

```typescript
// 识别未被覆盖的任务类型
function discoverNewCapabilities(recentTasks: Task[]) {
  const unhandledTasks = recentTasks.filter(t => 
    t.routingConfidence < 0.5 || t.wasEscalated
  );
  
  // 聚类分析，发现新能力需求
  const clusters = clusterByIntent(unhandledTasks);
  
  for (const cluster of clusters) {
    if (cluster.size > 10) { // 超过10次未处理
      suggestNewCapability({
        suggestedName: cluster.commonIntent,
        suggestedKeywords: cluster.keywords,
        sampleTasks: cluster.tasks.slice(0, 5)
      });
    }
  }
}
```

---

## 实现 Roadmap

### Phase 1: 基础路由 (Week 1-2)
- [ ] 实现关键词路由
- [ ] 创建基础路由规则配置
- [ ] 实现简单任务执行流程

### Phase 2: 智能路由 (Week 3-4)
- [ ] 添加语义相似度路由
- [ ] 实现混合路由策略
- [ ] 添加任务分解能力

### Phase 3: 协作路由 (Week 5-6)
- [ ] 实现多智能体协作
- [ ] 添加跨部门任务协调
- [ ] 实现结果汇总机制

### Phase 4: 学习优化 (Week 7-8)
- [ ] 添加遥测系统
- [ ] 实现反馈学习
- [ ] 持续优化路由权重
