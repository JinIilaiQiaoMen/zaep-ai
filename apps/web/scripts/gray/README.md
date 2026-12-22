# 灰度上线运维约定（切线快照 / 影子双跑 / 鉴权 / 指标口径）

本目录承载「灰度写阶段」上线前后的**操作流程约定**与**外部调度脚本**。
领域规则在 `src/lib/gray/*`，落库在 `src/storage/database/grayReleaseDataManager.ts`，
此处只写「人怎么操作、调度怎么接」。

---

## 1. 切线快照：进入写阶段前必须先留存量基线

### 为什么
回滚只能回退**增量**，不能碰**存量业务单据**。若没有基线，回滚时无法区分
「老系统原有数据」与「灰度期新系统写入的数据」，会把存量一起搅乱（二次污染）。

### 流程约定（按顺序执行，缺一不可）

1. **确认租户仍在读阶段（S0/S1）**
   `GET /api/gray/stages?tenantId=<T>` —— 必须仍是 S0 或 S1。
   若已是 S2 及以上，说明基线缺失，需先人工核对后再补建。

2. **生成切线快照（运维/调度凭据）**
   ```
   POST /api/gray/cutover
   { "tenantId": "<T>", "stage": "S2", "note": "首次进入写阶段前基线" }
   ```
   快照内容：该时刻的库存物化视图（`inventory_snapshots`）+ 流水最大序号
   `ledgerMaxSeq`。**不复制业务单据**，只记录「界碑」。

3. **推进到写阶段**
   `PUT /api/gray/stages { tenantId, stage: "S2", reason }`
   或由指标闸门 `POST /api/gray/metrics { apply: true }` 自动推进。
   两种路径都会校验「跨写边界必须有快照」，缺失即拒绝（400）。

4. **放量继续（S2→S3→S4）**
   同一写阶段内的继续放量不再要求重复快照——存量/增量边界未变。

### 回滚时的边界
回滚**只调整灰度阶段与开关**（`gray_rollback_events` 只追加、不改写业务表）。
判定增量用 `gray_cutovers.ledgerMaxSeq`：
**流水序号 ≤ ledgerMaxSeq 视为存量，一律不回退；仅回退该时刻之后新系统写入的增量。**

> 若推进时快照缺失被拦截，提示为
> `租户 <T> 从 S1 进入写阶段 S2 前必须先生成切线快照（POST /api/gray/cutover）`。

---

## 2. 影子双跑：外部定时调度（接真实数据）

`scripts/gray-shadow-runner.mjs` 由系统级定时器周期性调用，或由运维手工试跑。驱动两个既有接口：
- `POST /api/gray/shadow` —— 落库本轮比对结果与逐笔差异；
- `POST /api/gray/metrics` —— 采集并落一条指标快照（`apply=false`，只记录不放量）。

脚本不做任何判定，差异率口径与闸门阈值全部在服务端，避免口径分裂。
`--dry-run` 的本地预览仅为试跑自检，最终判定一律以服务端返回为准。

### 2.1 数据源：五选一（按维度配置）

| type | 说明 | 关键字段 |
| --- | --- | --- |
| `sqlite` | 直连 SQLite 文件（better-sqlite3），ZAEP 自身库与老系统导出的 `.db` 都适用 | `dsn` / `path`、`sql` |
| `mysql` | 直连 MySQL / MariaDB（mysql2，**需先 `pnpm add mysql2`**） | `dsn`、`sql` |
| `postgres` | 直连 PostgreSQL（pg） | `dsn`、`sql` |
| `http` | 调接口，返回数组或 `{ data: [...] }` | `url`、可选 `method`/`headers`/`body`/`dataPath` |
| `file` | 读 CSV / Excel（xlsx），按 `timeColumn` 在脚本侧过滤窗口 | `path`、可选 `sheet`、`timeColumn` |

> MySQL 的 `datetime` 列与 ISO8601 参数（`...T...Z`）直接比较可能解析异常，
> 因此生成 SQL 时对 MySQL 的时间列统一用
> `STR_TO_DATE({{from}}, '%Y-%m-%dT%H:%i:%s.%fZ')` 归一化；老系统若存的是**无时区本地时间**，
> 仍需人工确认时区口径（见 §2.6）。

SQL / url / body 中可用占位符，脚本按结算窗口注入：

| 占位符 | 含义 |
| --- | --- |
| `{{from}}` | 窗口起点，ISO8601 |
| `{{to}}` | 窗口终点，ISO8601（半开区间：`>= from` 且 `< to`） |
| `{{tenantId}}` | 租户 ID |
| `{{dimension}}` | 当前维度名 |

列映射（可选，默认取 `key` / `quantity` / `amount`）：
`keyColumn`、`keyColumns` + `keySeparator`（如库存的 `sku::warehouseId`）、
`quantityColumn`、`amountColumn`、`timeColumn`、`keyPrefix`。

> ZAEP 侧 `sales_orders.createdAt`、`inventory_ledger.occurredAt`、`settlements.settledAt`
> 均为 `new Date().toISOString()` 写入的 ISO8601 文本，SQL 里直接字符串比较即可保证窗口口径正确。
> 老系统若是 `YYYY-MM-DD HH:MM:SS`，请在 SQL 里用 `datetime()`/`strftime()` 归一化后再比较。

