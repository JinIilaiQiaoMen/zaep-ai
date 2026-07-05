/**
 * 多智能体协作组件
 * 
 * 功能：
 * - 智能分流（简单/中等/复杂模式自动判断）
 * - 协作会话管理
 * - 任务可视化
 * - 智能体状态展示
 * - SSE 流式执行
 */

'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import {
  Play,
  Pause,
  Trash2,
  RefreshCw,
  Zap,
  Users,
  CheckCircle,
  Clock,
  AlertCircle,
  Loader2,
  ChevronRight,
  Bot,
  User,
  MessageSquare,
  Sparkles,
  ArrowRightLeft,
  Brain,
  Cpu,
  ClipboardList,
  Terminal,
  X,
  ChevronDown,
  ChevronUp,
  Hammer,
  Eye,
} from 'lucide-react';

// ==================== 类型定义 ====================

type AgentRole = 
  | 'ceo' | 'coo' | 'cto' | 'cfo' 
  | 'product' | 'designer' | 'developer' 
  | 'tester' | 'marketer' | 'analyst';

type TaskStatus = 
  | 'pending' | 'analyzing' | 'in_progress' 
  | 'waiting' | 'completed' | 'failed';

type RoutingMode = 'analyzing' | 'simple' | 'medium' | 'complex';

type ExecutionStatus = 'idle' | 'executing' | 'completed' | 'error';

