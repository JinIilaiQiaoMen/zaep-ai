/**
 * OpenClaw 中央控制器 API
 * 
 * 作为 OpenClaw 调用系统功能的统一入口
 * 支持智能体管理、任务调度、工作流执行等所有功能
 */

import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from 'next/server';
import { getAppBaseUrl } from '@/lib/app-url';

/**
 * 系统功能模块定义 - OpenClaw 可调用的工具
 */
const SYSTEM_TOOLS = [
  // ==================== 智能体管理 ====================
  {
    name: 'list_agents',
    description: '获取所有智能体列表',
    category: 'agent',
    endpoint: '/api/agents',
    method: 'GET',
    parameters: {},
  },
  {
    name: 'get_agent',
    description: '获取指定智能体详情',
    category: 'agent',
    endpoint: '/api/agents/{id}',
    method: 'GET',
    parameters: {
      id: { type: 'string', required: true, description: '智能体ID' },
    },
  },
  {
    name: 'create_agent',
    description: '创建新智能体',
    category: 'agent',
    endpoint: '/api/agents',
    method: 'POST',
    parameters: {
      name: { type: 'string', required: true, description: '智能体名称' },
      role: { type: 'string', required: true, description: '智能体角色' },
      department: { type: 'string', description: '所属部门' },
      capabilities: { type: 'array', description: '能力列表' },
    },
  },
  {
    name: 'update_agent',
    description: '更新智能体信息',
    category: 'agent',
    endpoint: '/api/agents/{id}',
    method: 'PUT',
    parameters: {
      id: { type: 'string', required: true, description: '智能体ID' },
      name: { type: 'string', description: '智能体名称' },
      role: { type: 'string', description: '智能体角色' },
      status: { type: 'string', enum: ['active', 'inactive'], description: '状态' },
    },
  },
  {
    name: 'delete_agent',
    description: '删除智能体',
    category: 'agent',
    endpoint: '/api/agents/{id}',
    method: 'DELETE',
    parameters: {
      id: { type: 'string', required: true, description: '智能体ID' },
    },
  },
  
  // ==================== 任务管理 ====================
  {
    name: 'list_tasks',
    description: '获取所有任务列表',
    category: 'task',
    endpoint: '/api/tasks',
    method: 'GET',
    parameters: {},
  },
  {
    name: 'get_task',
    description: '获取指定任务详情',
    category: 'task',
    endpoint: '/api/tasks/{id}',
    method: 'GET',
    parameters: {
      id: { type: 'string', required: true, description: '任务ID' },
    },
  },
  {
    name: 'create_task',
    description: '创建新任务',
    category: 'task',
    endpoint: '/api/tasks',
    method: 'POST',
    parameters: {
      title: { type: 'string', required: true, description: '任务标题' },
      description: { type: 'string', description: '任务描述' },
      priority: { type: 'string', enum: ['high', 'medium', 'low'], description: '优先级' },
      assignedAgentId: { type: 'string', description: '分配的智能体ID' },
    },
  },
  {
    name: 'assign_task',
    description: '将任务分配给智能体',
    category: 'task',
    endpoint: '/api/tasks/{id}/assign',
    method: 'POST',
    parameters: {
      id: { type: 'string', required: true, description: '任务ID' },
      agentId: { type: 'string', required: true, description: '智能体ID' },
    },
  },
  {
    name: 'execute_task',
    description: '执行任务（流式）',
    category: 'task',
    endpoint: '/api/tasks/{id}/auto-execute-stream',
    method: 'POST',
    parameters: {
      id: { type: 'string', required: true, description: '任务ID' },
    },
  },
  
  // ==================== 工作流管理 ====================
  {
    name: 'list_workflows',
    description: '获取所有工作流',
    category: 'workflow',
    endpoint: '/api/workflows',
    method: 'GET',
    parameters: {},
  },
  {
    name: 'execute_workflow',
    description: '执行工作流',
    category: 'workflow',
    endpoint: '/api/workflow/execute',
    method: 'POST',
    parameters: {
      workflowId: { type: 'string', required: true, description: '工作流ID' },
      inputs: { type: 'object', description: '输入参数' },
    },
  },
  
  // ==================== 知识库管理 ====================
  {
    name: 'list_knowledge_bases',
    description: '获取所有知识库',
    category: 'knowledge',
    endpoint: '/api/knowledge-bases',
    method: 'GET',
    parameters: {},
  },
  {
    name: 'search_knowledge',
    description: '搜索知识库',
    category: 'knowledge',
    endpoint: '/api/knowledge-bases/search',
    method: 'POST',
    parameters: {
      query: { type: 'string', required: true, description: '搜索查询' },
      knowledgeBaseId: { type: 'string', description: '知识库ID' },
    },
  },
  
  // ==================== AI 能力 ====================
  {
    name: 'ai_chat',
    description: 'AI 对话',
    category: 'ai',
    endpoint: '/api/ai/chat',
    method: 'POST',
    parameters: {
      messages: { type: 'array', required: true, description: '对话消息列表' },
      model: { type: 'string', description: '模型名称' },
      stream: { type: 'boolean', description: '是否流式输出' },
    },
  },
  {
    name: 'ai_embedding',
    description: '文本向量化',
    category: 'ai',
    endpoint: '/api/ai/embeddings',
    method: 'POST',
    parameters: {
      input: { type: 'string', required: true, description: '输入文本' },
    },
  },
  
  // ==================== 数据采集 ====================
  {
    name: 'start_crawler',
    description: '启动数据采集任务',
    category: 'crawler',
    endpoint: '/api/crawler',
    method: 'POST',
    parameters: {
      url: { type: 'string', required: true, description: '目标URL' },
      type: { type: 'string', enum: ['webpage', 'api', 'file'], description: '采集类型' },
    },
  },
  
  // ==================== 内容发布 ====================
  {
    name: 'publish_content',
    description: '发布内容到平台',
    category: 'publish',
    endpoint: '/api/publish/content',
    method: 'POST',
    parameters: {
      title: { type: 'string', required: true, description: '内容标题' },
      content: { type: 'string', required: true, description: '内容正文' },
      platform: { type: 'string', description: '目标平台' },
    },
  },
  
  // ==================== 系统状态 ====================
  {
    name: 'get_system_status',
    description: '获取系统运行状态',
    category: 'system',
    endpoint: '/api/dashboard/status',
    method: 'GET',
    parameters: {},
  },
  {
    name: 'get_dashboard_stats',
    description: '获取仪表盘统计数据',
    category: 'system',
    endpoint: '/api/dashboard/stats',
    method: 'GET',
    parameters: {},
  },
];

