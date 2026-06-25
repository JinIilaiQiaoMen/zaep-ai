[文档有误]

# 数据库设计

## 数据库信息

- **类型**: PostgreSQL 15+
- **ORM**: Drizzle ORM
- **Schema 文件**: `src/storage/database/shared/schema.ts`

---

## 核心数据表

### 1. 智能体表 (agents)

```sql
CREATE TABLE agents (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(128) NOT NULL,
  role VARCHAR(128) NOT NULL,
  department VARCHAR(128),
  parent_id VARCHAR(36),
  description TEXT,
  system_prompt TEXT,
  capabilities JSONB,
  knowledge_base_id VARCHAR(36),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX agents_parent_id_idx ON agents(parent_id);
CREATE INDEX agents_department_idx ON agents(department);
```

| 字段 | 类型 | 说明 |
|------|------|------|
| id | VARCHAR(36) | 主键，UUID |
| name | VARCHAR(128) | 智能体名称 |
| role | VARCHAR(128) | 角色 |
| department | VARCHAR(128) | 部门 |
| parent_id | VARCHAR(36) | 上级智能体ID |
| capabilities | JSONB | 能力列表 |
| is_active | BOOLEAN | 是否启用 |

---

### 2. 知识库表 (knowledge_bases)

```sql
CREATE TABLE knowledge_bases (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(128) NOT NULL,
  type VARCHAR(20) NOT NULL,
  agent_id VARCHAR(36),
  description TEXT,
  document_count INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  modified_by VARCHAR(128),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX knowledge_bases_agent_id_idx ON knowledge_bases(agent_id);
```

---

### 3. 任务表 (tasks)

```sql
CREATE TABLE tasks (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(256) NOT NULL,
  description TEXT NOT NULL,
  assigned_agent_id VARCHAR(36),
  status VARCHAR(20) DEFAULT 'pending',
  priority VARCHAR(20) DEFAULT 'medium',
  created_by VARCHAR(128) NOT NULL,
  metadata JSONB,
  completed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX tasks_assigned_agent_id_idx ON tasks(assigned_agent_id);
CREATE INDEX tasks_status_idx ON tasks(status);
```

---

### 4. 对话记录表 (conversations)

```sql
CREATE TABLE conversations (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id VARCHAR(36) NOT NULL,
  task_id VARCHAR(36),
  user_message TEXT NOT NULL,
  agent_response TEXT,
  model_used VARCHAR(128),
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX conversations_agent_id_idx ON conversations(agent_id);
CREATE INDEX conversations_task_id_idx ON conversations(task_id);
```

---

### 5. 文档表 (documents)

```sql
CREATE TABLE documents (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name VARCHAR(256) NOT NULL,
  file_path TEXT NOT NULL,
  file_type VARCHAR(20) NOT NULL,
  file_size INTEGER NOT NULL,
  content TEXT,
  status VARCHAR(20) DEFAULT 'pending',
  knowledge_base_id VARCHAR(36),
  uploaded_by VARCHAR(128) NOT NULL,
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX documents_kb_idx ON documents(knowledge_base_id);
CREATE INDEX documents_status_idx ON documents(status);
```

---

### 6. 采集任务表 (crawler_tasks)

```sql
CREATE TABLE crawler_tasks (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(256) NOT NULL,
  target_url TEXT NOT NULL,
  task_type VARCHAR(50) NOT NULL,
  status VARCHAR(20) DEFAULT 'pending',
  config JSONB,
  result_count INTEGER DEFAULT 0,
  error TEXT,
  created_by VARCHAR(128),
  started_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX crawler_tasks_status_idx ON crawler_tasks(status);
```

---

### 7. 采集结果表 (crawler_results)

```sql
CREATE TABLE crawler_results (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id VARCHAR(36) NOT NULL,
  url TEXT NOT NULL,
  title TEXT,
  content TEXT,
  data JSONB,
  images JSONB,
  metadata JSONB,
  crawled_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX crawler_results_task_id_idx ON crawler_results(task_id);
```

---

### 8. 平台账号表 (platform_accounts)