interface Task {
  id: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assignedTo: AgentRole[];
  status: TaskStatus;
  dependencies: string[];
  result?: any;
  progress: number;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

interface CollaborationSession {
  id: string;
  userId: string;
  userMessage: string;
  tasks: Task[];
  status: 'initialized' | 'analyzing' | 'processing' | 'completed' | 'failed';
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

interface AgentCapability {
  role: AgentRole;
  name: string;
  description: string;
  skills: string[];
  maxConcurrentTasks: number;
}

interface RouteResult {
  mode: RoutingMode;
  confidence: number;
  reason: string;
  suggestedAgent?: AgentRole;
  taskOutline?: string[];
}

interface SimpleResult {
  answer: string;
}

interface MediumResult {
  agent: AgentCapability;
  status: 'processing' | 'completed';
  progress: number;
  result?: string;
}

// ==================== SSE 事件类型定义 ====================

type SSEEventType =
  | 'mode_info'
  | 'thinking'
  | 'answer'
  | 'agent_start'
  | 'thought'
  | 'tool_call'
  | 'tool_result'
  | 'phase_start'
  | 'decomposition_progress'
  | 'decomposition_complete'
  | 'team_formed'
  | 'subtask_start'
  | 'subtask_progress'
  | 'subtask_complete'
  | 'review_passed'
  | 'collaboration_complete'
  | 'error'
  | 'complete';

interface SSEEventBase {
  type: SSEEventType;
  timestamp: number;
}

interface ModeInfoEvent extends SSEEventBase {
  type: 'mode_info';
  data: {
    mode: string;
    description: string;
    agentRole?: string;
  };
}

interface ThinkingEvent extends SSEEventBase {
  type: 'thinking';
  data: {
    message: string;
  };
}

interface AnswerEvent extends SSEEventBase {
  type: 'answer';
  data: {
    content: string;
  };
}

interface AgentStartEvent extends SSEEventBase {
  type: 'agent_start';
  data: {
    message: string;
  };
}

interface ThoughtEvent extends SSEEventBase {
  type: 'thought';
  data: {
    content: string;
    step: number;
  };
}

interface ToolCallEvent extends SSEEventBase {
  type: 'tool_call';
  data: {
    tool: string;
    input: any;
    step: number;
  };
}

interface ToolResultEvent extends SSEEventBase {
  type: 'tool_result';
  data: {
    tool: string;
    result: any;
    step: number;
  };
}

interface PhaseStartEvent extends SSEEventBase {
  type: 'phase_start';
  data: {
    phase: string;
    name: string;
  };
}

interface DecompositionProgressEvent extends SSEEventBase {
  type: 'decomposition_progress';
  data: {
    message: string;
    progress: number;
  };
}

interface DecompositionCompleteEvent extends SSEEventBase {
  type: 'decomposition_complete';
  data: {
    taskName: string;
    subtasks: Array<{
      id: string;
      title: string;
      role: string;
      status: string;
      depends_on: string[];
    }>;
  };
}

interface TeamFormedEvent extends SSEEventBase {
  type: 'team_formed';
  data: {
    members: Array<{
      id: string;
      name: string;
      role: string;
      avatar: string;
      status: string;
    }>;
    count: number;
  };
}

interface SubtaskStartEvent extends SSEEventBase {
  type: 'subtask_start';
  data: {
    taskId: string;
    title: string;
    role: string;
  };
}

interface SubtaskProgressEvent extends SSEEventBase {
  type: 'subtask_progress';
  data: {
    taskId: string;
    progress: number;
    status: string;
  };
}

interface SubtaskCompleteEvent extends SSEEventBase {
  type: 'subtask_complete';
  data: {
    taskId: string;
    title: string;
    result: string;
    status: string;
  };
}

interface ReviewPassedEvent extends SSEEventBase {
  type: 'review_passed';
  data: {
    score: number;
    feedback: string;
  };
}

interface CollaborationCompleteEvent extends SSEEventBase {
  type: 'collaboration_complete';
  data: {
    summary: string;
    totalTasks: number;
    completedTasks: number;
    teamSize: number;
    duration: number;
  };
}

interface ErrorEvent extends SSEEventBase {
  type: 'error';
  data: {
    message: string;
  };
}

interface CompleteEvent extends SSEEventBase {
  type: 'complete';
  data: Record<string, never>;
}

type SSEEvent =
  | ModeInfoEvent
  | ThinkingEvent
  | AnswerEvent
  | AgentStartEvent
  | ThoughtEvent
  | ToolCallEvent
  | ToolResultEvent
  | PhaseStartEvent
  | DecompositionProgressEvent
  | DecompositionCompleteEvent
  | TeamFormedEvent
  | SubtaskStartEvent
  | SubtaskProgressEvent
  | SubtaskCompleteEvent
  | ReviewPassedEvent
  | CollaborationCompleteEvent
  | ErrorEvent
  | CompleteEvent;

interface LogEntry {
  id: string;
  type: SSEEventType;
  data: any;
  timestamp: number;
}

// ==================== 角色配置 ====================

const ROLE_CONFIG: Record<AgentRole, { label: string; color: string; icon: React.ReactNode }> = {
  ceo: { label: 'CEO', color: 'bg-purple-100 text-purple-700', icon: <Zap className="w-4 h-4" /> },
  coo: { label: 'COO', color: 'bg-blue-100 text-blue-700', icon: <Users className="w-4 h-4" /> },
  cto: { label: 'CTO', color: 'bg-green-100 text-green-700', icon: <Bot className="w-4 h-4" /> },
  cfo: { label: 'CFO', color: 'bg-yellow-100 text-yellow-700', icon: <Zap className="w-4 h-4" /> },
  product: { label: '产品', color: 'bg-pink-100 text-pink-700', icon: <Zap className="w-4 h-4" /> },
  designer: { label: '设计', color: 'bg-indigo-100 text-indigo-700', icon: <Zap className="w-4 h-4" /> },
  developer: { label: '开发', color: 'bg-cyan-100 text-cyan-700', icon: <Bot className="w-4 h-4" /> },
  tester: { label: '测试', color: 'bg-orange-100 text-orange-700', icon: <Zap className="w-4 h-4" /> },
  marketer: { label: '市场', color: 'bg-rose-100 text-rose-700', icon: <Zap className="w-4 h-4" /> },
  analyst: { label: '分析', color: 'bg-teal-100 text-teal-700', icon: <Zap className="w-4 h-4" /> },
};

const STATUS_CONFIG: Record<TaskStatus, { label: string; color: string; icon: React.ReactNode }> = {
  pending: { label: '待处理', color: 'bg-gray-100 text-gray-600', icon: <Clock className="w-4 h-4" /> },
  analyzing: { label: '分析中', color: 'bg-blue-100 text-blue-600', icon: <Loader2 className="w-4 h-4 animate-spin" /> },
  in_progress: { label: '进行中', color: 'bg-orange-100 text-orange-600', icon: <Loader2 className="w-4 h-4 animate-spin" /> },
  waiting: { label: '等待中', color: 'bg-yellow-100 text-yellow-600', icon: <Clock className="w-4 h-4" /> },
  completed: { label: '已完成', color: 'bg-green-100 text-green-600', icon: <CheckCircle className="w-4 h-4" /> },
  failed: { label: '失败', color: 'bg-red-100 text-red-600', icon: <AlertCircle className="w-4 h-4" /> },
};

const PRIORITY_CONFIG = {
  low: 'bg-gray-100 text-gray-600',
  medium: 'bg-blue-100 text-blue-600',
  high: 'bg-orange-100 text-orange-600',
  urgent: 'bg-red-100 text-red-600',
};

const MODE_CONFIG: Record<Exclude<RoutingMode, 'analyzing'>, {
  label: string;
  description: string;
  color: string;
  bgColor: string;
  borderColor: string;
  icon: React.ReactNode;
}> = {
  simple: {
    label: '简单任务 · 直接解答',
    description: '快速回答，无需复杂协作',
    color: 'text-green-700',
    bgColor: 'bg-green-50',
    borderColor: 'border-green-200',
    icon: <Sparkles className="w-5 h-5" />,
  },
  medium: {
    label: '专业任务 · 单智能体处理',
    description: '分配给最合适的单个智能体',
    color: 'text-blue-700',
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-200',
    icon: <Cpu className="w-5 h-5" />,
  },
  complex: {
    label: '复杂任务 · 团队协作',
    description: '多智能体协同完成复杂任务',
    color: 'text-purple-700',
    bgColor: 'bg-purple-50',
    borderColor: 'border-purple-200',
    icon: <Users className="w-5 h-5" />,
  },
};

const EVENT_TYPE_LABELS: Record<SSEEventType, string> = {
  mode_info: '模式信息',
  thinking: '思考中',
  answer: '回答',
  agent_start: '智能体启动',
  thought: '思考步骤',
  tool_call: '工具调用',
  tool_result: '工具结果',
  phase_start: '阶段开始',
  decomposition_progress: '拆解进度',
  decomposition_complete: '拆解完成',
  team_formed: '团队组建',
  subtask_start: '子任务开始',
  subtask_progress: '子任务进度',
  subtask_complete: '子任务完成',
  review_passed: '评审通过',
  collaboration_complete: '协作完成',
  error: '错误',
  complete: '执行完成',
};

// ==================== SSE 工具函数 ====================

function parseSSEEvent(line: string): SSEEvent | null {
  if (!line.startsWith('data: ')) {
    return null;
  }
  
  const jsonStr = line.slice(6).trim();
  if (!jsonStr) {
    return null;
  }
  
  try {
    const parsed = JSON.parse(jsonStr);
    return {
      type: parsed.type,
      data: parsed.data,
      timestamp: parsed.timestamp || Date.now(),
    } as SSEEvent;
  } catch {
    return null;
  }
}

interface ExecuteSSEOptions {
  message: string;
  userId: string;
  mode: string;
  agentRole?: string;
  onEvent: (event: SSEEvent) => void;
  onComplete: () => void;
  onError: (error: Error) => void;
}

async function executeSSE({
  message,
  userId,
  mode,
  agentRole,
  onEvent,
  onComplete,
  onError,
}: ExecuteSSEOptions): Promise<() => void> {
  const controller = new AbortController();
  
  try {
    const response = await fetch('/api/collaboration/execute', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ message, userId, mode, agentRole }),
      signal: controller.signal,
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('No response body');
    }
    
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    
    const processChunk = (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      
      for (const line of lines) {
        const event = parseSSEEvent(line);
        if (event) {
          onEvent(event);
          
          if (event.type === 'complete') {
            onComplete();
          } else if (event.type === 'error') {
            onError(new Error(event.data.message));
          }
        }
      }
    };
    
    const read = async () => {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            if (buffer) {
              processChunk('');
            }
            onComplete();
            break;
          }
          processChunk(decoder.decode(value, { stream: true }));
        }
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          onError(err);
        }
      }
    };
    
    read();
    
    return () => controller.abort();
  } catch (err: any) {
    if (err.name !== 'AbortError') {
      onError(err);
    }
    return () => controller.abort();
  }
}

// ==================== 任务卡片组件 ====================

interface TaskCardProps {
  task: Task;
  onSelect?: (task: Task) => void;
}

