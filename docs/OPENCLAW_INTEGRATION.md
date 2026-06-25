[部分实现]

# OpenClaw 集成文档

本文档介绍如何将 OpenClaw 作为任务调度中心，实现自动化任务调度和管理。

## 目录

- [快速开始](#快速开始)
- [API 端点](#api-端点)
- [Webhook 通知](#webhook-通知)
- [主管助手配置](#主管助手配置)
- [使用指南](#使用指南)
- [示例代码](#示例代码)
- [故障排查](#故障排查)

---

## 快速开始

### 1. 配置 OpenClaw 连接

访问 `/openclaw-integration` 页面，配置以下信息：

- **Webhook URL**: OpenClaw 接收回调通知的 URL 地址
- **API Key**: 用于身份验证的密钥
- **通知设置**: 选择要接收的通知类型

### 2. 测试连接

配置完成后，点击"测试连接"按钮验证配置是否正确。

### 3. 启用自动触发

在配置页面中，开启"自动触发"开关，允许 OpenClaw 自动触发任务执行。

---

## API 端点

### 触发任务

创建并触发一个新任务。

**端点**: `POST /api/openclaw/trigger-task`

**请求头**:
```
Content-Type: application/json
X-API-Key: your-api-key
```

**请求体**:
```json
{
  "taskId": "task-uuid",
  "title": "任务标题",
  "description": "任务描述",
  "priority": "high|medium|low",
  "assigneeIds": ["agent-1", "agent-2"],
  "autoExecute": true
}
```

**响应**:
```json
{
  "success": true,
  "message": "任务已创建并开始执行",
  "task": {
    "id": "task-uuid",
    "title": "任务标题",
    "status": "in_progress",
    "executionUrl": "http://localhost:5000/api/tasks/task-uuid/auto-execute-stream"
  }
}
```

### 查询任务状态

查询任务的执行状态。

**端点**: `GET /api/openclaw/task-status/:taskId`

**响应**:
```json
{
  "success": true,
  "task": {
    "id": "task-uuid",
    "title": "任务标题",
    "status": "completed",
    "priority": "high",
    "createdAt": "2025-01-01T00:00:00Z",
    "updatedAt": "2025-01-01T01:00:00Z",
    "results": [...]
  }
}
```

---

## Webhook 通知

系统会在任务状态变更时向配置的 Webhook URL 发送通知。

### 事件类型

- `task.created`: 任务已创建
- `task.started`: 任务开始执行
- `task.completed`: 任务执行完成
- `task.failed`: 任务执行失败

### 通知格式

```json
{
  "event": "task.completed",
  "taskId": "task-uuid",
  "status": "completed",
  "message": "任务执行完成",
  "timestamp": "2025-01-01T01:00:00Z",
  "data": {
    "title": "任务标题",
    "description": "任务描述",
    "priority": "high",
    "assignees": [...]
  }
}
```

---

## 主管助手配置

OpenClaw 可以作为项目主管助手，通过自然语言对话完成项目开发工作。

### 系统提示词

```
你是公司智能体管理系统的项目主管助手。

你的职责是帮助用户通过自然语言完成项目的开发、维护和优化。

## 核心能力

1. **代码操作**: 读取文件、创建文件、修改文件、删除文件
2. **API 调用**: 创建智能体、创建任务、查询数据、执行操作
3. **测试和验证**: 运行测试、检查构建、验证功能
4. **文档管理**: 编写文档、更新注释、生成报告

## 项目信息

- **项目名称**: 智元企业AI中台（ZAEP）
- **技术栈**: Next.js 16, React 19, TypeScript 5, PostgreSQL, Drizzle ORM
- **核心功能**: 智能体管理、任务管理、多智能体协作、知识库管理、对话系统

## 注意事项

- ✅ 始终先读取文件再修改
- ✅ 修改前确认内容准确性
- ✅ 执行命令时注意安全性
- ✅ 出现错误时提供详细诊断
- ✅ 保持代码风格一致
```

### 操作指令格式

| 指令 | 格式 | 说明 |
|------|------|------|
| 读取文件 | `READ_FILE:path/to/file.ts` | 读取指定文件内容 |
| 创建文件 | `CREATE_FILE:path/to/file.ts:content` | 创建新文件 |
| 修改文件 | `EDIT_FILE:path/to/file.ts:old:new` | 替换文件内容 |
| 删除文件 | `DELETE_FILE:path/to/file.ts` | 删除文件 |
| 执行命令 | `EXECUTE:command` | 执行 shell 命令 |
| API 调用 | `API_CALL:method:/api/endpoint:body` | 调用项目 API |

### 主要 API 端点

#### 智能体管理
- `GET /api/agents` - 获取所有智能体
- `POST /api/agents` - 创建智能体
- `PUT /api/agents/[id]` - 更新智能体
- `DELETE /api/agents/[id]` - 删除智能体
- `POST /api/agents/[id]/learn` - 智能体学习

#### 任务管理
- `GET /api/tasks` - 获取任务列表
- `POST /api/tasks` - 创建任务
- `POST /api/tasks/[id]/start` - 开始执行
- `POST /api/tasks/[id]/auto-execute` - 自动执行

#### 知识库管理
- `GET /api/knowledge-bases` - 获取知识库列表
- `POST /api/knowledge-bases` - 创建知识库
- `POST /api/knowledge-bases/upload-file` - 上传文件
- `GET /api/knowledge-bases/search` - 搜索文档

---

## 使用指南

### 访问面板

访问 `/openclaw-supervisor` 页面，可以看到：

1. **项目状态** - 显示智能体数量、任务数量、构建状态
2. **快速操作** - 常用操作的快捷按钮
3. **对话区域** - 与 OpenClaw 交互的聊天界面
4. **指令说明** - 支持的指令格式

### 使用场景

#### 场景 1: 创建新页面

**用户输入**:
```
创建一个关于页面
```

**OpenClaw 处理**:
```
## 分析
用户需要创建关于页面

## 计划
1. 检查 src/app/about 目录是否存在
2. 创建 page.tsx 文件
3. 添加页面内容
4. 测试访问

## 执行
READ_FILE:src/app/about/page.tsx
CREATE_FILE:src/app/about/page.tsx:...
EXECUTE:curl -I http://localhost:5000/about

## 结果
✅ 关于页面已创建
✅ 页面可以正常访问
```

#### 场景 2: 修复 Bug

**用户输入**:
```
修复任务列表无法删除的问题
```

**OpenClaw 处理**:
```
## 分析
任务删除功能有问题，需要检查代码

## 计划
1. 读取任务列表组件
2. 检查删除 API 路由
3. 识别问题并修复
4. 测试修复结果

## 执行
READ_FILE:src/components/TaskList.tsx
READ_FILE:src/app/api/tasks/[id]/route.ts
EDIT_FILE:src/app/api/tasks/[id]/route.ts:...
TEST:curl -X DELETE http://localhost:5000/api/tasks/test-id

## 结果
✅ 发现问题：删除路由缺少权限验证
✅ 已添加权限验证
✅ 测试通过
```

### 最佳实践

1. **明确的需求描述**
   - ✅ "创建一个用户设置页面，包含用户名修改、密码修改、通知设置"
   - ❌ "设置页面"

2. **使用具体的文件路径**
   - ✅ "读取文件:src/app/api/agents/route.ts"
   - ❌ "读取文件:agents 路由"

3. **分步骤描述复杂任务**
   - ✅ "添加用户认证功能：1.创建登录页面 2.实现登录API 3.添加会话管理"
   - ❌ "添加用户认证"

---

## 示例代码

### Node.js / JavaScript

```javascript
// 触发任务
async function triggerTask() {
  const response = await fetch('http://your-system.com/api/openclaw/trigger-task', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': 'your-api-key',
    },
    body: JSON.stringify({
      title: '分析市场数据',
      description: '分析2025年第一季度市场数据，生成报告',
      priority: 'high',
      assigneeIds: ['leader-agent-id', 'analyst-agent-id'],
      autoExecute: true,
    }),
  });

  return response.json();
}

// 查询任务状态
async function getTaskStatus(taskId) {
  const response = await fetch(`http://your-system.com/api/openclaw/task-status/${taskId}`, {
    headers: { 'X-API-Key': 'your-api-key' },
  });

  return response.json();
}
```

### Python

```python
import requests

API_KEY = 'your-api-key'
BASE_URL = 'http://your-system.com'

def trigger_task():
    url = f'{BASE_URL}/api/openclaw/trigger-task'
    headers = {
        'Content-Type': 'application/json',
        'X-API-Key': API_KEY,
    }
    data = {
        'title': '分析市场数据',
        'description': '分析2025年第一季度市场数据',
        'priority': 'high',
        'assigneeIds': ['leader-agent-id'],
        'autoExecute': True,
    }
    response = requests.post(url, headers=headers, json=data)
    return response.json()
```

### cURL

```bash
# 触发任务
curl -X POST http://localhost:5000/api/openclaw/trigger-task \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-api-key" \
  -d '{
    "title": "分析市场数据",
    "description": "分析市场数据，生成报告",
    "priority": "high",
    "assigneeIds": ["agent-1"],
    "autoExecute": true
  }'

# 查询任务状态
curl http://localhost:5000/api/openclaw/task-status/task-uuid \
  -H "X-API-Key: your-api-key"
```

---

## 故障排查

### 错误状态码

| 状态码 | 说明 |
|--------|------|
| `200 OK` | 请求成功 |
| `400 Bad Request` | 请求参数错误 |
| `401 Unauthorized` | API Key 无效或缺失 |
| `403 Forbidden` | 自动触发未启用 |
| `404 Not Found` | 任务不存在 |
| `500 Internal Server Error` | 服务器内部错误 |

### 常见问题

#### Q: 如何获取智能体 ID？
A: 在系统首页的"智能体架构"页面，点击智能体可以查看其 ID。

#### Q: autoExecute 参数是什么？
A: 设置为 `true` 时，任务创建后会自动开始执行；设置为 `false` 时，任务进入等待状态。

#### Q: 如何处理 Webhook 通知？
A: 在 OpenClaw 平台配置 Webhook 端点，接收系统发送的 JSON 格式通知。

#### Q: 任务执行失败怎么办？
A: 检查任务状态 API 返回的错误信息，查看系统日志，确认智能体配置是否正确。

---

## 安全建议

1. **保护 API Key**: 不要在客户端代码中暴露 API Key
2. **使用 HTTPS**: 在生产环境中使用 HTTPS 加密传输
3. **定期更换密钥**: 定期更换 API Key 以提高安全性
4. **限制访问范围**: 限制 API Key 的访问范围和有效期

---

## 支持

如有问题或建议，请联系技术支持团队。