/**
 * GET - 获取 OpenClaw 可用的工具列表
 */
export async function GET(request: NextRequest) {
  // 按类别分组 - 使用与 tools 相同的格式
  const toolsByCategory = SYSTEM_TOOLS.reduce((acc, tool) => {
    if (!acc[tool.category]) {
      acc[tool.category] = [];
    }
    acc[tool.category].push({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      },
    });
    return acc;
  }, {} as Record<string, any[]>);
  
  return NextResponse.json({
    success: true,
    tools: SYSTEM_TOOLS.map(t => ({
      type: 'function',
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    })),
    toolsByCategory,
    totalTools: SYSTEM_TOOLS.length,
    categories: Object.keys(toolsByCategory),
  });
}

/**
 * POST - 执行 OpenClaw 调用的功能
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { tool_name, parameters = {} } = body;
    
    // 查找工具定义
    const tool = SYSTEM_TOOLS.find(t => t.name === tool_name);
    if (!tool) {
      return NextResponse.json(
        { success: false, error: `未知的工具: ${tool_name}` },
        { status: 400 }
      );
    }
    
    // 验证必需参数
    const missingParams: string[] = [];
    for (const [paramName, paramDef] of Object.entries(tool.parameters)) {
      if ((paramDef as any).required && !parameters[paramName]) {
        missingParams.push(paramName);
      }
    }
    
    if (missingParams.length > 0) {
      return NextResponse.json(
        { success: false, error: `缺少必需参数: ${missingParams.join(', ')}` },
        { status: 400 }
      );
    }
    
    // 构建请求 URL
    let endpoint = tool.endpoint;
    for (const [key, value] of Object.entries(parameters)) {
      endpoint = endpoint.replace(`{${key}}`, String(value));
    }
    
    // 构建完整 URL
    const baseUrl = process.env.COZE_PROJECT_DOMAIN_DEFAULT || getAppBaseUrl();
    const url = new URL(endpoint, baseUrl);
    
    // 发送请求
    const fetchOptions: RequestInit = {
      method: tool.method,
      headers: {
        'Content-Type': 'application/json',
      },
    };
    
    if (tool.method !== 'GET') {
      fetchOptions.body = JSON.stringify(parameters);
    } else {
      // GET 请求的查询参数
      for (const [key, value] of Object.entries(parameters)) {
        if (!tool.endpoint.includes(`{${key}}`)) {
          url.searchParams.append(key, String(value));
        }
      }
    }
    
    const response = await fetch(url.toString(), fetchOptions);
    const data = await response.json();
    
    // 记录调用日志
    console.log(`[OpenClaw Controller] ${tool_name} called`, {
      endpoint: tool.endpoint,
      method: tool.method,
      success: response.ok,
    });
    
    return NextResponse.json({
      success: response.ok,
      tool: tool_name,
      data,
      timestamp: new Date().toISOString(),
    });
    
  } catch (error: any) {
    console.error('[OpenClaw Controller] Error:', error);
    return NextResponse.json(
      { success: false, error: error.message || '执行失败' },
      { status: 500 }
    );
  }
}
