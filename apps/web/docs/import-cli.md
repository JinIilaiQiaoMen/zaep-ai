# ZAEP 一次性迁移与数据导入 CLI（p6）

> 最后验证：2026-11-23（Node 20.20.2 容器 zaep-node20-test / PostgreSQL 16 容器 zaep-pg-test）
>
> 适用脚本：`scripts/migrate-postgres.mjs⟫、`scripts/import-cli.mjs⟫、`scripts/import/*⟫

本目录工具只用于**一次性迁移**，不进入 Next.js 请求路径、不在运行时执行 DDL。
源数据（`apps/web/data⟫ 或冻结快照）全程只读；S3/MinIO 不可用时使用 `--skip-s3⟫ 并明确列出未验证项。

---

## 1. PostgreSQL 迁移 CLI：scripts/migrate-postgres.mjs

纯 Node 20 ESM，可直接 `node scripts/migrate-postgres.mjs⟫ 执行，也是 Docker Compose 一次性 migrate 服务的入口。

| 能力 | 说明 |
| --- | --- |
| 迁移清单 | **动态**解析 `src/lib/db/postgres-migrations.ts⟫ 的 `POSTGRES_MIGRATIONS⟫（单一事实来源），再读取 `drizzle/*.sql⟫；新增版本化迁移无需改本 CLI |
| 一致性 | 与 TS 入口相同：迁移记录表 `_migrations⟫、checksum = `sha256(SQL 文件 UTF-8 原文)⟫、advisory lock key = `zaep_postgres_schema_migrations⟫ |
| 幂等 | 已应用迁移跳过；重复执行 no-op；已应用 checksum 与当前文件不一致时报错，禁止修改历史迁移 |
| 失败语义 | 单个迁移的 SQL 与迁移记录同事务提交，失败 ROLLBACK 并以非 0 退出；不会留下半迁移状态 |
| `--status⟫ | 只读打印已应用迁移与待应用迁移，不建表、不写入 |
| `--dry-run⟫ | 只校验文件/checksum/待应用列表，不写库 |
| `--drizzle-dir⟫ | 指定 SQL 目录（测试/演练用） |

退出码：`0⟫ 成功；`1⟫ 迁移/校验失败；`2⟫ 环境或配置错误（如缺少 `DATABASE_URL⟫）。
输出与异常信息均不打印连接串与密钥。

```sh
node scripts/migrate-postgres.mjs                 # 应用未执行迁移（幂等）
node scripts/migrate-postgres.mjs --status        # 只读查看
node scripts/migrate-postgres.mjs --dry-run       # 只校验
```

交叉验证：先跑 CLI 再跑 TS 入口 `runPostgresMigrations⟫ 为 no-op，两边迁移记录 id/checksum 完全一致
（`tests/integration/import-cli.test.ts⟫ 的 p6-1 用例覆盖，包含 checksum 篡改回滚用例）。

---

## 2. 导入 CLI：scripts/import-cli.mjs

### 2.1 用法

```sh
# 1) 试运行（不连接数据库、不写库）：统计源、目标映射、预测冲突
node scripts/import-cli.mjs dry-run --source <源目录> [--report report.json]

# 2) 正式导入（需要 DATABASE_URL；建议先 dry-run）
node scripts/import-cli.mjs apply --source <源目录> --skip-s3 \
  --report apply.json --conflicts conflicts.json [--batch-size 200]

# 3) 核验（只读）
node scripts/import-cli.mjs verify --source <源目录> --skip-s3 \
  --report verify.json --conflicts conflicts.json
```

退出码：`0⟫ 成功；`1⟫ 域错误（未知源/未知表/映射失败）；`2⟫ 环境错误（缺 DATABASE_URL/S3 配置）；
`3⟫ apply 已完成但存在冲突/拒绝记录（需人工确认，未覆盖任何已导入数据）；`4⟫ verify 未通过。

参数：`--source⟫（默认 `apps/web/data⟫，也可传冻结快照目录）、`--report⟫、`--conflicts⟫、
`--skip-s3⟫、`--batch-size⟫（默认 200，批次内业务记录 + 映射同事务）、`--dimension⟫（默认 `EMBEDDING_DIMENSION⟫ 或 768）。

### 2.2 源只读与一致性快照

- SQLite 用 better-sqlite3 `readonly: true, fileMustExist: true⟫ 打开；JSON/对象文件只读读取，绝不写回；
- 复用 `scripts/migration-source.mjs⟫ 的 `classifySourcePath⟫：未知源文件/未知源表**必须让 dry-run 失败**，不静默跳过；
  快照目录中的 `manifest.json⟫ 与 p1 的 `api-baseline.json⟫ 属于工具产物，显式排除并计入报告；
- 生产导入建议先用 p1 `createSourceSnapshot⟫ 对主库/向量库做一致性强快照，再 `--source <快照目录>⟫；
  真实 `apps/web/data⟫ 只做 dry-run（报告中带源文件 SHA-256 清单与源树 hash，前后一致证明只读）。