### 2.2 第一步：探查老系统，生成配置草稿

不要凭印象猜表名和列名。`scripts/gray/inspect-legacy.mjs` 连上老系统库（**只读**），
列出表 / 列 / 行数 / 抽样，用启发式规则猜出三个维度的主键、金额、时间列，并直接生成 `sources.json` 草稿：

```sh
# 老系统是 SQLite
node scripts/gray/inspect-legacy.mjs --dsn /path/to/legacy-erp.db

# 老系统是 MySQL / PostgreSQL（按 DSN 前缀自动识别方言）
node scripts/gray/inspect-legacy.mjs --dsn "mysql://user:pass@127.0.0.1:3306/erp"
node scripts/gray/inspect-legacy.mjs --dsn "postgres://user:pass@127.0.0.1:5432/erp"

# 确认报告无误后落盘
node scripts/gray/inspect-legacy.mjs --dsn ... --out scripts/gray/sources.json
```

它会：把老系统表名（含 `t_` / `tb_` / `erp_` 前缀）、列名与常见业务命名做匹配，
给出每个维度的候选表、得分、备选与 SQL，并对缺时间列 / 缺金额列 / 时间列为数值型等
情况给出 ⚠ 警告。**生成的映射务必人工复核**——启发式只是省掉翻库的力气，不是替你拍板。

常用参数：`--type`（覆盖方言判断）、`--tables`、`--sample`、`--shadow-dsn`、`--out`、`--json`、`--help`。

### 2.3 第二步：预检，别拿错口径去跑正式轮

生成配置后先预检：只连数据源、跑各维度查询、报告行数与金额/数量是否取到，**不比对、不落库**。

```sh
node scripts/gray-shadow-runner.mjs --config scripts/gray/sources.json \
  --from 2026-09-01T00:00:00+08:00 --to 2026-10-01T00:00:00+08:00 --check
```

输出会逐维度列出主路径/影子两侧的「记录数、带金额条数、带数量条数、键样例」，
并对「主路径无数据（窗口或时间列可疑）」「金额数量全为空（列名映射错）」「影子无数据」给出 ⚠。
预检不需要 `GRAY_OPS_TOKEN`。

另外 `scripts/gray/sources.selfcheck.json` 两侧都指向 ZAEP 自身库，用于验证链路是否通畅：

```sh
node scripts/gray-shadow-runner.mjs --config scripts/gray/sources.selfcheck.json \
  --days 3650 --dry-run --export-csv data/reports/gray
```

自检预期：三维度差异数均为 **0**。若不为 0，先修列映射/取数口径，再接真实老系统。

### 2.4 第三步：试跑，再交调度

```sh
# 试跑：只抽取 + 本地预览 + 导出差异，不落库
node scripts/gray-shadow-runner.mjs \
  --config scripts/gray/sources.json \
  --from 2026-09-01T00:00:00+08:00 --to 2026-10-01T00:00:00+08:00 \
  --export-csv data/reports/gray --dry-run

# 正式一轮（跑满一个结算周期后由调度器驱动）
node scripts/gray-shadow-runner.mjs \
  --config scripts/gray/sources.json \
  --from 2026-09-01T00:00:00+08:00 --to 2026-10-01T00:00:00+08:00
```

常用参数：`--config`、`--from/--to/--days`、`--dimensions`、`--tenant`、
`--export-csv`、`--epsilon`、`--note`、`--check`、`--dry-run`、`--summary`、`--help`。

导出的差异 CSV（`shadow-diff-<维度>-<时间戳>.csv`，带 BOM，Excel 直开）字段：
`key, dimension, type, typeLabel, primaryQuantity, shadowQuantity, quantityDiff,
primaryAmount, shadowAmount, amountDiff, detail`。
`type` 三类：`missing_in_shadow`（新系统漏记）、`missing_in_primary`（新系统多记，最危险，优先核对）、`value_mismatch`（数值不一致）。

### 2.5 部署方式（二选一）

**crontab**（每 15 分钟）：
```sh
sudo cp apps/web/scripts/gray/zaep-gray-shadow.cron /etc/cron.d/zaep-gray-shadow
sudo install -m 600 /dev/null /etc/zaep/gray.env   # 填入下方变量
```

**systemd timer**：
```sh
sudo cp apps/web/scripts/gray/zaep-gray-shadow.{service,timer} /etc/systemd/system/
sudo systemctl enable --now zaep-gray-shadow.timer
```

