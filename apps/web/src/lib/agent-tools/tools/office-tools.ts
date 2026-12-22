/**
 * 办公工具集
 *
 * 提供发消息、查日程、创建日程、创建任务、查询审批等办公场景工具
 */

import { Tool, ToolParameters, ToolResult } from '../types';

// ==================== 发消息工具 ====================

export class SendMessageTool implements Tool {
  name = 'send_message';
  description = '发送消息通知（飞书优先），支持文本、富文本和卡片消息';
  version = '1.0.0';
  category = 'office';
  tags = ['飞书', '消息', '通知', '办公'];

  get definition() {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameters,
    };
  }

  parameters: ToolParameters = {
    type: 'object',
    properties: {
      platform: {
        type: 'string',
        description: '消息平台：feishu（飞书）、email、dingtalk（钉钉）、wechat（企业微信）。默认 feishu',
        enum: ['feishu', 'email', 'dingtalk', 'wechat'],
        default: 'feishu',
      },
      receiver: {
        type: 'string',
        description: '接收者：用户ID、邮箱、群组ID',
      },
      content: {
        type: 'string',
        description: '消息内容',
      },
      messageType: {
        type: 'string',
        description: '消息类型：text（纯文本）、rich_text（富文本）、card（卡片消息）',
        enum: ['text', 'rich_text', 'card'],
        default: 'text',
      },
      title: {
        type: 'string',
        description: '消息标题（用于卡片消息）',
      },
      urgent: {
        type: 'boolean',
        description: '是否紧急消息',
        default: false,
      },
    },
    required: ['receiver', 'content'],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { platform, receiver, content, messageType, title, urgent } = params;

      // 模拟消息发送（实际环境需对接飞书/钉钉/企微 API）
      const result = {
        platform: platform || 'feishu',
        receiver,
        content,
        messageType: messageType || 'text',
        title,
        urgent: urgent || false,
        status: 'sent',
        messageId: `msg-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        sentAt: new Date().toISOString(),
      };

      return {
        success: true,
        data: result,
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'send_message',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'send_message',
        },
      };
    }
  }
}

// ==================== 查日程工具 ====================

export class CheckScheduleTool implements Tool {
  name = 'check_schedule';
  description = '查询日程安排，支持按日期范围、参与者筛选';
  version = '1.0.0';
  category = 'office';
  tags = ['日程', '会议', '飞书', '办公'];

  get definition() {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameters,
    };
  }

  parameters: ToolParameters = {
    type: 'object',
    properties: {
      dateRange: {
        type: 'string',
        description: '日期范围：today（今天）、week（本周）、next_week（下周）、month（本月），或自定义 YYYY-MM-DD~YYYY-MM-DD',
        default: 'today',
      },
      participant: {
        type: 'string',
        description: '按参与者筛选',
      },
      type: {
        type: 'string',
        description: '日程类型：meeting（会议）、reminder（提醒）、all（全部）',
        enum: ['meeting', 'reminder', 'all'],
        default: 'all',
      },
    },
    required: [],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { dateRange, participant, type } = params;

      // 生成日期范围
      const today = new Date();
      let startDate: string;
      let endDate: string;

      switch (dateRange || 'today') {
        case 'today':
          startDate = endDate = today.toISOString().split('T')[0];
          break;
        case 'week':
          const weekStart = new Date(today);
          weekStart.setDate(today.getDate() - today.getDay());
          startDate = weekStart.toISOString().split('T')[0];
          const weekEnd = new Date(weekStart);
          weekEnd.setDate(weekStart.getDate() + 6);
          endDate = weekEnd.toISOString().split('T')[0];
          break;
        case 'next_week':
          const nextWeekStart = new Date(today);
          nextWeekStart.setDate(today.getDate() + (7 - today.getDay()));
          startDate = nextWeekStart.toISOString().split('T')[0];
          const nextWeekEnd = new Date(nextWeekStart);
          nextWeekEnd.setDate(nextWeekStart.getDate() + 6);
          endDate = nextWeekEnd.toISOString().split('T')[0];
          break;
        case 'month':
          startDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
          endDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()).padStart(2, '0')}`;
          break;
        default:
          // 自定义范围 YYYY-MM-DD~YYYY-MM-DD
          const parts = dateRange.split('~');
          startDate = parts[0] || today.toISOString().split('T')[0];
          endDate = parts[1] || startDate;
      }

      // 模拟日程查询结果
      const schedules = [
        {
          id: 'sched-1',
          title: '团队周会',
          startTime: `${startDate}T10:00:00`,
          endTime: `${startDate}T11:00:00`,
          location: '线上会议',
          participants: ['team-all'],
          type: 'meeting',
        },
        {
          id: 'sched-2',
          title: '项目评审',
          startTime: `${startDate}T14:00:00`,
          endTime: `${startDate}T15:30:00`,
          location: '3号会议室',
          participants: ['pm-team', 'dev-team'],
          type: 'meeting',
        },
      ];

      return {
        success: true,
        data: {
          dateRange: { startDate, endDate },
          schedules,
          totalSchedules: schedules.length,
          queriedAt: new Date().toISOString(),
        },
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'check_schedule',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'check_schedule',
        },
      };
    }
  }
}

// ==================== 创建日程工具 ====================

export class CreateScheduleTool implements Tool {
  name = 'create_schedule';
  description = '创建日程或会议邀请，支持指定时间、参与者、地点';
  version = '1.0.0';
  category = 'office';
  tags = ['日程', '会议', '飞书', '办公'];