### 2.3 导入顺序与目标

| 顺序 | 源 | 目标 |
| --- | --- | --- |
| 1 | users.json / organizations.json | users / organizations |
| 2 | zaep.db platform_accounts + accounts.json accountLinks | platform_accounts（accountLinks 追加进 metadata，p3 设计） |
| 3 | accounts.json accounts（镜像） | platform_accounts（冲突时进清单，不覆盖） |
| 4 | zaep.db agents / tasks / knowledge_bases | 同名表 |
| 5 | knowledge_bases.json（镜像） | knowledge_bases（冲突时进清单） |
| 6 | chat_sessions / conversation_* / task_deliverables / documents | 同名表 |
| 7 | knowledge_documents.json / doc_versions.json / audit-logs.json / conversations.json | documents / document_versions / audit_logs / conversations |
| 8 | crawler / data_sources / analysis_reports / ai_model_call_logs / workflows / workflow_* / agent_api_configs / seed_status / auto_saves | 同名表（历史双重编码 JSON 与秒级 epoch 已解码/转换） |
| 9 | 交易/库存/发货/财务/灰度（zaep.db） | trade_* / inventory_* / sales_* / purchase_* / shipments / finance_* / gray_* |
| 10 | HR/资产（zaep.db） | departments / employees / attendance / leave / performance / salary / job_* / assets |
| 11 | 低频 JSON（ai-models、datasource-configs、agent_configs、user_activity、publish_*、marketing、supply_chain 等） | app_state_records：`ai.model.configs⟫ / `datasource.configs⟫ 与 `import.archive.*⟫ 归档集合 |
| 12 | vector-store.db（vectors_<collection> / keyword_index_<collection>） | rag_vectors / rag_keyword_index（Float32 -> bytea，collection 列） |
| 13 | knowledge_vectors.json（768 维向量） | rag_vectors（collection = knowledgeBaseId，缺省 kb_default） |
| 14 | agent_skills / reports / test-files / uploads 对象文件 | storage_objects + S3（`--skip-s3⟫ 时只记录待上传清单） |

字段映射规则：camelCase -> snake_case；目标 jsonb 列解析历史文本 JSON（SQLite 中双重编码 JSON 已解两次）；
目标 timestamptz 统一转 ISO（历史 workflow 表为秒级 epoch，已 ×1000）；布尔/数值按目标类型归一。
**源字段无目标列时必须显式 ignore/override**，否则 dry-run 报错，避免静默丢字段。

### 2.4 幂等、冲突与拒绝

- 稳定源键：SQLite 主键 / JSON 记录 id / 对象文件相对路径；内容 hash：目标载荷稳定序列化后的 sha256；
- 每条源记录在 `app_state_records⟫ 的 `import.manifest⟫ 集合记录一行映射（数据集 + 源键 + 目标表/主键 + hash + 状态），
  与业务写入**同一事务**提交；进程被 kill 后已提交批次保留，重跑自动跳过；
- 已导入且 hash 相同 -> skip；**同键不同 hash -> 冲突清单，不做 last-write-wins、不覆盖已导入数据**；
- 计划内跨数据集重复目标键（例：SQLite 权威知识库 vs `knowledge_bases.json⟫ 镜像、平台账号 JSON 镜像）同样进冲突清单；
- 拒绝清单：无法安全迁移的源记录（例：`knowledge_vectors.json⟫ 中历史被清空的 0 维向量）显式拒绝并写原因，不伪造数据；
- 冲突/拒绝清单为 JSON 文件（默认临时目录，可用 `--conflicts⟫ 指定），含 dataset / sourceKey / target / reason / hash。

### 2.5 verify 校验项

1. `source-classification⟫：源分类率 100%，未知源为 0；
2. `dataset-conservation⟫：每个数据集「源记录数 = 导入映射 + 冲突 + 拒绝 + 归并重复」，差额为零；映射中不得存在源已不存在的记录；
3. `target-rows⟫：按映射主键回查目标行真实存在，数量一致；
4. `foreign-orphans⟫：外键孤儿与源侧既有孤儿数一致（迁移保真），新增孤儿为 0；
5. `inventory-decimal⟫：库存流水/快照/商品库存六位小数汇总与源一致；
6. `idempotency-keys⟫：交易/库存幂等键唯一；
7. `vector-dimension⟫：rag_vectors 全部为 Float32 维度字节数（768*4=3072B）且 collection 数量与源一致；
8. `file-sha256⟫：`--skip-s3⟫ 时列出未验证对象数；未跳过时下载对象核对 SHA-256 与大小；
9. `conflict-review⟫：冲突/拒绝清单每条均有原因且数据集已登记。

---

## 3. 冻结快照实测（2026-11-23，容器内 /tmp/zaep-frozen-source，即 p1 冻结快照副本）

- 源分类：源文件 59 个（导入 53 / 排除 6 / 未知 0）；数据集 97 个；源记录 11458；文件对象 27 个（223,386 B）；源树 sha256 = `6f176782…e1a8⟫；
- dry-run：预测目标键冲突 3 条（平台账号 JSON 镜像 1 + 知识库 JSON 镜像 2），未写库；
- apply `--skip-s3⟫：插入 11357、跳过 0、冲突 3、拒绝 64（均为 JSON 中 0 维历史向量）、S3 跳过 27，耗时约 7.5s，退出码 3（有冲突/拒绝，需人工确认）；
- 关键目标表：users 5、organizations 1、platform_accounts 1、agents 62、tasks 13、knowledge_bases 2、chat_sessions 33、
  crawler_tasks 16、crawler_results 304、diligence_reports 23、documents 29、audit_logs 89、trade_customers 88、trade_orders 34、
  trade_suppliers 3、trade_products 1、workflows 3、workflow_executions 13、workflow_step_executions 32、
  rag_vectors 243（common 230 + kb_default 13，全部 3072B）、rag_keyword_index 10332、storage_objects 0（--skip-s3）；
  app_state_records 11411（含 import.manifest 映射 11384 + 低频归档 27）；
- verify：9 项全部通过；库存六位小数汇总：流水 0 / 快照 0 / 商品库存 2450.000000（与源一致）；无新增外键孤儿；
- 二次 apply：插入 0、跳过 11384、冲突 3、拒绝 64，行数不变（幂等）；
- 源快照 hash 在 dry-run / apply / verify 前后一致（`6f176782…e1a8⟫），证明工具只读。

