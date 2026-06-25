/**
 * 多智能体协作组件
 * 
 * 功能：
 * - 协作会话管理
 * - 任务可视化
 * - 智能体状态展示
 */

'use client';

import { useState, useEffect, useCallback } from 'react';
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
} from 'lucide-react';

// ==================== 类型定义 ====================

type AgentRole = 
  | 'ceo' | 'coo' | 'cto' | 'cfo' 
  | 'product' | 'designer' | 'developer' 
  | 'tester' | 'marketer' | 'analyst';

type TaskStatus = 
  | 'pending' | 'analyzing' | 'in_progress' 
  | 'waiting' | 'completed' | 'failed';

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
        {/* 状态 */}
        <div className="flex items-center gap-2">
          <Badge className={cn('text-xs', statusConfig.color)}>
            {statusConfig.icon}
            <span className="ml-1">{statusConfig.label}</span>
          </Badge>
          
          {/* 进度条 */}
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

        {/* 分配的智能体 */}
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

  // 获取会话列表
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

  // 创建新会话
  const createSession = async () => {
    if (!message.trim()) return;
    
    setIsLoading(true);
    try {
      const res = await fetch('/api/collaboration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, message: message.trim() }),
      });
      
      const data = await res.json();
      if (data.success) {
        setCurrentSession(data.data.session);
        setAgents(data.data.agents);
        setMessage('');
        fetchSessions();
      }
    } catch (error) {
      console.error('Failed to create session:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // 开始执行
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
        
        // 轮询更新状态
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

  // 删除会话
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

  // 计算进度
  const completedTasks = currentSession?.tasks.filter(t => t.status === 'completed').length || 0;
  const totalTasks = currentSession?.tasks.length || 0;
  const overallProgress = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

  return (
    <div className={cn('space-y-6', className)}>
      {/* 输入区域 */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="w-5 h-5" />
            多智能体协作
          </CardTitle>
          <CardDescription>
            描述你的需求，AI将自动分配任务给合适的智能体协同完成
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            placeholder="输入你的需求... 例如：帮我设计一个用户登录系统"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            disabled={isLoading}
          />
          <div className="flex justify-between items-center">
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={fetchSessions}
              >
                <RefreshCw className="w-4 h-4 mr-1" />
                刷新
              </Button>
            </div>
            <Button
              onClick={createSession}
              disabled={!message.trim() || isLoading}
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 mr-1 animate-spin" />
              ) : (
                <Zap className="w-4 h-4 mr-1" />
              )}
              发起协作
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 当前会话详情 */}
      {currentSession && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>当前协作会话</CardTitle>
                <CardDescription>
                  {new Date(currentSession.createdAt).toLocaleString('zh-CN')}
                </CardDescription>
              </div>
              <div className="flex gap-2">
                {currentSession.status === 'initialized' && (
                  <Button onClick={startExecution} disabled={isLoading}>
                    <Play className="w-4 h-4 mr-1" />
                    开始执行
                  </Button>
                )}
                {currentSession.status === 'processing' && (
                  <Button disabled>
                    <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                    执行中...
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setCurrentSession(null)}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* 进度概览 */}
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span>总体进度</span>
                <span>{completedTasks}/{totalTasks} 任务</span>
              </div>
              <div className="h-2 bg-muted rounded-full overflow-hidden">
                <div
                  className={cn(
                    'h-full transition-all duration-500',
                    currentSession.status === 'completed' ? 'bg-green-500' : 'bg-primary'
                  )}
                  style={{ width: `${overallProgress}%` }}
                />
              </div>
            </div>

            {/* 参与智能体 */}
            <div className="space-y-2">
              <h4 className="text-sm font-medium">参与智能体</h4>
              <div className="flex flex-wrap gap-2">
                {agents
                  .filter(a => currentSession.tasks.some(t => t.assignedTo.includes(a.role)))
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

            {/* 任务列表 */}
            <div className="space-y-3">
              <h4 className="text-sm font-medium">任务列表</h4>
              <div className="grid gap-3 md:grid-cols-2">
                {currentSession.tasks.map((task, index) => (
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

            {/* 结果展示 */}
            {currentSession.status === 'completed' && (
              <div className="p-4 bg-green-50 rounded-lg border border-green-200">
                <h4 className="font-medium text-green-800 flex items-center gap-2">
                  <CheckCircle className="w-5 h-5" />
                  协作完成
                </h4>
                <p className="text-sm text-green-700 mt-1">
                  所有任务已由智能体协同完成，耗时约 {Math.round((new Date(currentSession.completedAt!).getTime() - new Date(currentSession.createdAt).getTime()) / 1000)} 秒
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 历史会话 */}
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
                  onClick={() => setCurrentSession(session)}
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

// ==================== 导出 ====================
// 组件在定义时已导出
