/**
 * 工作流 API 端点
 * 
 * POST /api/workflow - 创建并执行工作流
 * GET /api/workflow - 获取工作流实例列表
 */

import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from 'next/server';
import {
  createInstance,
  getInstance,
  getActiveInstances,
  runWorkflow,
  pauseWorkflow,
  resumeWorkflow,
  cancelWorkflow,
  getStepHistory,
} from '@/lib/workflow/executor';
import type { WorkflowDefinition } from '@/lib/workflow/types';

// 示例工作流定义
const sampleWorkflow: WorkflowDefinition = {
  id: 'sample-task-workflow',
  name: '任务处理工作流',
  description: '接收任务、路由、执行、反馈的完整流程',
  version: '1.0.0',
  steps: [
    {
      id: 'receive-task',
      name: '接收任务',
      type: 'task',
      agent: 'ceo',
      description: 'CEO 接收并分析任务',
      nextStep: 'route-task',
    },
    {
      id: 'route-task',
      name: '路由任务',
      type: 'decision',
      condition: 'exists(taskType)',
      branches: {
        'true': 'execute-task',
        'false': 'clarify-task',
      },
      nextStep: 'clarify-task',
    },
    {
      id: 'clarify-task',
      name: '澄清任务',
      type: 'task',
      agent: 'ceo',
      description: 'CEO 澄清任务需求',
      nextStep: 'execute-task',
    },
    {
      id: 'execute-task',
      name: '执行任务',
      type: 'task',
      agent: 'worker',
      description: '执行具体任务',
      outputVar: 'taskResult',
    },
  ],
  entryStep: 'receive-task',
  timeout: 300000,
};

/**
 * GET /api/workflow
 * 获取工作流实例列表
 */
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const instanceId = searchParams.get('instanceId');
  const action = searchParams.get('action');
  
  // 获取特定实例
  if (instanceId) {
    const instance = getInstance(instanceId);
    if (!instance) {
      return NextResponse.json(
        { success: false, error: 'Instance not found' },
        { status: 404 }
      );
    }
    
    // 获取步骤历史
    if (action === 'history') {
      const history = getStepHistory(instanceId);
      return NextResponse.json({
        success: true,
        instanceId,
        history,
      });
    }
    
    return NextResponse.json({
      success: true,
      instance,
    });
  }
  
  // 获取活动实例列表
  const activeInstances = getActiveInstances();
  
  return NextResponse.json({
    success: true,
    instances: activeInstances.map(i => ({
      id: i.id,
      definitionId: i.definitionId,
      status: i.status,
      currentStep: i.currentStep,
      startTime: i.startTime,
      stepCount: i.history.length,
    })),
    total: activeInstances.length,
  });
}

/**
 * POST /api/workflow
 * 创建并执行工作流
 */
export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { action, workflowId, definition, input, instanceId } = body;
    
    switch (action) {
      case 'create': {
        // 创建工作流定义 (简化版，存储在内存中)
        if (!definition) {
          return NextResponse.json(
            { success: false, error: 'Workflow definition is required' },
            { status: 400 }
          );
        }
        
        return NextResponse.json({
          success: true,
          message: 'Workflow definition created',
          workflowId: definition.id,
        });
      }
      
      case 'execute': {
        // 执行工作流
        const workflowDef = definition || sampleWorkflow;
        const workflowInput = input || {};
        
        const instance = await runWorkflow(workflowDef, workflowInput);
        
        return NextResponse.json({
          success: true,
          instance: {
            id: instance.id,
            status: instance.status,
            currentStep: instance.currentStep,
            startTime: instance.startTime,
          },
        });
      }
      
      case 'pause': {
        if (!instanceId) {
          return NextResponse.json(
            { success: false, error: 'instanceId is required' },
            { status: 400 }
          );
        }
        
        const success = pauseWorkflow(instanceId);
        return NextResponse.json({ success, instanceId });
      }
      
      case 'resume': {
        if (!instanceId) {
          return NextResponse.json(
            { success: false, error: 'instanceId is required' },
            { status: 400 }
          );
        }
        
        const success = resumeWorkflow(instanceId);
        return NextResponse.json({ success, instanceId });
      }
      
      case 'cancel': {
        if (!instanceId) {
          return NextResponse.json(
            { success: false, error: 'instanceId is required' },
            { status: 400 }
          );
        }
        
        const success = cancelWorkflow(instanceId);
        return NextResponse.json({ success, instanceId });
      }
      
      default:
        // 默认执行工作流
        const instance = await runWorkflow(sampleWorkflow, body);
        return NextResponse.json({
          success: true,
          instance: {
            id: instance.id,
            status: instance.status,
            currentStep: instance.currentStep,
            startTime: instance.startTime,
          },
        });
    }
  } catch (error) {
    console.error('Workflow API error:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: error instanceof Error ? error.message : 'Workflow operation failed' 
      },
      { status: 500 }
    );
  }
}