冲突清单样例（JSON 镜像与 SQLite 权威不一致，保留 SQLite 行、不覆盖）：

```json
{
  "dataset": "knowledge_bases_json",
  "sourceKey": "kb_default",
  "target": "table|knowledge_bases|{\"id\":\"kb_default\"}",
  "reason": "源内同一目标键存在不同内容（与数据集 knowledge_bases 冲突），按不做 last-write-wins 约定进入清单",
  "existingHash": "278ebcba…7c7e6",
  "incomingHash": "c5badd43…90dcc6"
}
```

拒绝清单样例：

```json
{ "dataset": "rag_vectors_json", "sourceKey": "1783281552073-chunk-0", "reason": "源向量为空（维度 0），无法在保持维度的前提下迁移" }
```

---

## 4. 未验证项与风险

- **S3/MinIO 未验证**：本机无法拉取 MinIO 镜像，集成测试统一 `--skip-s3⟫；对象上传、下载 SHA-256、storage_objects 落库、
  失败补偿删除等真实 S3 路径未在本机验证。`--skip-s3⟫ 时仅记录待上传清单（manifest 状态 `s3_skipped⟫），不会假成功；
  具备 MinIO 的环境请用不带 `--skip-s3⟫ 的 apply/verify 补验（S3_* 配置齐全，apply 会自动上传并用 HeadObject 校验，verify 下载核对 SHA-256）。
- 低频 JSON 归档集合（`import.archive.*⟫）不在运行时 `app_state_records⟫ 白名单内：本次仅做数据保全，
  对应运行时读取路径仍待接线（属于 p3/后续范围）；`ai.model.configs⟫ / `datasource.configs⟫ 已与 p3 store 对齐。
- 历史 `knowledge_vectors.json⟫ 中 64 条 0 维向量不可迁移，进入拒绝清单；`vector-store.db⟫ 中的有效向量已完整导入。
- 真实 `apps/web/data⟫ 在 2026-11-23 晚曾被并行测试误写（audit-logs/knowledge_* 变化），因此权威演练使用 p1 冻结快照；
  p8 已计划从冻结快照恢复真实 data 后再做正式切换。
- SQLite `_migrations⟫、`test_persistence⟫ 为源迁移/测试元数据，显式排除；`metrics.json⟫、备份目录、`*.bak⟫、`browser-profiles⟫ 由分类器排除。

---

## 5. 测试

`tests/integration/import-cli.test.ts⟫（10 项，测试库 `zaep_test_5⟫，会 DROP SCHEMA public CASCADE）：

```sh
docker exec -w /workspace/apps/web \
  -e TEST_DATABASE_URL=postgresql://zaep_test:zaep_test@zaep-pg-test:5432/zaep_test_5 \
  zaep-node20-test bash -lc 'pnpm vitest run tests/integration/import-cli.test.ts --maxWorkers=1 --minWorkers=1'
```

覆盖：迁移 CLI 空库/幂等/--status/--dry-run/checksum 篡改回滚/与 TS 入口一致；导入 dry-run 不写库且真实源 hash 不变；
未知源失败；冻结快照 apply+verify（数量与源一致）；二次 apply 全 skip；篡改快照副本触发冲突清单且不覆盖已导入数据；
迁移清单动态（新增版本化迁移无需改测试/CLI）。