  get definition() {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameters,
    };
  }

  parameters: ToolParameters = {
    type: 'object',
    properties: {
      title: {
        type: 'string',
        description: '日程标题',
      },
      startTime: {
        type: 'string',
        description: '开始时间，格式：YYYY-MM-DD HH:mm',
      },
      endTime: {
        type: 'string',
        description: '结束时间，格式：YYYY-MM-DD HH:mm',
      },
      location: {
        type: 'string',
        description: '地点（物理地址或线上会议链接）',
      },
      participants: {
        type: 'array',
        description: '参与者列表（用户ID或邮箱）',
        items: { type: 'string' },
      },
      description: {
        type: 'string',
        description: '日程描述/会议议程',
      },
      reminderMinutes: {
        type: 'number',
        description: '提前提醒时间（分钟），默认 15',
        default: 15,
      },
      isOnline: {
        type: 'boolean',
        description: '是否线上会议',
        default: false,
      },
    },
    required: ['title', 'startTime', 'endTime'],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { title, startTime: schedStart, endTime: schedEnd, location, participants, description, reminderMinutes, isOnline } = params;

      const result = {
        id: `sched-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        title,
        startTime: schedStart,
        endTime: schedEnd,
        location: location || (isOnline ? '线上会议' : ''),
        participants: participants || [],
        description: description || '',
        reminderMinutes: reminderMinutes || 15,
        isOnline: isOnline || false,
        status: 'created',
        createdAt: new Date().toISOString(),
      };

      return {
        success: true,
        data: result,
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'create_schedule',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'create_schedule',
        },
      };
    }
  }
}

// ==================== 创建任务工具 ====================

export class CreateTaskTool implements Tool {
  name = 'create_task';
  description = '创建工作任务，支持指派负责人、设置优先级和截止日期';
  version = '1.0.0';
  category = 'office';
  tags = ['任务', '待办', '飞书', '办公'];

  get definition() {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameters,
    };
  }

  parameters: ToolParameters = {
    type: 'object',
    properties: {
      title: {
        type: 'string',
        description: '任务标题',
      },
      description: {
        type: 'string',
        description: '任务描述',
      },
      assignee: {
        type: 'string',
        description: '指派负责人',
      },
      priority: {
        type: 'string',
        description: '优先级：P0（紧急）、P1（高）、P2（中）、P3（低）',
        enum: ['P0', 'P1', 'P2', 'P3'],
        default: 'P2',
      },
      dueDate: {
        type: 'string',
        description: '截止日期，格式：YYYY-MM-DD',
      },
      tags: {
        type: 'array',
        description: '标签列表',
        items: { type: 'string' },
      },
      parentTaskId: {
        type: 'string',
        description: '父任务 ID（用于子任务）',
      },
    },
    required: ['title'],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { title, description, assignee, priority, dueDate, tags, parentTaskId } = params;

      const result = {
        id: `task-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        title,
        description: description || '',
        assignee: assignee || '',
        priority: priority || 'P2',
        dueDate: dueDate || '',
        tags: tags || [],
        parentTaskId: parentTaskId || null,
        status: 'created',
        createdAt: new Date().toISOString(),
      };

      return {
        success: true,
        data: result,
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'create_task',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'create_task',
        },
      };
    }
  }
}

// ==================== 查询审批工具 ====================

export class QueryApprovalTool implements Tool {
  name = 'query_approval';
  description = '查询审批流程状态，支持按类型、发起人、状态筛选';
  version = '1.0.0';
  category = 'office';
  tags = ['审批', '流程', '飞书', '办公'];

  get definition() {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameters,
    };
  }

  parameters: ToolParameters = {
    type: 'object',
    properties: {
      type: {
        type: 'string',
        description: '审批类型：expense（报销）、purchase（采购）、leave（请假）、overtime（加班）、contract（合同）',
        enum: ['expense', 'purchase', 'leave', 'overtime', 'contract'],
      },
      initiator: {
        type: 'string',
        description: '审批发起人',
      },
      status: {
        type: 'string',
        description: '审批状态：pending（待审批）、approved（已通过）、rejected（已拒绝）、cancelled（已取消）',
        enum: ['pending', 'approved', 'rejected', 'cancelled'],
      },
      dateRange: {
        type: 'string',
        description: '时间范围：today、week、month',
        default: 'week',
      },
    },
    required: [],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const startTime = Date.now();
    try {
      const { type, initiator, status, dateRange } = params;

      // 模拟审批查询结果
      const approvals = [
        {
          id: 'approval-1',
          type: 'expense',
          title: '差旅报销申请',
          initiator: 'employee-A',
          amount: 3500,
          status: 'pending',
          currentNode: '部门经理审批',
          createdAt: new Date().toISOString(),
        },
        {
          id: 'approval-2',
          type: 'leave',
          title: '年假申请',
          initiator: 'employee-B',
          startDate: '2025-01-20',
          endDate: '2025-01-22',
          status: 'approved',
          approvedBy: 'manager-C',
          createdAt: new Date().toISOString(),
        },
      ];

      // 简单筛选
      let filtered = approvals;
      if (type) filtered = filtered.filter(a => a.type === type);
      if (status) filtered = filtered.filter(a => a.status === status);

      return {
        success: true,
        data: {
          approvals: filtered,
          totalCount: filtered.length,
          pendingCount: filtered.filter(a => a.status === 'pending').length,
          queriedAt: new Date().toISOString(),
        },
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'query_approval',
        },
      };
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        errorType: 'execution_error',
        metadata: {
          executionTime: Date.now() - startTime,
          toolName: 'query_approval',
        },
      };
    }
  }
}

// ==================== 工具集合导出 ====================

export const officeTools: Tool[] = [
  new SendMessageTool(),
  new CheckScheduleTool(),
  new CreateScheduleTool(),
  new CreateTaskTool(),
  new QueryApprovalTool(),
];

export default officeTools;