### 必需环境变量（`/etc/zaep/gray.env`，600 权限，完整样例见 `gray.env.example`）
| 变量 | 说明 |
| --- | --- |
| `ZAEP_BASE_URL` | 服务地址，默认 `http://127.0.0.1:5002` |
| `GRAY_OPS_TOKEN` | 机器调用令牌，须与服务端一致（试跑可省） |
| `GRAY_SHADOW_SOURCE_CONFIG` | 数据源配置 JSON 路径（推荐，见 `sources.example.json`） |
| `GRAY_SHADOW_WINDOW_FROM` / `_TO` / `_DAYS` | 结算周期窗口；留空默认最近 30 天 |
| `GRAY_SHADOW_DIMENSIONS` | 参与维度，默认 `inventory,order,finance` |
| `GRAY_SHADOW_TENANT_ID` | 指标快照归属租户，默认 `default` |
| `GRAY_SHADOW_EXPORT_DIR` | 差异 CSV 导出目录（可选） |
| `GRAY_SHADOW_PRIMARY_URL` / `GRAY_SHADOW_SHADOW_URL` | 兼容模式：未配 `SOURCE_CONFIG` 时的接口取数 |

失败**非零退出**，由调度器告警——静默成功会让「双跑没在跑」被误判为「没有差异」。

### 2.6 接老系统时的两个坑

**① 时区口径**：`{{from}}`/`{{to}}` 注入的是 UTC 的 ISO8601（`...T...Z`）。
- ZAEP 侧存的就是 `toISOString()`，口径一致，直接比较即可。
- 老系统若存**无时区的本地时间**（`YYYY-MM-DD HH:MM:SS`，很常见），直接用 UTC 参数比会整体偏移一个时区，
  月末对账在窗口边界上会多算/漏算。请在 SQL 里显式换算，例如 MySQL：
  `created_at >= CONVERT_TZ({{from}}, '+00:00', '+08:00')`；
  SQLite：`datetime({{from}}, '+8 hours')`。**先用 `--check` 比对两侧行数是否合理，再信差异率。**
- 若把窗口按本地时间传入（`--from 2026-09-01T00:00:00+08:00`），脚本会转成 UTC 注入，
  所以真正的对齐点仍在 SQL 的换算上。

**② SQLite 的 WAL 未 checkpoint**：ZAEP 与不少老系统用 WAL 模式，最新数据在 `xxx.db-wal` 里。
若你「拷一个 `.db` 文件到别处分析」，会拿到过期甚至空表。要复制就用 SQLite 自己导出：
```sh
sqlite3 legacy.db "VACUUM INTO '/tmp/legacy-snapshot.db'"
```
（`inspect-legacy.mjs` / runner 都是直接读原库、连带 WAL 一起读，不存在这个问题。）

---

## 3. 鉴权收敛：`/api/gray/*` 写操作需运维凭据

| 接口 | 方法 | 凭据 |
| --- | --- | --- |
| `/api/gray/flags` | PUT | 运维角色 或 服务令牌 |
| `/api/gray/stages` | PUT | 运维角色 或 服务令牌 |
| `/api/gray/rollback` | POST / PATCH | 运维角色 或 服务令牌 |
| `/api/gray/metrics` | POST | 运维角色 或 服务令牌 |
| `/api/gray/cutover` | POST | 运维角色 或 服务令牌 |
| `/api/gray/shadow` | POST | 运维角色 或 服务令牌 |

- **运维角色**：`OPS_ROLES`，默认 `super_admin,admin`，可用 `GRAY_OPS_ROLES` 覆盖。
- **服务令牌**：请求头 `x-gray-ops-token`，取值须等于服务端 `GRAY_OPS_TOKEN`。
  未配置 `GRAY_OPS_TOKEN` 时机器调用也必须走人工登录，避免「无凭据后门」。
- 未登录/无凭据 → 401；角色不足 → 403。

---

## 4. 指标口径（放量闸门）

`collectMetrics` 直接读既有业务表，不额外埋点：

| 指标 | 口径 | 依赖表 |
| --- | --- | --- |
| 订单处理成功率 | (shipped + completed) / 全部订单 | `sales_orders` |
| 库存差异率 | 对账不一致 SKU / 参与对账 SKU；无对账数据时回落影子双跑口径 | `inventory_reconciliation_runs` → `gray_shadow_runs` |
| 财务对账差异率 | 未核销金额 / 总结算金额 | `settlements`、`settlement_allocations` |
| 接口错误率 | 失败调用 / 总调用 | `ai_model_call_logs` |
| 补单数量 | 待处理双写死信条数 | `gray_dead_letters` |

### 依赖表与迁移
- `ai_model_call_logs`：随 **0001_baseline** 建立。
- `inventory_reconciliation_runs`：随 **0006_inventory_ledger** 建立。
- `sales_orders` / `purchase_orders` / `shipments` / `settlements` / `settlement_allocations`：
  随 **0007_trade_closure** 建立。
- **老库补跑**：确保 `_migrations` 中已应用 `0001`、`0006`、`0007`；未建表时查询走
  `safeQuery/safeAllQuery` 兜底为 0，**不误判为失败**（灰度看板不因缺表整体 500）。

### ⚠️ 口径校准前提
- **订单成功率**分母含「在建订单」，故必须**跑满一个结算周期**才有意义
  （否则在建订单拉低成功率，触发误回滚）。
- **库存差异率**与**财务对账差异率**的最终数值，需在**接真实数据跑满一个结算周期后**，
  与财务/仓配的月度对账结果逐笔核对，确认口径一致后再据此放量。
  在此之前以影子双跑差异率作为主要参考。