function TaskCard({ task, onSelect }: TaskCardProps) {
  const statusConfig = STATUS_CONFIG[task.status];
  const roleConfig = task.assignedTo.map(role => ROLE_CONFIG[role]);

  return (
    <Card 
      className={cn(
        'transition-all cursor-pointer hover:shadow-md',
        task.status === 'in_progress' && 'ring-2 ring-primary/50',
        task.status === 'completed' && 'opacity-75'
      )}
      onClick={() => onSelect?.(task)}
    >
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <CardTitle className="text-sm font-medium truncate">
              {task.title}
            </CardTitle>
            <CardDescription className="text-xs mt-1 line-clamp-2">
              {task.description}
            </CardDescription>
          </div>
          <Badge className={cn('shrink-0', PRIORITY_CONFIG[task.priority])}>
            {task.priority === 'urgent' ? '紧急' : 
             task.priority === 'high' ? '高' : 
             task.priority === 'medium' ? '中' : '低'}
          </Badge>
        </div>
      </CardHeader>
      
      <CardContent className="space-y-3">
        <div className="flex items-center gap-2">
          <Badge className={cn('text-xs', statusConfig.color)}>
            {statusConfig.icon}
            <span className="ml-1">{statusConfig.label}</span>
          </Badge>
          
          {(task.status === 'in_progress' || task.status === 'completed') && (
            <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
              <div
                className={cn(
                  'h-full transition-all duration-300',
                  task.status === 'completed' ? 'bg-green-500' : 'bg-primary'
                )}
                style={{ width: `${task.progress}%` }}
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-1">
          {roleConfig.map((config, index) => (
            <Badge
              key={index}
              variant="secondary"
              className={cn('text-xs', config.color)}
            >
              {config.icon}
              <span className="ml-1">{config.label}</span>
            </Badge>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// ==================== 分析动画组件 ====================

function AnalyzingAnimation() {
  return (
    <Card className="border-dashed">
      <CardContent className="pt-6 pb-6">
        <div className="flex flex-col items-center justify-center py-8 space-y-4">
          <div className="relative">
            <Brain className="w-12 h-12 text-primary animate-pulse" />
            <div className="absolute -top-1 -right-1">
              <Sparkles className="w-5 h-5 text-yellow-500 animate-bounce" />
            </div>
          </div>
          
          <div className="text-center space-y-2">
            <h3 className="text-lg font-medium">AI 正在分析你的需求...</h3>
            <div className="flex items-center justify-center gap-1">
              <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
          
          <p className="text-sm text-muted-foreground">
            正在判断任务复杂度...
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

// ==================== 模式切换下拉组件 ====================

interface ModeSwitcherProps {
  currentMode: Exclude<RoutingMode, 'analyzing'>;
  onSwitch: (mode: Exclude<RoutingMode, 'analyzing'>) => void;
}

function ModeSwitcher({ currentMode, onSwitch }: ModeSwitcherProps) {
  const [isOpen, setIsOpen] = useState(false);
  const modes: Array<Exclude<RoutingMode, 'analyzing'>> = ['simple', 'medium', 'complex'];

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="sm"
        className="gap-1 text-xs h-7"
        onClick={() => setIsOpen(!isOpen)}
      >
        <ArrowRightLeft className="w-3 h-3" />
        切换模式
      </Button>
      
      {isOpen && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setIsOpen(false)} />
          <div className="absolute right-0 top-full mt-1 z-20 w-48 rounded-md border bg-background shadow-md">
            <div className="p-1">
              {modes.map((mode) => (
                <button
                  key={mode}
                  className={cn(
                    'w-full flex items-center gap-2 px-2 py-1.5 rounded-sm text-sm',
                    'hover:bg-muted transition-colors',
                    currentMode === mode && 'bg-muted font-medium'
                  )}
                  onClick={() => {
                    onSwitch(mode);
                    setIsOpen(false);
                  }}
                >
                  <span className={MODE_CONFIG[mode].color}>
                    {MODE_CONFIG[mode].icon}
                  </span>
                  <span>{MODE_CONFIG[mode].label.split(' · ')[0]}</span>
                  {currentMode === mode && (
                    <CheckCircle className="w-4 h-4 ml-auto text-primary" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ==================== 执行日志面板组件 ====================

interface ExecutionLogProps {
  logs: LogEntry[];
  isOpen: boolean;
  onToggle: () => void;
}

function ExecutionLog({ logs, isOpen, onToggle }: ExecutionLogProps) {
  const logEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('zh-CN', { hour12: false });
  };

  const getEventColor = (type: SSEEventType) => {
    switch (type) {
      case 'error':
        return 'text-red-500 border-red-200 bg-red-50';
      case 'complete':
      case 'collaboration_complete':
      case 'review_passed':
      case 'subtask_complete':
      case 'decomposition_complete':
        return 'text-green-600 border-green-200 bg-green-50';
      case 'answer':
        return 'text-blue-600 border-blue-200 bg-blue-50';
      case 'tool_call':
      case 'tool_result':
        return 'text-orange-600 border-orange-200 bg-orange-50';
      default:
        return 'text-gray-600 border-gray-200 bg-gray-50';
    }
  };

  return (
    <Card className="border-dashed">
      <CardHeader className="pb-2 cursor-pointer" onClick={onToggle}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-muted-foreground" />
            <CardTitle className="text-sm font-medium">执行日志</CardTitle>
            <Badge variant="secondary" className="text-xs">
              {logs.length} 条
            </Badge>
          </div>
          <Button variant="ghost" size="icon" className="h-6 w-6">
            {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </Button>
        </div>
      </CardHeader>
      
      {isOpen && (
        <CardContent>
          <div className="bg-muted/30 rounded-lg p-3 h-64 overflow-y-auto font-mono text-xs space-y-2">
            {logs.length === 0 ? (
              <div className="text-muted-foreground text-center py-8">
                暂无日志
              </div>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className={cn(
                    'p-2 rounded border text-xs',
                    getEventColor(log.type)
                  )}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono opacity-70">[{formatTime(log.timestamp)}]</span>
                    <span className="font-medium">{EVENT_TYPE_LABELS[log.type]}</span>
                  </div>
                  <div className="whitespace-pre-wrap break-all opacity-90">
                    {typeof log.data === 'string' 
                      ? log.data 
                      : JSON.stringify(log.data, null, 2).slice(0, 500)}
                  </div>
                </div>
              ))
            )}
            <div ref={logEndRef} />
          </div>
        </CardContent>
      )}
    </Card>
  );
}

// ==================== 简单模式组件 ====================

interface SimpleModeProps {
  message: string;
  userId: string;
  onSwitchMode: (mode: Exclude<RoutingMode, 'analyzing'>) => void;
}

function SimpleMode({ message, userId, onSwitchMode }: SimpleModeProps) {
  const [answer, setAnswer] = useState('');
  const [executionStatus, setExecutionStatus] = useState<ExecutionStatus>('idle');
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const abortRef = useRef<(() => void) | null>(null);
  const logIdRef = useRef(0);

  const addLog = useCallback((type: SSEEventType, data: any, timestamp: number) => {
    logIdRef.current += 1;
    setLogs(prev => [...prev, {
      id: `log-${logIdRef.current}`,
      type,
      data,
      timestamp,
    }]);
  }, []);

  const handleEvent = useCallback((event: SSEEvent) => {
    addLog(event.type, event.data, event.timestamp);
    
    switch (event.type) {
      case 'answer':
        setAnswer(prev => prev + event.data.content);
        break;
      case 'error':
        setExecutionStatus('error');
        break;
      case 'complete':
        setExecutionStatus('completed');
        break;
    }
  }, [addLog]);

  const startExecution = useCallback(async () => {
    setAnswer('');
    setLogs([]);
    logIdRef.current = 0;
    setExecutionStatus('executing');
    
    const abort = await executeSSE({
      message,
      userId,
      mode: 'simple',
      onEvent: handleEvent,
      onComplete: () => {
        setExecutionStatus('completed');
      },
      onError: (err) => {
        console.error('SSE error:', err);
        setExecutionStatus('error');
      },
    });
    
    abortRef.current = abort;
  }, [message, userId, handleEvent]);

  const stopExecution = useCallback(() => {
    if (abortRef.current) {
      abortRef.current();
      abortRef.current = null;
    }
    setExecutionStatus('completed');
  }, []);

  useEffect(() => {
    return () => {
      if (abortRef.current) {
        abortRef.current();
      }
    };
  }, []);

  const modeConfig = MODE_CONFIG.simple;

  return (
    <div className="space-y-4">
      <Card className={cn(modeConfig.bgColor, modeConfig.borderColor, 'border')}>
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className={cn('p-2 rounded-lg', modeConfig.color, 'bg-white/50')}>
                {modeConfig.icon}
              </div>
              <div>
                <CardTitle className={cn('text-base', modeConfig.color)}>
                  {modeConfig.label}
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  {modeConfig.description}
                </CardDescription>
              </div>
            </div>
            <ModeSwitcher currentMode="simple" onSwitch={onSwitchMode} />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-3">
            <div className="shrink-0 w-8 h-8 rounded-full bg-muted flex items-center justify-center">
              <User className="w-4 h-4" />
            </div>
            <div className="flex-1 p-3 rounded-lg bg-background border">
              <p className="text-sm">{message}</p>
            </div>
          </div>

          <div className="flex gap-3">
            <div className={cn('shrink-0 w-8 h-8 rounded-full flex items-center justify-center', modeConfig.color, 'bg-white/50')}>
              <Bot className="w-4 h-4" />
            </div>
            <div className="flex-1 p-3 rounded-lg bg-white/70 border min-h-[100px]">
              {executionStatus === 'idle' ? (
                <div className="text-sm text-muted-foreground">
                  点击下方按钮开始生成回答
                </div>
              ) : executionStatus === 'executing' && !answer ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  正在思考中...
                </div>
              ) : (
                <div className="text-sm whitespace-pre-wrap">{answer}</div>
              )}
            </div>
          </div>

          <div className="flex gap-2">
            {executionStatus === 'idle' || executionStatus === 'completed' || executionStatus === 'error' ? (
              <Button onClick={startExecution} className="flex-1">
                <Play className="w-4 h-4 mr-2" />
                {executionStatus === 'idle' ? '开始' : '重新生成'}
              </Button>
            ) : (
              <Button onClick={stopExecution} variant="secondary" className="flex-1">
                <Pause className="w-4 h-4 mr-2" />
                停止
              </Button>
            )}
            
            <Button
              variant="outline"
              size="icon"
              onClick={() => setShowLogs(!showLogs)}
              className={showLogs ? 'bg-muted' : ''}
            >
              <Terminal className="w-4 h-4" />
            </Button>
          </div>
        </CardContent>
      </Card>
      
      <ExecutionLog logs={logs} isOpen={showLogs} onToggle={() => setShowLogs(!showLogs)} />
    </div>
  );
}

// ==================== 中等模式组件 ====================

interface MediumModeProps {
  message: string;
  userId: string;
  suggestedAgent?: AgentRole;
  agents: AgentCapability[];
  onSwitchMode: (mode: Exclude<RoutingMode, 'analyzing'>) => void;
}

function MediumMode({ message, userId, suggestedAgent = 'developer', agents, onSwitchMode }: MediumModeProps) {
  const [executionStatus, setExecutionStatus] = useState<ExecutionStatus>('idle');
  const [thoughts, setThoughts] = useState<Array<{ content: string; step: number }>>([]);
  const [toolCalls, setToolCalls] = useState<Array<{ tool: string; input: any; result?: any; step: number }>>([]);
  const [answer, setAnswer] = useState('');
  const [currentThinking, setCurrentThinking] = useState('');
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const abortRef = useRef<(() => void) | null>(null);
  const logIdRef = useRef(0);

  const agent = agents.find(a => a.role === suggestedAgent) || {
    role: suggestedAgent,
    name: ROLE_CONFIG[suggestedAgent].label,
    description: '专业智能体',
    skills: ['专业技能'],
    maxConcurrentTasks: 1,
  };

  const roleConfig = ROLE_CONFIG[agent.role];
  const modeConfig = MODE_CONFIG.medium;

  const addLog = useCallback((type: SSEEventType, data: any, timestamp: number) => {
    logIdRef.current += 1;
    setLogs(prev => [...prev, {
      id: `log-${logIdRef.current}`,
      type,
      data,
      timestamp,
    }]);
  }, []);

  const handleEvent = useCallback((event: SSEEvent) => {
    addLog(event.type, event.data, event.timestamp);
    
    switch (event.type) {
      case 'thinking':
        setCurrentThinking(event.data.message);
        break;
      case 'thought':
        setThoughts(prev => [...prev, {
          content: event.data.content,
          step: event.data.step,
        }]);
        setCurrentThinking('');
        break;
      case 'tool_call':
        setToolCalls(prev => [...prev, {
          tool: event.data.tool,
          input: event.data.input,
          step: event.data.step,
        }]);
        break;
      case 'tool_result':
        setToolCalls(prev => prev.map((tc, idx) => 
          idx === prev.length - 1 
            ? { ...tc, result: event.data.result }
            : tc
        ));
        break;
      case 'answer':
        setAnswer(prev => prev + event.data.content);
        break;
      case 'error':
        setExecutionStatus('error');
        break;
      case 'complete':
        setExecutionStatus('completed');
        break;
    }
  }, [addLog]);

  const startExecution = useCallback(async () => {
    setThoughts([]);
    setToolCalls([]);
    setAnswer('');
    setCurrentThinking('');
    setLogs([]);
    logIdRef.current = 0;
    setExecutionStatus('executing');
    
    const abort = await executeSSE({
      message,
      userId,
      mode: 'medium',
      agentRole: suggestedAgent,
      onEvent: handleEvent,
      onComplete: () => {
        setExecutionStatus('completed');
      },
      onError: (err) => {
        console.error('SSE error:', err);
        setExecutionStatus('error');
      },
    });
    
    abortRef.current = abort;
  }, [message, userId, suggestedAgent, handleEvent]);

  const stopExecution = useCallback(() => {
    if (abortRef.current) {
      abortRef.current();
      abortRef.current = null;
    }
    setExecutionStatus('completed');
  }, []);

  useEffect(() => {
    return () => {
      if (abortRef.current) {
        abortRef.current();
      }
    };
  }, []);

  return (
    <div className="space-y-4">
      <Card className={cn(modeConfig.bgColor, modeConfig.borderColor, 'border')}>
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className={cn('p-2 rounded-lg', modeConfig.color, 'bg-white/50')}>
                {modeConfig.icon}
              </div>
              <div>
                <CardTitle className={cn('text-base', modeConfig.color)}>
                  {modeConfig.label}
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  {modeConfig.description}
                </CardDescription>
              </div>
            </div>
            <ModeSwitcher currentMode="medium" onSwitch={onSwitchMode} />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-4 rounded-lg bg-white/70 border space-y-3">
            <div className="flex items-center gap-3">
              <div className={cn('p-2 rounded-lg', roleConfig.color)}>
                {roleConfig.icon}
              </div>
              <div className="flex-1">
                <h4 className="font-medium text-sm">{agent.name}</h4>
                <p className="text-xs text-muted-foreground">{agent.description}</p>
              </div>
              <Badge variant="secondary" className={roleConfig.color}>
                {roleConfig.label}
              </Badge>
            </div>
            
            <div className="flex flex-wrap gap-1">
              {agent.skills.map((skill, index) => (
                <Badge key={index} variant="outline" className="text-xs">
                  {skill}
                </Badge>
              ))}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-white/50 border text-sm">
            <span className="font-medium">需求：</span>
            {message}
          </div>

          {executionStatus !== 'idle' && (
            <div className="space-y-4">
              {currentThinking && (
                <div className="p-3 rounded-lg bg-blue-50 border border-blue-200">
                  <div className="flex items-center gap-2 text-blue-700 text-sm font-medium mb-2">
                    <Brain className="w-4 h-4 animate-pulse" />
                    思考中...
                  </div>
                  <p className="text-sm text-blue-600">{currentThinking}</p>
                </div>
              )}

              {thoughts.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-sm font-medium flex items-center gap-2">
                    <Brain className="w-4 h-4 text-blue-500" />
                    思考步骤
                  </h4>
                  <div className="space-y-2">
                    {thoughts.map((thought, idx) => (
                      <div key={idx} className="p-3 rounded-lg bg-white/70 border text-sm">
                        <div className="flex items-center gap-2 mb-1">
                          <Badge variant="secondary" className="text-xs">
                            步骤 {thought.step}
                          </Badge>
                        </div>
                        <p className="text-sm">{thought.content}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {toolCalls.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-sm font-medium flex items-center gap-2">
                    <Hammer className="w-4 h-4 text-orange-500" />
                    工具调用
                  </h4>
                  <div className="space-y-2">
                    {toolCalls.map((tc, idx) => (
                      <div key={idx} className="p-3 rounded-lg bg-orange-50 border border-orange-200 text-sm">
                        <div className="flex items-center gap-2 mb-2">
                          <Badge className="text-xs bg-orange-100 text-orange-700">
                            步骤 {tc.step}
                          </Badge>
                          <span className="font-medium text-orange-800">{tc.tool}</span>
                        </div>
                        <div className="text-xs text-orange-700 mb-2">
                          <span className="font-medium">输入：</span>
                          <code className="bg-orange-100 px-1 rounded">
                            {typeof tc.input === 'string' ? tc.input : JSON.stringify(tc.input).slice(0, 100)}
                          </code>
                        </div>
                        {tc.result !== undefined && (
                          <div className="text-xs text-green-700">
                            <span className="font-medium">结果：</span>
                            <code className="bg-green-100 px-1 rounded">
                              {typeof tc.result === 'string' ? tc.result : JSON.stringify(tc.result).slice(0, 100)}
                            </code>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {answer && (
                <div className="p-4 rounded-lg bg-green-50 border border-green-200">
                  <h4 className="font-medium text-green-800 flex items-center gap-2 text-sm mb-2">
                    <CheckCircle className="w-4 h-4" />
                    处理结果
                  </h4>
                  <p className="text-sm text-green-700 whitespace-pre-wrap">
                    {answer}
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2">
            {executionStatus === 'idle' || executionStatus === 'completed' || executionStatus === 'error' ? (
              <Button onClick={startExecution} className="flex-1">
                <Play className="w-4 h-4 mr-2" />
                {executionStatus === 'idle' ? `启动 ${agent.name}` : '重新执行'}
              </Button>
            ) : (
              <Button onClick={stopExecution} variant="secondary" className="flex-1">
                <Pause className="w-4 h-4 mr-2" />
                停止
              </Button>
            )}
            
            <Button
              variant="outline"
              size="icon"
              onClick={() => setShowLogs(!showLogs)}
              className={showLogs ? 'bg-muted' : ''}
            >
              <Terminal className="w-4 h-4" />
            </Button>
          </div>
        </CardContent>
      </Card>
      
      <ExecutionLog logs={logs} isOpen={showLogs} onToggle={() => setShowLogs(!showLogs)} />
    </div>
  );
}

// ==================== 复杂模式组件 ====================

interface ComplexSubtask {
  id: string;
  title: string;
  role: string;
  status: string;
  progress: number;
  result?: string;
  depends_on: string[];
}

interface TeamMember {
  id: string;
  name: string;
  role: string;
  avatar: string;
  status: string;
}

interface PhaseInfo {
  phase: string;
  name: string;
}

interface ComplexModeProps {
  message: string;
  userId: string;
  session: CollaborationSession | null;
  agents: AgentCapability[];
  isLoading: boolean;
  onCreateSession: () => Promise<void>;
  onStartExecution: () => Promise<void>;
  onSwitchMode: (mode: Exclude<RoutingMode, 'analyzing'>) => void;
}

function ComplexMode({
  message,
  userId,
  session,
  agents,
  isLoading,
  onCreateSession,
  onStartExecution,
  onSwitchMode,
}: ComplexModeProps) {
  const [executionStatus, setExecutionStatus] = useState<ExecutionStatus>('idle');
  const [currentPhase, setCurrentPhase] = useState<PhaseInfo | null>(null);
  const [decompositionProgress, setDecompositionProgress] = useState(0);
  const [decompositionMessage, setDecompositionMessage] = useState('');
  const [subtasks, setSubtasks] = useState<ComplexSubtask[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [collaborationSummary, setCollaborationSummary] = useState<{
    summary: string;
    totalTasks: number;
    completedTasks: number;
    teamSize: number;
    duration: number;
  } | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const abortRef = useRef<(() => void) | null>(null);
  const logIdRef = useRef(0);

  const modeConfig = MODE_CONFIG.complex;

  const addLog = useCallback((type: SSEEventType, data: any, timestamp: number) => {
    logIdRef.current += 1;
    setLogs(prev => [...prev, {
      id: `log-${logIdRef.current}`,
      type,
      data,
      timestamp,
    }]);
  }, []);

  const handleEvent = useCallback((event: SSEEvent) => {
    addLog(event.type, event.data, event.timestamp);
    
    switch (event.type) {
      case 'phase_start':
        setCurrentPhase({
          phase: event.data.phase,
          name: event.data.name,
        });
        break;
      case 'decomposition_progress':
        setDecompositionProgress(event.data.progress);
        setDecompositionMessage(event.data.message);
        break;
      case 'decomposition_complete':
        setSubtasks(event.data.subtasks.map(st => ({
          ...st,
          progress: 0,
        })));
        break;
      case 'team_formed':
        setTeamMembers(event.data.members);
        break;
      case 'subtask_start':
        setSubtasks(prev => prev.map(st => 
          st.id === event.data.taskId
            ? { ...st, status: 'in_progress', progress: 0 }
            : st
        ));
        break;
      case 'subtask_progress':
        setSubtasks(prev => prev.map(st => 
          st.id === event.data.taskId
            ? { ...st, progress: event.data.progress, status: event.data.status }
            : st
        ));
        break;
      case 'subtask_complete':
        setSubtasks(prev => prev.map(st => 
          st.id === event.data.taskId
            ? { ...st, status: 'completed', progress: 100, result: event.data.result }
            : st
        ));
        break;
      case 'collaboration_complete':
        setCollaborationSummary(event.data);
        setExecutionStatus('completed');
        break;
      case 'error':
        setExecutionStatus('error');
        break;
      case 'complete':
        setExecutionStatus('completed');
        break;
    }
  }, [addLog]);

  const startSSEExecution = useCallback(async () => {
    setCurrentPhase(null);
    setDecompositionProgress(0);
    setDecompositionMessage('');
    setSubtasks([]);
    setTeamMembers([]);
    setCollaborationSummary(null);
    setLogs([]);
    logIdRef.current = 0;
    setExecutionStatus('executing');
    
    const abort = await executeSSE({
      message,
      userId,
      mode: 'complex',
      onEvent: handleEvent,
      onComplete: () => {
        setExecutionStatus('completed');
      },
      onError: (err) => {
        console.error('SSE error:', err);
        setExecutionStatus('error');
      },
    });
    
    abortRef.current = abort;
  }, [message, userId, handleEvent]);

  const stopExecution = useCallback(() => {
    if (abortRef.current) {
      abortRef.current();
      abortRef.current = null;
    }
    setExecutionStatus('completed');
  }, []);

  useEffect(() => {
    return () => {
      if (abortRef.current) {
        abortRef.current();
      }
    };
  }, []);

  const completedTasks = subtasks.filter(t => t.status === 'completed').length;
  const totalTasks = subtasks.length;
  const overallProgress = totalTasks > 0 
    ? Math.round((completedTasks / totalTasks) * 100) 
    : decompositionProgress;

  const getRoleConfig = (role: string) => {
    const agentRole = role as AgentRole;
    return ROLE_CONFIG[agentRole] || {
      label: role,
      color: 'bg-gray-100 text-gray-700',
      icon: <Bot className="w-4 h-4" />,
    };
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed':
        return { label: '已完成', color: 'bg-green-100 text-green-700', icon: <CheckCircle className="w-3 h-3" /> };
      case 'in_progress':
        return { label: '进行中', color: 'bg-orange-100 text-orange-700', icon: <Loader2 className="w-3 h-3 animate-spin" /> };
      case 'pending':
      default:
        return { label: '待处理', color: 'bg-gray-100 text-gray-600', icon: <Clock className="w-3 h-3" /> };
    }
  };

  return (
    <div className="space-y-4">
      <Card className={cn(modeConfig.bgColor, modeConfig.borderColor, 'border')}>
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className={cn('p-2 rounded-lg', modeConfig.color, 'bg-white/50')}>
                {modeConfig.icon}
              </div>
              <div>
                <CardTitle className={cn('text-base', modeConfig.color)}>
                  {modeConfig.label}
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">
                  {modeConfig.description}
                </CardDescription>
              </div>
            </div>
            <ModeSwitcher currentMode="complex" onSwitch={onSwitchMode} />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {executionStatus === 'idle' && !session ? (
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-white/70 border space-y-3">
                <h4 className="font-medium text-sm flex items-center gap-2">
                  <ClipboardList className="w-4 h-4" />
                  任务大纲
                </h4>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center text-xs font-medium shrink-0">1</span>
                    <span>需求分析与拆解</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center text-xs font-medium shrink-0">2</span>
                    <span>方案设计与规划</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center text-xs font-medium shrink-0">3</span>
                    <span>任务分配与执行</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center text-xs font-medium shrink-0">4</span>
                    <span>结果整合与交付</span>
                  </li>
                </ul>
              </div>

              <div className="flex gap-2">
                <Button onClick={startSSEExecution} disabled={isLoading} className="flex-1">
                  {isLoading ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Users className="w-4 h-4 mr-2" />
                  )}
                  启动团队协作
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setShowLogs(!showLogs)}
                  className={showLogs ? 'bg-muted' : ''}
                >
                  <Terminal className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ) : executionStatus === 'idle' && session ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>总体进度</span>
                  <span>{completedTasks}/{totalTasks} 任务</span>
                </div>
                <div className="h-2 bg-white/50 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      'h-full transition-all duration-500',
                      session.status === 'completed' ? 'bg-green-500' : 'bg-purple-500'
                    )}
                    style={{ width: `${overallProgress}%` }}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-sm font-medium">参与智能体</h4>
                <div className="flex flex-wrap gap-2">
                  {agents
                    .filter(a => session.tasks.some(t => t.assignedTo.includes(a.role)))
                    .map(agent => (
                      <Badge
                        key={agent.role}
                        variant="secondary"
                        className={ROLE_CONFIG[agent.role].color}
                      >
                        {ROLE_CONFIG[agent.role].icon}
                        <span className="ml-1">{agent.name}</span>
                      </Badge>
                    ))}
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-sm font-medium">任务列表</h4>
                <div className="grid gap-3 md:grid-cols-2">
                  {session.tasks.map((task, index) => (
                    <div key={task.id} className="relative">
                      {index > 0 && (
                        <div className="absolute -top-3 left-6 z-10">
                          <ChevronRight className="w-4 h-4 text-muted-foreground" />
                        </div>
                      )}
                      <TaskCard task={task} />
                    </div>
                  ))}
                </div>
              </div>

              {session.status === 'initialized' && (
                <Button onClick={onStartExecution} disabled={isLoading} className="w-full">
                  {isLoading ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4 mr-2" />
                  )}
                  开始执行
                </Button>
              )}

              {session.status === 'completed' && (
                <div className="p-4 bg-green-50 rounded-lg border border-green-200">
                  <h4 className="font-medium text-green-800 flex items-center gap-2">
                    <CheckCircle className="w-5 h-5" />
                    协作完成
                  </h4>
                  <p className="text-sm text-green-700 mt-1">
                    所有任务已由智能体协同完成，耗时约 {Math.round((new Date(session.completedAt!).getTime() - new Date(session.createdAt).getTime()) / 1000)} 秒
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {currentPhase && (
                <div className="p-3 rounded-lg bg-purple-100 border border-purple-200">
                  <div className="flex items-center gap-2 text-purple-700">
                    <Sparkles className="w-4 h-4" />
                    <span className="font-medium text-sm">当前阶段：{currentPhase.name}</span>
                  </div>
                </div>
              )}

              {decompositionProgress > 0 && decompositionProgress < 100 && (
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">{decompositionMessage || '任务拆解中...'}</span>
                    <span>{decompositionProgress}%</span>
                  </div>
                  <div className="h-2 bg-white/50 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-purple-500 transition-all duration-300"
                      style={{ width: `${decompositionProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {teamMembers.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-sm font-medium flex items-center gap-2">
                    <Users className="w-4 h-4 text-purple-500" />
                    团队成员 ({teamMembers.length})
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {teamMembers.map((member) => {
                      const rc = getRoleConfig(member.role);
                      return (
                        <Badge
                          key={member.id}
                          variant="secondary"
                          className={rc.color}
                        >
                          {rc.icon}
                          <span className="ml-1">{member.name}</span>
                        </Badge>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">总体进度</span>
                  <span>{completedTasks}/{totalTasks || '?'} 任务</span>
                </div>
                <div className="h-2 bg-white/50 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      'h-full transition-all duration-500',
                      executionStatus === 'completed' ? 'bg-green-500' : 'bg-purple-500'
                    )}
                    style={{ width: `${overallProgress}%` }}
                  />
                </div>
              </div>

              {subtasks.length > 0 && (
                <div className="space-y-3">
                  <h4 className="text-sm font-medium">子任务列表</h4>
                  <div className="grid gap-3 md:grid-cols-2">
                    {subtasks.map((subtask, index) => {
                      const rc = getRoleConfig(subtask.role);
                      const sb = getStatusBadge(subtask.status);
                      return (
                        <div key={subtask.id} className="relative">
                          {index > 0 && (
                            <div className="absolute -top-3 left-6 z-10">
                              <ChevronRight className="w-4 h-4 text-muted-foreground" />
                            </div>
                          )}
                          <Card className="transition-all hover:shadow-md">
                            <CardHeader className="pb-2">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex-1 min-w-0">
                                  <CardTitle className="text-sm font-medium truncate">
                                    {subtask.title}
                                  </CardTitle>
                                </div>
                                <Badge className={cn('text-xs shrink-0', sb.color)}>
                                  {sb.icon}
                                  <span className="ml-1">{sb.label}</span>
                                </Badge>
                              </div>
                            </CardHeader>
                            <CardContent className="space-y-2">
                              <div className="flex items-center gap-2">
                                <Badge variant="secondary" className={cn('text-xs', rc.color)}>
                                  {rc.icon}
                                  <span className="ml-1">{rc.label}</span>
                                </Badge>
                              </div>
                              
                              {(subtask.status === 'in_progress' || subtask.status === 'completed') && (
                                <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                                  <div
                                    className={cn(
                                      'h-full transition-all duration-300',
                                      subtask.status === 'completed' ? 'bg-green-500' : 'bg-purple-500'
                                    )}
                                    style={{ width: `${subtask.progress}%` }}
                                  />
                                </div>
                              )}
                              
                              {subtask.result && (
                                <div className="text-xs text-muted-foreground line-clamp-2">
                                  {subtask.result.slice(0, 100)}...
                                </div>
                              )}
                            </CardContent>
                          </Card>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {collaborationSummary && (
                <div className="p-4 bg-green-50 rounded-lg border border-green-200">
                  <h4 className="font-medium text-green-800 flex items-center gap-2 mb-2">
                    <CheckCircle className="w-5 h-5" />
                    协作完成
                  </h4>
                  <p className="text-sm text-green-700 mb-3">
                    {collaborationSummary.summary}
                  </p>
                  <div className="grid grid-cols-4 gap-2 text-xs">
                    <div className="text-center p-2 bg-green-100/50 rounded">
                      <div className="font-medium text-green-800">{collaborationSummary.totalTasks}</div>
                      <div className="text-green-600">总任务</div>
                    </div>
                    <div className="text-center p-2 bg-green-100/50 rounded">
                      <div className="font-medium text-green-800">{collaborationSummary.completedTasks}</div>
                      <div className="text-green-600">已完成</div>
                    </div>
                    <div className="text-center p-2 bg-green-100/50 rounded">
                      <div className="font-medium text-green-800">{collaborationSummary.teamSize}</div>
                      <div className="text-green-600">团队人数</div>
                    </div>
                    <div className="text-center p-2 bg-green-100/50 rounded">
                      <div className="font-medium text-green-800">{collaborationSummary.duration}s</div>
                      <div className="text-green-600">耗时</div>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex gap-2">
                {executionStatus === 'executing' ? (
                  <Button onClick={stopExecution} variant="secondary" className="flex-1">
                    <Pause className="w-4 h-4 mr-2" />
                    停止
                  </Button>
                ) : (
                  <Button onClick={startSSEExecution} className="flex-1">
                    <RefreshCw className="w-4 h-4 mr-2" />
                    重新执行
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => setShowLogs(!showLogs)}
                  className={showLogs ? 'bg-muted' : ''}
                >
                  <Terminal className="w-4 h-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      
      <ExecutionLog logs={logs} isOpen={showLogs} onToggle={() => setShowLogs(!showLogs)} />
    </div>
  );
}

// ==================== 主组件 ====================

interface MultiAgentCollaborationProps {
  userId?: string;
  className?: string;
}

export function MultiAgentCollaboration({ userId = 'default', className }: MultiAgentCollaborationProps) {
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessions, setSessions] = useState<CollaborationSession[]>([]);
  const [currentSession, setCurrentSession] = useState<CollaborationSession | null>(null);
  const [agents, setAgents] = useState<AgentCapability[]>([]);
  
  const [routingMode, setRoutingMode] = useState<RoutingMode | null>(null);
  const [routeResult, setRouteResult] = useState<RouteResult | null>(null);
  const [currentMessage, setCurrentMessage] = useState('');

  const fetchSessions = useCallback(async () => {
    try {
      const res = await fetch(`/api/collaboration?userId=${userId}`);
      const data = await res.json();
      if (data.success) {
        setSessions(data.data.sessions || []);
        if (data.data.agents) {
          setAgents(data.data.agents);
        }
      }
    } catch (error) {
      console.error('Failed to fetch sessions:', error);
    }
  }, [userId]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const analyzeRoute = async () => {
    if (!message.trim()) return;
    
    const userMessage = message.trim();
    setCurrentMessage(userMessage);
    setRoutingMode('analyzing');
    setIsLoading(true);

    try {
      const res = await fetch('/api/collaboration?action=route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userMessage, userId }),
      });
      
      const data = await res.json();
      if (data.success) {
        setRouteResult(data.data);
        setRoutingMode(data.data.mode);
      } else {
        setRoutingMode('complex');
        setRouteResult({
          mode: 'complex',
          confidence: 0.5,
          reason: '默认使用复杂模式',
        });
      }
    } catch (error) {
      console.error('Failed to analyze route:', error);
      setRoutingMode('complex');
      setRouteResult({
        mode: 'complex',
        confidence: 0.5,
        reason: '接口调用失败，默认使用复杂模式',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const createSession = async () => {
    if (!currentMessage.trim()) return;
    
    setIsLoading(true);
    try {
      const res = await fetch('/api/collaboration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, message: currentMessage.trim() }),
      });
      
      const data = await res.json();
      if (data.success) {
        setCurrentSession(data.data.session);
        setAgents(data.data.agents);
        fetchSessions();
      }
    } catch (error) {
      console.error('Failed to create session:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const startExecution = async () => {
    if (!currentSession) return;
    
    setIsLoading(true);
    try {
      const res = await fetch('/api/collaboration', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: currentSession.id, action: 'start' }),
      });
      
      const data = await res.json();
      if (data.success) {
        setCurrentSession(data.data);
        
        const pollInterval = setInterval(async () => {
          const pollRes = await fetch(`/api/collaboration?sessionId=${currentSession.id}`);
          const pollData = await pollRes.json();
          if (pollData.success) {
            setCurrentSession(pollData.data);
            if (pollData.data.status === 'completed' || pollData.data.status === 'failed') {
              clearInterval(pollInterval);
            }
          }
        }, 1000);
      }
    } catch (error) {
      console.error('Failed to start execution:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const deleteSession = async (sessionId: string) => {
    try {
      await fetch(`/api/collaboration?sessionId=${sessionId}`, {
        method: 'DELETE',
      });
      setSessions(prev => prev.filter(s => s.id !== sessionId));
      if (currentSession?.id === sessionId) {
        setCurrentSession(null);
      }
    } catch (error) {
      console.error('Failed to delete session:', error);
    }
  };

  const handleSwitchMode = (mode: Exclude<RoutingMode, 'analyzing'>) => {
    setRoutingMode(mode);
    if (mode !== 'complex') {
      setCurrentSession(null);
    }
  };

  const resetRouting = () => {
    setRoutingMode(null);
    setRouteResult(null);
    setCurrentMessage('');
    setCurrentSession(null);
    setMessage('');
  };

  return (
    <div className={cn('space-y-6', className)}>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="w-5 h-5" />
            多智能体协作
          </CardTitle>
          <CardDescription>
            描述你的需求，AI将自动判断任务复杂度并选择最佳处理方式
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            placeholder="输入你的需求... 例如：帮我设计一个用户登录系统"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            disabled={isLoading || routingMode !== null}
          />
          <div className="flex justify-between items-center">
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={fetchSessions}
                disabled={isLoading}
              >
                <RefreshCw className="w-4 h-4 mr-1" />
                刷新
              </Button>
              {routingMode !== null && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={resetRouting}
                >
                  重新开始
                </Button>
              )}
            </div>
            {routingMode === null && (
              <Button
                onClick={analyzeRoute}
                disabled={!message.trim() || isLoading}
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 mr-1" />
                )}
                智能分析
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {routingMode === 'analyzing' && (
        <AnalyzingAnimation />
      )}

      {routingMode === 'simple' && (
        <SimpleMode
          message={currentMessage}
          userId={userId}
          onSwitchMode={handleSwitchMode}
        />
      )}

      {routingMode === 'medium' && (
        <MediumMode
          message={currentMessage}
          userId={userId}
          suggestedAgent={routeResult?.suggestedAgent}
          agents={agents}
          onSwitchMode={handleSwitchMode}
        />
      )}

      {routingMode === 'complex' && (
        <ComplexMode
          message={currentMessage}
          userId={userId}
          session={currentSession}
          agents={agents}
          isLoading={isLoading}
          onCreateSession={createSession}
          onStartExecution={startExecution}
          onSwitchMode={handleSwitchMode}
        />
      )}

      {sessions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>历史会话</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {sessions.slice(0, 5).map(session => (
                <div
                  key={session.id}
                  className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50 cursor-pointer"
                  onClick={() => {
                    setCurrentSession(session);
                    setCurrentMessage(session.userMessage);
                    setRoutingMode('complex');
                  }}
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">
                      {session.userMessage.slice(0, 50)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {session.tasks.length} 个任务 · {new Date(session.createdAt).toLocaleDateString('zh-CN')}
                    </p>
                  </div>
                  <Badge
                    variant={session.status === 'completed' ? 'default' : 'secondary'}
                    className="ml-2"
                  >
                    {session.status === 'completed' ? '已完成' : '进行中'}
                  </Badge>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="ml-2"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSession(session.id);
                    }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
