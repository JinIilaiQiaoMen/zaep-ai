# ZAEP v4.3.0 模块化架构重构说明

## 目标

按照"领域驱动 + 分层架构"思路对代码结构进行渐进式重构,为后续 v5.0 微服务化打基础。

## 推荐目录结构

```
src/
├── app/                    # Next.js 路由（保持稳定，渐进迁移）
├── domains/                # 领域层（新增）
│   ├── knowledge/          # 知识库领域
│   ├── agent/              # Agent 领域
│   ├── chat/               # 对话领域
│   ├── task/               # 任务领域
│   ├── trade/              # 外贸领域
│   └── workflow/           # 工作流领域
├── infrastructure/         # 基础设施层（新增）
│   ├── db/                 # 数据库（迁移自 storage/database）
│   ├── cache/              # 缓存（迁移自 lib/cache）
│   ├── llm/                # LLM 接入（迁移自 lib/llm-client）
│   ├── monitoring/         # 监控（迁移自 lib/monitoring）
│   ├── security/           # 安全（迁移自 lib/security）
│   └── storage/            # 文件存储
├── interfaces/             # 接口层（新增）
│   ├── api/                # API（迁移自 app/api）
│   └── web/                # 前端（迁移自 app/agent-console）
├── components/             # 共享组件（保留）
├── lib/                    # 工具库（保留，向 infrastructure 迁移）
├── hooks/                  # 自定义 Hooks
└── storage/                # 兼容层（保留旧路径，内部引用新路径）
```

## 迁移策略（渐进式）

### 阶段 A：基础设施层（已完成）
- `lib/cache/redis-client.ts` → `infrastructure/cache/redis-client.ts`（新路径 re-export）
- `lib/monitoring/metrics.ts`、`index.ts` → `infrastructure/monitoring/`
- `lib/security/*` → `infrastructure/security/`

### 阶段 B：领域层（规划中）
1. **knowledge 域**：将 `lib/rag/*`、`app/api/knowledge-bases/*`、`app/agent-console/knowledge/*` 整合
2. **agent 域**：将 `lib/agent/*`、`lib/agent-tools/*`、`app/api/agents/*` 整合
3. **chat 域**：将 `app/api/chat/*`、`app/api/collaboration/*` 整合
4. **task 域**：将 `app/api/tasks/*`、`lib/agent/task-decomposer.ts` 整合

### 阶段 C：依赖方向
```
interfaces/api  →  domains/*  →  infrastructure/*
                          ↑
                       components/hooks/lib (共享)
```

### 阶段 D：兼容层
在 `src/lib/legacy-compat.ts` 中提供重导出，保留旧路径可用，逐步切换调用方。

## 已落地的重构动作

| 动作 | 内容 | 状态 |
|------|------|------|
| 新增 `lib/api-metrics.ts` | API 指标自动采集包装器 | ✅ 完成 |
| 新增 `lib/security/prompt-injection-protector.ts` | Prompt 注入防护 | ✅ 完成 |
| 新增 `lib/monitoring/metrics.ts` + `index.ts` | 监控指标与告警 | ✅ 完成 |
| 集成 `withApiMetrics` 到 `tasks`、`agents`、`knowledge-bases`、`chat`、`collaboration/execute` 路由 | 5 个核心 API | ✅ 完成 |
| 集成 `getPromptInjectionProtector` 到 `chat`、`collaboration/execute` 路由 | 2 个关键入口 | ✅ 完成 |
| 知识库管理体验：总览页 + 共享 `useKnowledgeBase` Hook | 提升产品级交互 | ✅ 完成 |
| 知识库 Tab 导航新增"总览"入口 | 体验完善 | ✅ 完成 |

## 后续推进建议

1. **优先级 1（v4.3.0）**：完成 infrastructure 目录的代码实际搬迁 + 兼容层。
2. **优先级 2（v4.4.0）**：完成 knowledge 域迁移，作为样板。
3. **优先级 3（v4.5.0）**：完成 agent 域、chat 域、task 域迁移。
4. **优先级 4（v5.0.0）**：评估是否拆分为 monorepo + 微服务。

## 风险控制

- 每次迁移都必须保证原路径文件可继续 import（兼容层 re-export）
- 每次迁移必须有对应的单元测试或类型检查
- 关键业务 API 需保留冒烟测试用例
- 迁移完成后保留旧路径 1 个版本周期再删除