```sql
CREATE TABLE platform_accounts (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  platform VARCHAR(50) NOT NULL,
  account_name VARCHAR(128) NOT NULL,
  account_id VARCHAR(128),
  avatar TEXT,
  status VARCHAR(20) DEFAULT 'active',
  cookies TEXT,
  cookies_json JSONB,
  token TEXT,
  refresh_token TEXT,
  token_expires_at TIMESTAMP WITH TIME ZONE,
  api_key TEXT,
  api_secret TEXT,
  permissions JSONB,
  features JSONB,
  last_used_at TIMESTAMP WITH TIME ZONE,
  last_sync_at TIMESTAMP WITH TIME ZONE,
  auto_sync BOOLEAN DEFAULT FALSE,
  sync_interval INTEGER DEFAULT 3600,
  metadata JSONB,
  created_by VARCHAR(128),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX platform_accounts_platform_idx ON platform_accounts(platform);
CREATE INDEX platform_accounts_status_idx ON platform_accounts(status);
```

---

### 9. 智能体API配置表 (agent_api_configs)

```sql
CREATE TABLE agent_api_configs (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id VARCHAR(36) NOT NULL,
  name VARCHAR(128) NOT NULL,
  type VARCHAR(20) DEFAULT 'REST',
  url TEXT NOT NULL,
  method VARCHAR(10) DEFAULT 'GET',
  headers JSONB,
  query_params JSONB,
  body_template TEXT,
  auth_type VARCHAR(20),
  auth_config JSONB,
  description TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  timeout INTEGER DEFAULT 30000,
  retry_count INTEGER DEFAULT 0,
  rate_limit INTEGER DEFAULT 60,
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX agent_api_configs_agent_id_idx ON agent_api_configs(agent_id);
```

---

### 10. API执行日志表 (api_execution_logs)

```sql
CREATE TABLE api_execution_logs (
  id VARCHAR(36) PRIMARY KEY DEFAULT gen_random_uuid(),
  api_config_id VARCHAR(36) NOT NULL,
  task_id VARCHAR(36),
  agent_id VARCHAR(36) NOT NULL,
  request_url TEXT NOT NULL,
  request_method VARCHAR(10) NOT NULL,
  request_headers JSONB,
  request_body TEXT,
  response_status INTEGER,
  response_headers JSONB,
  response_body TEXT,
  status VARCHAR(20) NOT NULL,
  error_message TEXT,
  execution_time INTEGER NOT NULL,
  retries INTEGER DEFAULT 0,
  metadata JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX api_exec_logs_api_config_id_idx ON api_execution_logs(api_config_id);
CREATE INDEX api_exec_logs_status_idx ON api_execution_logs(status);
```

---

## 企业管理模块

### 部门表 (departments)

```sql
CREATE TABLE departments (
  id VARCHAR(36) PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  code VARCHAR(50) UNIQUE,
  parent_id VARCHAR(36),
  manager_id VARCHAR(36),
  description TEXT,
  status VARCHAR(20) DEFAULT 'active',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE
);
```

### 员工表 (employees)

```sql
CREATE TABLE employees (
  id VARCHAR(36) PRIMARY KEY,
  employee_no VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  phone VARCHAR(50),
  department_id VARCHAR(36),
  position VARCHAR(100),
  status VARCHAR(20) DEFAULT 'active',
  hire_date DATE,
  base_salary DECIMAL(12, 2),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE
);
```

### 资产表 (enterprise_assets)

```sql
CREATE TABLE enterprise_assets (
  id VARCHAR(36) PRIMARY KEY,
  asset_no VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(200) NOT NULL,
  category VARCHAR(50),
  status VARCHAR(20) DEFAULT 'available',
  department_id VARCHAR(36),
  custodian_id VARCHAR(36),
  purchase_date DATE,
  purchase_amount DECIMAL(12, 2),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

---

## 表关系图

```
agents ─────────┬── knowledge_bases
                │
                ├── tasks
                │
                ├── conversations
                │
                └── agent_api_configs ─── api_execution_logs

knowledge_bases ─── documents

crawler_tasks ─── crawler_results
      │
      └── platform_accounts

departments ─── employees
     │
     └── enterprise_assets
```

---

## 索引策略

### 主要索引
1. **外键索引** - 所有外键字段创建索引
2. **状态索引** - status 字段创建索引用于过滤
3. **时间索引** - created_at 字段创建索引用于排序
4. **唯一索引** - employee_no, email 等唯一字段

### 复合索引建议
```sql
-- 任务查询优化
CREATE INDEX tasks_status_created_idx ON tasks(status, created_at DESC);

-- 采集任务查询优化
CREATE INDEX crawler_tasks_status_created_idx ON crawler_tasks(status, created_at DESC);
```
