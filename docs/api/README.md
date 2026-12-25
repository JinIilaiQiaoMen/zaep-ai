[规划中]

# API 概览

## 设计规范

### 1. RESTful 风格

```
GET    /api/resources          # 获取列表
GET    /api/resources/:id      # 获取详情
POST   /api/resources          # 创建资源
PUT    /api/resources/:id      # 更新资源
DELETE /api/resources/:id      # 删除资源
```

### 2. 响应格式

#### 成功响应
```json
{
  "success": true,
  "data": {
    // 响应数据
  }
}
```

#### 分页响应
```json
{
  "success": true,
  "data": {
    "items": [],
    "total": 100,
    "limit": 20,
    "offset": 0
  }
}
```

#### 错误响应
```json
{
  "success": false,
  "error": "错误信息描述"
}
```

### 3. HTTP 状态码

| 状态码 | 说明 |
|--------|------|
| 200 | 成功 |
| 201 | 创建成功 |
| 400 | 请求参数错误 |
| 401 | 未授权 |
| 403 | 禁止访问 |
| 404 | 资源不存在 |
| 500 | 服务器错误 |

---

## API 分类

### 智能体相关
- `/api/agents` - 智能体管理
- `/api/agent/chat` - 智能体对话
- `/api/agent/chat-with-tools` - 带工具的对话

### 数据采集相关
- `/api/crawler` - 采集任务管理
- `/api/crawler/agent` - 智能采集
- `/api/crawler/batch` - 批量采集
- `/api/accounts` - 平台账号管理

### 企业管理相关
- `/api/enterprise/departments` - 部门管理
- `/api/enterprise/employees` - 员工管理
- `/api/enterprise/assets` - 资产管理
- `/api/enterprise/attendance` - 考勤管理
- `/api/enterprise/leaves` - 请假管理
- `/api/enterprise/jobs` - 职位管理
- `/api/enterprise/records` - 记录管理
- `/api/enterprise/recruitment` - 招聘管理
- `/api/enterprise/organization` - 组织架构

### 知识库相关
- `/api/knowledge-bases` - 知识库管理
- `/api/knowledge-bases/search` - 知识检索
- `/api/knowledge-bases/upload-file` - 文件上传
- `/api/knowledge` - 文档管理
- `/api/documents/upload` - 文档上传

### 外贸业务相关
- `/api/trade/leads` - 线索管理
- `/api/trade/customers` - 客户管理
- `/api/due-diligence` - 客户背调
- `/api/emails/analyze-intent` - 邮件意图分析
- `/api/emails/generate-replies` - 邮件回复生成

### 智能营销相关
- `/api/marketing/analytics` - 数据分析
- `/api/marketing/cross-border` - 跨境电商
- `/api/marketing/supply-chain` - 供应链
- `/api/publish/generate` - 内容生成
- `/api/publish/content` - 内容管理

### AI能力相关
- `/api/ai/chat` - AI对话
- `/api/ai/completion` - 文本补全
- `/api/ai/embeddings` - 向量嵌入
- `/api/ai/image-understand` - 图片理解
- `/api/ai/search` - AI搜索

### 仪表盘相关
- `/api/dashboard/stats` - 统计数据
- `/api/dashboard/status` - 系统状态
- `/api/dashboard/tasks` - 任务详情

### 其他
- `/api/health` - 健康检查
- `/api/conversation-boxes` - 对话盒子
- `/api/conversations` - 对话记录
- `/api/data-sources` - 数据源
- `/api/openclaw/*` - OpenClaw集成

---

## 流式响应

对于AI对话类API，使用SSE（Server-Sent Events）流式输出：

### 请求
```http
POST /api/agent/chat
Content-Type: application/json

{
  "message": "帮我采集今日头条科技新闻",
  "history": []
}
```

### 响应
```http
Content-Type: text/event-stream
Cache-Control: no-cache
Connection: keep-alive

data: {"content": "好的"}

data: {"content": "，我来帮您"}

data: {"content": "采集今日头条"}

data: [DONE]
```

---

## 认证（待实现）

### 计划使用的认证方式

```http
Authorization: Bearer <token>
```

### API Key 认证
```http
X-API-Key: <api_key>
```

---

## 请求限制

| 类型 | 限制 |
|------|------|
| 普通API | 60次/分钟 |
| AI对话 | 20次/分钟 |
| 数据采集 | 10次/分钟 |

---

## 错误码

| 错误码 | 说明 |
|--------|------|
| INVALID_PARAMS | 参数验证失败 |
| UNAUTHORIZED | 未授权访问 |
| FORBIDDEN | 禁止访问 |
| NOT_FOUND | 资源不存在 |
| RATE_LIMIT | 请求频率超限 |
| INTERNAL_ERROR | 服务器内部错误 |
