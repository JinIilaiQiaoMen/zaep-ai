/**
 * OpenClaw 工具配置
 * 用于 OpenClaw 平台配置的系统工具定义
 */

import { getAppBaseUrl } from '@/lib/app-url';

/**
 * OpenClaw 工具定义格式
 * 用于在 OpenClaw 平台配置中导入
 */
export const OPENCLAW_TOOLS_CONFIG = {
  // 系统信息
  system: {
    name: 'ZAEP - 智元企业AI中台',
    version: '1.0.0',
    description: '企业级AI智能化管理平台，支持智能体管理、任务调度、工作流执行等功能',
    baseUrl: process.env.COZE_PROJECT_DOMAIN_DEFAULT || getAppBaseUrl(),
  },
  
  // 工具定义（OpenClaw 格式）
  tools: [
    // ==================== 智能体管理 ====================
    {
      type: 'function',
      function: {
        name: 'zaep_list_agents',
        description: '获取系统中所有智能体列表，包含智能体的基本信息、状态和能力',
        parameters: {
          type: 'object',
          properties: {},
          required: [],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'zaep_get_agent',
        description: '获取指定智能体的详细信息，包括能力描述、知识库配置等',
        parameters: {
          type: 'object',
          properties: {
            agent_id: {
              type: 'string',
              description: '智能体ID',
            },
          },
          required: ['agent_id'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'zaep_create_agent',
        description: '创建新的智能体，可以指定名称、角色、部门和能力',
        parameters: {
          type: 'object',
          properties: {
            name: {
              type: 'string',
              description: '智能体名称',
            },
            role: {
              type: 'string',
              description: '智能体角色，如：产品经理、CTO、设计师等',
            },
            department: {
              type: 'string',
              description: '所属部门',
            },
            capabilities: {
              type: 'array',
              items: { type: 'string' },
              description: '能力列表',
            },
          },
          required: ['name', 'role'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'zaep_assign_task',
        description: '将任务分配给指定的智能体执行',
        parameters: {
          type: 'object',
          properties: {
            task_id: {
              type: 'string',
              description: '任务ID',
            },
            agent_id: {
              type: 'string',
              description: '智能体ID',
            },
          },
          required: ['task_id', 'agent_id'],
        },
      },
    },
    
    // ==================== 任务管理 ====================
    {
      type: 'function',
      function: {
        name: 'zaep_list_tasks',
        description: '获取所有任务列表，可以按状态、优先级过滤',
        parameters: {
          type: 'object',
          properties: {
            status: {
              type: 'string',
              enum: ['pending', 'in_progress', 'completed', 'failed'],
              description: '任务状态',
            },
            priority: {
              type: 'string',
              enum: ['high', 'medium', 'low'],
              description: '优先级',
            },
          },
          required: [],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'zaep_create_task',
        description: '创建新任务，可以指定标题、描述、优先级和分配的智能体',
        parameters: {
          type: 'object',
          properties: {
            title: {
              type: 'string',
              description: '任务标题',
            },
            description: {
              type: 'string',
              description: '任务详细描述',
            },
            priority: {
              type: 'string',
              enum: ['high', 'medium', 'low'],
              description: '优先级',
            },
            assigned_agent_id: {
              type: 'string',
              description: '分配的智能体ID',
            },
          },
          required: ['title'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'zaep_execute_task',
        description: '执行指定任务，智能体将开始处理任务',
        parameters: {
          type: 'object',
          properties: {
            task_id: {
              type: 'string',
              description: '任务ID',
            },
          },
          required: ['task_id'],
        },
      },
    },
    
    // ==================== 工作流管理 ====================
    {
      type: 'function',
      function: {
        name: 'zaep_list_workflows',
        description: '获取所有可用的工作流模板',
        parameters: {
          type: 'object',
          properties: {},
          required: [],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'zaep_execute_workflow',
        description: '执行指定工作流',
        parameters: {
          type: 'object',
          properties: {
            workflow_id: {
              type: 'string',
              description: '工作流ID',
            },
            inputs: {
              type: 'object',
              description: '工作流输入参数',
            },
          },
          required: ['workflow_id'],
        },
      },
    },
    
    // ==================== 知识库管理 ====================
    {
      type: 'function',
      function: {
        name: 'zaep_search_knowledge',
        description: '在知识库中搜索相关信息',
        parameters: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: '搜索查询',
            },
            knowledge_base_id: {
              type: 'string',
              description: '指定知识库ID（可选）',
            },
          },
          required: ['query'],
        },
      },
    },
    
    // ==================== 系统状态 ====================
    {
      type: 'function',
      function: {
        name: 'zaep_get_system_status',
        description: '获取系统运行状态和各模块健康状态',
        parameters: {
          type: 'object',
          properties: {},
          required: [],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'zaep_get_dashboard_stats',
        description: '获取仪表盘统计数据，包括智能体数量、任务统计等',
        parameters: {
          type: 'object',
          properties: {},
          required: [],
        },
      },
    },
    
    // ==================== AI 能力 ====================
    {
      type: 'function',
      function: {
        name: 'zaep_ai_chat',
        description: '调用 AI 进行对话',
        parameters: {
          type: 'object',
          properties: {
            message: {
              type: 'string',
              description: '用户消息',
            },
            model: {
              type: 'string',
              description: '指定模型（可选）',
            },
          },
          required: ['message'],
        },
      },
    },
  ],
  
  // 工具实现映射
  toolImplementations: {
    zaep_list_agents: { method: 'GET', endpoint: '/api/agents' },
    zaep_get_agent: { method: 'GET', endpoint: '/api/agents/{agent_id}' },
    zaep_create_agent: { method: 'POST', endpoint: '/api/agents' },
    zaep_assign_task: { method: 'POST', endpoint: '/api/tasks/{task_id}/assign' },
    zaep_list_tasks: { method: 'GET', endpoint: '/api/tasks' },
    zaep_create_task: { method: 'POST', endpoint: '/api/tasks' },
    zaep_execute_task: { method: 'POST', endpoint: '/api/tasks/{task_id}/auto-execute-stream' },
    zaep_list_workflows: { method: 'GET', endpoint: '/api/workflows' },
    zaep_execute_workflow: { method: 'POST', endpoint: '/api/workflow/execute' },
    zaep_search_knowledge: { method: 'POST', endpoint: '/api/knowledge-bases/search' },
    zaep_get_system_status: { method: 'GET', endpoint: '/api/dashboard/status' },
    zaep_get_dashboard_stats: { method: 'GET', endpoint: '/api/dashboard/stats' },
    zaep_ai_chat: { method: 'POST', endpoint: '/api/ai/chat' },
  },
};

/**
 * 生成 OpenClaw 配置 JSON
 * 可直接导入 OpenClaw 平台
 */
export function generateOpenClawConfig(baseUrl: string): string {
  const config = {
    ...OPENCLAW_TOOLS_CONFIG,
    system: {
      ...OPENCLAW_TOOLS_CONFIG.system,
      baseUrl,
    },
  };
  
  return JSON.stringify(config, null, 2);
}

/**
 * 生成 OpenClaw 工具调用代码示例
 */
export function generateToolCallExample(toolName: string, params: Record<string, any>): string {
  const impl = OPENCLAW_TOOLS_CONFIG.toolImplementations[toolName as keyof typeof OPENCLAW_TOOLS_CONFIG.toolImplementations];
  if (!impl) return '';
  
  let endpoint = impl.endpoint;
  for (const [key, value] of Object.entries(params)) {
    endpoint = endpoint.replace(`{${key}}`, String(value));
  }
  
  if (impl.method === 'GET') {
    return `curl -X GET "${OPENCLAW_TOOLS_CONFIG.system.baseUrl}${endpoint}"`;
  } else {
    return `curl -X POST "${OPENCLAW_TOOLS_CONFIG.system.baseUrl}${endpoint}" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(params)}'`;
  }
}
