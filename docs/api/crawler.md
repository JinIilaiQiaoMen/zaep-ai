[部分实现]

# 数据采集 API

## 基础路径

```
/api/crawler
```

---

## 1. 获取采集任务列表

### 请求

```http
GET /api/crawler?status=completed&limit=20&offset=0
```

### 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| status | string | 否 | 任务状态：pending, running, completed, failed |
| taskType | string | 否 | 任务类型：product, article, social, api |
| limit | number | 否 | 每页数量，默认20 |
| offset | number | 否 | 偏移量，默认0 |

### 响应

```json
{
  "success": true,
  "data": {
    "tasks": [
      {
        "id": "task-uuid",
        "name": "采集今日头条科技频道",
        "targetUrl": "https://www.toutiao.com/?channel=tech",
        "taskType": "article",
        "status": "completed",
        "config": {
          "fields": ["标题", "内容", "作者", "发布时间"],
          "maxArticles": 30
        },
        "resultCount": 52,
        "error": null,
        "createdAt": "2024-03-28T20:50:36.407Z",
        "startedAt": "2024-03-28T20:50:36.407Z",
        "completedAt": "2024-03-28T20:53:38.006Z"
      }
    ],
    "total": 41,
    "limit": 20,
    "offset": 0
  }
}
```

---

## 2. 创建采集任务

### 请求

```http
POST /api/crawler
Content-Type: application/json

{
  "targetUrl": "https://example.com/products",
  "taskType": "product",
  "name": "采集商品信息",
  "config": {
    "selectors": {
      "productItem": ".product-item",
      "title": "h2.title",
      "price": ".price"
    },
    "pagination": {
      "enabled": true,
      "maxPages": 5,
      "selector": ".next"
    },
    "accountId": "account-uuid"
  }
}
```

### 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| targetUrl | string | 是 | 目标URL |
| taskType | string | 是 | 任务类型：product, article, social, api |
| name | string | 否 | 任务名称 |
| config | object | 否 | 采集配置 |
| config.selectors | object | 否 | CSS选择器配置 |
| config.pagination | object | 否 | 分页配置 |
| config.accountId | string | 否 | 关联的平台账号ID |

### 响应

```json
{
  "success": true,
  "data": {
    "id": "task-uuid",
    "name": "采集商品信息",
    "status": "pending"
  },
  "message": "采集任务已创建并开始执行",
  "accountUsed": {
    "id": "account-uuid",
    "platform": "taobao",
    "accountName": "测试店铺"
  }
}
```

---

## 3. 获取任务详情

### 请求

```http
POST /api/crawler
Content-Type: application/json

{
  "action": "getTask",
  "taskId": "task-uuid"
}
```

### 响应

```json
{
  "success": true,
  "data": {
    "id": "task-uuid",
    "name": "采集任务",
    "targetUrl": "https://example.com",
    "taskType": "article",
    "status": "completed",
    "config": {},
    "resultCount": 10,
    "error": null,
    "createdAt": "2024-03-28T00:00:00.000Z"
  }
}
```

---

## 4. 获取采集结果

### 请求

```http
POST /api/crawler
Content-Type: application/json

{
  "action": "getResults",
  "taskId": "task-uuid"
}
```

### 响应

```json
{
  "success": true,
  "data": [
    {
      "id": "result-uuid",
      "taskId": "task-uuid",
      "url": "https://example.com/article/1",
      "title": "文章标题",
      "content": "文章内容...",
      "data": {
        "author": "作者",
        "publishTime": "2024-03-28",
        "comments": "10"
      },
      "images": ["https://example.com/img.jpg"],
      "crawledAt": "2024-03-28T00:00:00.000Z"
    }
  ]
}
```

---

## 5. 导出采集结果

### 请求

```http
POST /api/crawler
Content-Type: application/json

{
  "action": "export",
  "taskId": "task-uuid"
}
```

### 响应

返回 CSV 文件，格式：

```csv
标题,内容,时间,作者,评论数
"文章标题1","文章内容...","2024-03-28","作者","10"
"文章标题2","文章内容...","2024-03-27","作者","5"
```

---

## 智能采集 API

### 基础路径

```
/api/crawler/agent
```

### 请求

```http
POST /api/crawler/agent
Content-Type: application/json

{
  "prompt": "采集今日头条科技频道的最新100篇新闻文章",
  "accountId": "account-uuid"
}
```

### 参数

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| prompt | string | 是 | 自然语言描述的采集需求 |
| accountId | string | 否 | 关联的平台账号ID |

### 响应

```json
{
  "success": true,
  "data": {
    "taskId": "task-uuid",
    "analysis": {
      "targetUrl": "https://www.toutiao.com/?channel=tech",
      "taskType": "article",
      "estimatedFields": ["标题", "发布时间", "文章内容", "作者", "阅读量", "评论量"],
      "strategy": "采集策略说明...",
      "priority": "medium",
      "maxArticles": 100
    }
  },
  "message": "智能体已分析需求并创建采集任务"
}
```

---

## 批量采集 API

### 基础路径

```
/api/crawler/batch
```

### 请求

```http
POST /api/crawler/batch
Content-Type: application/json

{
  "urls": [
    "https://example.com/page1",
    "https://example.com/page2"
  ],
  "taskType": "article",
  "config": {
    "concurrent": 3,
    "delay": 1000
  }
}
```

---

## 任务类型说明

| 类型 | 说明 | 适用场景 |
|------|------|---------|
| product | 商品采集 | 电商平台商品信息 |
| article | 文章采集 | 新闻、博客、资讯 |
| social | 社交媒体 | 微博、小红书、抖音等 |
| api | API接口 | JSON数据接口 |

---

## 任务状态流转

```
pending → running → completed
                  ↘ failed
```

| 状态 | 说明 |
|------|------|
| pending | 等待执行 |
| running | 执行中 |
| completed | 已完成 |
| failed | 失败 |

---

## 错误处理

| 错误信息 | 原因 | 解决方案 |
|---------|------|---------|
| 缺少必要参数 | 未提供targetUrl或taskType | 检查请求参数 |
| 检测到验证页面 | 目标网站有反爬虫保护 | 使用账号Cookie |
| Playwright error | 浏览器启动失败 | 检查环境配置 |
