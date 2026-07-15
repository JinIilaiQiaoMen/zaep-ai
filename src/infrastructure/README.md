# 基础设施层（Infrastructure Layer）

为领域层提供通用技术能力：

- `cache/` 缓存（Redis 客户端）
- `db/` 数据库（SQLite / Drizzle ORM）
- `llm/` 大语言模型接入
- `monitoring/` 监控与告警
- `security/` 安全（Prompt 注入、内容安全、PII 检测）
- `storage/` 文件存储

## 迁移说明

本层为新代码，初期通过 re-export 兼容旧路径 `src/lib/...`。
后续 v4.4+ 将逐步把实现搬迁到本目录下，旧路径仅保留 re-export。
详见 `docs/ZAEP_v4.3.0_模块化架构重构说明.md`。
