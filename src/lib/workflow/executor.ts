/**
 * 工作流执行器
 * 
 * 负责执行工作流定义，管理步骤执行和状态转换
 */

import type {
  WorkflowDefinition,
  WorkflowInstance,
  WorkflowStep,
  WorkflowContext,
  StepResult,
  StepStatus,
} from './types';

// 存储工作流实例
const instances = new Map<string, WorkflowInstance>();

/**
 * 创建工作流实例
 */
export function createInstance(
  definition: WorkflowDefinition,
  input: Record<string, unknown> = {},
  triggeredBy?: string
): WorkflowInstance {
  const instance: WorkflowInstance = {
    id: `wf-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    definitionId: definition.id,
    status: 'active',
    currentStep: definition.entryStep,
    context: {
      input,
      output: {},
      variables: { ...definition.variables },
      stepOutputs: {},
    },
    history: [],
    startTime: new Date().toISOString(),
    triggeredBy,
  };
  
  instances.set(instance.id, instance);
  return instance;
}

/**
 * 获取工作流实例
 */
export function getInstance(instanceId: string): WorkflowInstance | undefined {
  return instances.get(instanceId);
}

/**
 * 获取所有活动实例
 */
export function getActiveInstances(): WorkflowInstance[] {
  return Array.from(instances.values()).filter(
    instance => instance.status === 'active' || instance.status === 'paused'
  );
}

/**
 * 执行步骤
 */
async function executeStep(
  step: WorkflowStep,
  context: WorkflowContext
): Promise<StepResult> {
  const startTime = new Date().toISOString();
  
  try {
    // 根据步骤类型执行
    let output: Record<string, unknown> = {};
    
    switch (step.type) {
      case 'task':
        output = await executeTask(step, context);
        break;
        
      case 'decision':
        output = await executeDecision(step, context);
        break;
        
      case 'parallel':
        output = await executeParallel(step, context);
        break;
        
      case 'loop':
        output = await executeLoop(step, context);
        break;
        
      case 'wait':
        output = await executeWait(step, context);
        break;
        
      default:
        output = { result: 'Step executed' };
    }
    
    const endTime = new Date().toISOString();
    
    return {
      stepId: step.id,
      status: 'completed',
      output,
      startTime,
      endTime,
      duration: new Date(endTime).getTime() - new Date(startTime).getTime(),
    };
  } catch (error) {
    const endTime = new Date().toISOString();
    
    return {
      stepId: step.id,
      status: 'failed',
      error: error instanceof Error ? error.message : 'Unknown error',
      startTime,
      endTime,
      duration: new Date(endTime).getTime() - new Date(startTime).getTime(),
    };
  }
}

/**
 * 执行普通任务
 */
async function executeTask(
  step: WorkflowStep,
  context: WorkflowContext
): Promise<Record<string, unknown>> {
  // 模拟任务执行
  const result = {
    agent: step.agent || 'system',
    action: step.name,
    input: step.input,
    completed: true,
  };
  
  // 如果有输出变量，保存到上下文
  if (step.outputVar) {
    context.stepOutputs[step.id] = result;
    context.variables[step.outputVar] = result;
  }
  
  return result;
}

/**
 * 执行决策步骤
 */
async function executeDecision(
  step: WorkflowStep,
  context: WorkflowContext
): Promise<Record<string, unknown>> {
  if (!step.condition || !step.branches) {
    return { decision: 'no_condition', nextStep: step.nextStep };
  }
  
  // 简单条件评估
  const conditionResult = evaluateCondition(step.condition, context);
  const nextStep = step.branches[conditionResult ? 'true' : 'false'] || step.nextStep;
  
  return {
    decision: conditionResult,
    condition: step.condition,
    nextStep,
  };
}

/**
 * 执行并行步骤
 */
async function executeParallel(
  step: WorkflowStep,
  context: WorkflowContext
): Promise<Record<string, unknown>> {
  if (!step.parallelSteps || step.parallelSteps.length === 0) {
    return { result: 'no_parallel_steps' };
  }
  
  // 在实际实现中，这里应该并行执行
  // 目前简化为顺序执行
  const results: Record<string, unknown> = {};
  
  for (const stepId of step.parallelSteps) {
    results[stepId] = { status: 'simulated' };
  }
  
  return { parallelResults: results };
}

/**
 * 执行循环步骤
 */
async function executeLoop(
  step: WorkflowStep,
  context: WorkflowContext
): Promise<Record<string, unknown>> {
  if (!step.loopConfig) {
    return { result: 'no_loop_config' };
  }
  
  const maxIterations = step.loopConfig.maxIterations || 10;
  const iterations = Math.min(maxIterations, 3); // 模拟几次迭代
  
  return {
    iterations,
    maxIterations,
    result: 'completed',
  };
}

/**
 * 执行等待步骤
 */
async function executeWait(
  step: WorkflowStep,
  context: WorkflowContext
): Promise<Record<string, unknown>> {
  // 模拟等待
  await new Promise(resolve => setTimeout(resolve, 100));
  
  return { waited: true };
}

/**
 * 简单条件评估
 */
function evaluateCondition(condition: string, context: WorkflowContext): boolean {
  // 简单的条件评估逻辑
  // 支持: true, false, 以及简单的变量检查
  if (condition === 'true') return true;
  if (condition === 'false') return false;
  
  // 检查变量是否存在
  if (condition.startsWith('exists(')) {
    const varName = condition.slice(7, -1);
    return varName in context.variables || varName in context.stepOutputs;
  }
  
  // 检查变量是否为真
  if (condition.startsWith('truthy(')) {
    const varName = condition.slice(7, -1);
    const value = context.variables[varName];
    return !!value;
  }
  
  return false;
}

/**
 * 运行工作流
 */
export async function runWorkflow(
  definition: WorkflowDefinition,
  input: Record<string, unknown> = {},
  triggeredBy?: string
): Promise<WorkflowInstance> {
  const instance = createInstance(definition, input, triggeredBy);
  
  // 找到入口步骤
  let currentStepId = definition.entryStep;
  const stepMap = new Map(definition.steps.map(s => [s.id, s]));
  
  // 执行步骤
  while (currentStepId && instance.status === 'active') {
    const step = stepMap.get(currentStepId);
    if (!step) {
      instance.status = 'failed';
      break;
    }
    
    instance.currentStep = currentStepId;
    const result = await executeStep(step, instance.context);
    instance.history.push(result);
    
    if (result.status === 'failed') {
      // 检查错误处理
      if (step.onError?.fallbackStep) {
        currentStepId = step.onError.fallbackStep;
        continue;
      }
      instance.status = 'failed';
      instance.endTime = new Date().toISOString();
      break;
    }
    
    // 确定下一步
    if (step.type === 'decision' && result.output?.nextStep) {
      currentStepId = result.output.nextStep as string;
    } else {
      currentStepId = step.nextStep || '';
    }
    
    // 如果没有下一步，完成工作流
    if (!currentStepId) {
      instance.status = 'completed';
      instance.endTime = new Date().toISOString();
    }
  }
  
  return instance;
}

/**
 * 暂停工作流
 */
export function pauseWorkflow(instanceId: string): boolean {
  const instance = instances.get(instanceId);
  if (instance && instance.status === 'active') {
    instance.status = 'paused';
    return true;
  }
  return false;
}

/**
 * 恢复工作流
 */
export function resumeWorkflow(instanceId: string): boolean {
  const instance = instances.get(instanceId);
  if (instance && instance.status === 'paused') {
    instance.status = 'active';
    return true;
  }
  return false;
}

/**
 * 取消工作流
 */
export function cancelWorkflow(instanceId: string): boolean {
  const instance = instances.get(instanceId);
  if (instance && (instance.status === 'active' || instance.status === 'paused')) {
    instance.status = 'cancelled';
    instance.endTime = new Date().toISOString();
    return true;
  }
  return false;
}

/**
 * 获取步骤历史
 */
export function getStepHistory(instanceId: string): StepResult[] {
  const instance = instances.get(instanceId);
  return instance?.history || [];
}

/**
 * 清理完成的实例
 */
export function cleanupCompletedInstances(maxAge: number = 3600000): number {
  const now = Date.now();
  let cleaned = 0;
  
  for (const [id, instance] of instances) {
    if (
      instance.status === 'completed' ||
      instance.status === 'failed' ||
      instance.status === 'cancelled'
    ) {
      const endTime = instance.endTime ? new Date(instance.endTime).getTime() : now;
      if (now - endTime > maxAge) {
        instances.delete(id);
        cleaned++;
      }
    }
  }
  
  return cleaned;
}
