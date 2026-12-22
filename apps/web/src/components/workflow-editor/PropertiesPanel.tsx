"use client";

import type { Node } from '@xyflow/react';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Trash2 } from 'lucide-react';

// ==================== 类型定义 ====================

interface NodeTypeDefinition {
  type: string;
  name: string;
  icon: string;
  category: string;
  description: string;
  color: string;
  defaultData: Record<string, unknown>;
}

interface PropertiesPanelProps {
  selectedNode: Node | null;
  onUpdateNodeData: (id: string, data: Record<string, unknown>) => void;
  onDeleteNode: (id: string) => void;
  nodeTypeDefinitions: NodeTypeDefinition[];
}

// ==================== 组件 ====================

export function PropertiesPanel({
  selectedNode,
  onUpdateNodeData,
  onDeleteNode,
  nodeTypeDefinitions,
}: PropertiesPanelProps) {
  if (!selectedNode) {
    return (
      <div className="w-80 border-l border-gray-700 bg-gray-900 overflow-y-auto">
        <div className="p-4 text-center">
          <div className="py-8">
            <svg
              className="w-12 h-12 mx-auto text-gray-600 mb-3"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.116 5.116l2.897-.777M5.116 5.116l-.777-2.897M2.239 7.188l2.897-.777M2.239 7.188l-.777 2.897M5.116 9.233l-2.897.777M5.116 9.233l.777 2.897M7.188 12.761l-.777-2.897M7.188 12.761l2.897.777M9.233 9.233l-2.897-.777M9.233 9.233l.777-2.897M12.761 7.188l-2.897.777M12.761 7.188l.777-2.897"
              />
            </svg>
            <p className="text-sm text-gray-400">选择一个节点查看属性</p>
            <p className="text-xs text-gray-600 mt-1">
              点击左侧节点添加到画布
            </p>
          </div>
        </div>
      </div>
    );
  }

  const nodeData = selectedNode.data as Record<string, unknown>;
  const nodeTypeDef = nodeTypeDefinitions.find(
    (d) => d.type === selectedNode.type
  );
  const nodeTypeName = nodeTypeDef?.name || selectedNode.type;

  const updateData = (key: string, value: unknown) => {
    onUpdateNodeData(selectedNode.id, { [key]: value });
  };

  return (
    <div className="w-80 border-l border-gray-700 bg-gray-900 overflow-y-auto">
      <div className="p-4 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-gray-200">节点属性</h3>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-red-400 hover:text-red-300 hover:bg-red-900/30"
            onClick={() => onDeleteNode(selectedNode.id)}
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>

        {/* 基本信息 */}
        <div className="space-y-3">
          <div>
            <Label className="text-xs text-gray-500">节点名称</Label>
            <Input
              value={(nodeData?.label as string) || ''}
              onChange={(e) => updateData('label', e.target.value)}
              className="mt-1 bg-gray-800 border-gray-700 text-gray-200"
            />
          </div>
          <div>
            <Label className="text-xs text-gray-500">节点类型</Label>
            <div className="mt-1 text-sm text-gray-400">{nodeTypeName}</div>
          </div>
          <div>
            <Label className="text-xs text-gray-500">节点 ID</Label>
            <div className="mt-1 text-xs text-gray-600 font-mono">
              {selectedNode.id}
            </div>
          </div>
        </div>

        <div className="border-t border-gray-700" />

        {/* 动态配置区域 */}
        <div className="space-y-3">
          <h4 className="text-sm font-medium text-gray-200">配置</h4>

          {/* LLM 配置 */}
          {selectedNode.type === 'llm' && (
            <>
              <div>
                <Label className="text-xs text-gray-400">模型</Label>
                <Select
                  value={(nodeData?.model as string) || 'gpt-3.5-turbo'}
                  onValueChange={(v) => updateData('model', v)}
                >
                  <SelectTrigger className="mt-1 bg-gray-800 border-gray-700 text-gray-200">
                    <SelectValue placeholder="选择模型" />
                  </SelectTrigger>
                  <SelectContent className="bg-gray-800 border-gray-700">
                    <SelectItem value="gpt-3.5-turbo">GPT-3.5 Turbo</SelectItem>
                    <SelectItem value="gpt-4">GPT-4</SelectItem>
                    <SelectItem value="gpt-4o">GPT-4o</SelectItem>
                    <SelectItem value="claude-3-sonnet">Claude 3 Sonnet</SelectItem>
                    <SelectItem value="deepseek-chat">DeepSeek Chat</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-gray-400">提示词模板</Label>
                <Textarea
                  value={(nodeData?.promptTemplate as string) || ''}
                  onChange={(e) => updateData('promptTemplate', e.target.value)}
                  placeholder="输入提示词，支持 {{变量名}} 语法"
                  className="mt-1 h-32 resize-none bg-gray-800 border-gray-700 text-gray-200 placeholder:text-gray-600"
                />
              </div>
              <div>
                <Label className="text-xs text-gray-400">
                  温度: {(nodeData?.temperature as number) ?? 0.7}
                </Label>
                <input
                  type="range"
                  min="0"
                  max="2"
                  step="0.1"
                  value={(nodeData?.temperature as number) ?? 0.7}
                  onChange={(e) => updateData('temperature', parseFloat(e.target.value))}
                  className="w-full mt-1 accent-blue-500"
                />
              </div>
              <div>
                <Label className="text-xs text-gray-400">最大 Token 数</Label>
                <Input
                  type="number"
                  value={(nodeData?.maxTokens as number) ?? 2000}
                  onChange={(e) => updateData('maxTokens', parseInt(e.target.value))}
                  className="mt-1 bg-gray-800 border-gray-700 text-gray-200"
                />
              </div>
            </>
          )}

          {/* 知识库配置 */}
          {selectedNode.type === 'knowledge' && (
            <>
              <div>
                <Label className="text-xs text-gray-400">知识库 ID</Label>
                <Input
                  value={(nodeData?.knowledgeBaseId as string) || ''}
                  onChange={(e) => updateData('knowledgeBaseId', e.target.value)}
                  placeholder="输入知识库 ID"
                  className="mt-1 bg-gray-800 border-gray-700 text-gray-200"
                />
              </div>
              <div>
                <Label className="text-xs text-gray-400">查询模板</Label>
                <Textarea
                  value={(nodeData?.queryTemplate as string) || ''}
                  onChange={(e) => updateData('queryTemplate', e.target.value)}
                  placeholder="输入查询模板，支持 {{变量名}}"
                  className="mt-1 h-20 resize-none bg-gray-800 border-gray-700 text-gray-200"
                />
              </div>
              <div>
                <Label className="text-xs text-gray-400">
                  TopK: {(nodeData?.topK as number) ?? 5}
                </Label>
                <input
                  type="range"
                  min="1"
                  max="20"
                  step="1"
                  value={(nodeData?.topK as number) ?? 5}
                  onChange={(e) => updateData('topK', parseInt(e.target.value))}
                  className="w-full mt-1 accent-purple-500"
                />
              </div>
            </>
          )}

          {/* 工具配置 */}
          {selectedNode.type === 'tool' && (
            <>
              <div>
                <Label className="text-xs text-gray-400">工具名称</Label>
                <Input
                  value={(nodeData?.toolName as string) || ''}
                  onChange={(e) => updateData('toolName', e.target.value)}
                  placeholder="输入工具名称"
                  className="mt-1 bg-gray-800 border-gray-700 text-gray-200"
                />
              </div>
              <div>
                <Label className="text-xs text-gray-400">工具参数 (JSON)</Label>
                <Textarea
                  value={
                    typeof nodeData?.toolParams === 'object'
                      ? JSON.stringify(nodeData?.toolParams, null, 2)
                      : (nodeData?.toolParams as string) || '{}'
                  }
                  onChange={(e) => {
                    try {
                      updateData('toolParams', JSON.parse(e.target.value));
                    } catch {
                      updateData('toolParams', e.target.value);
                    }
                  }}
                  placeholder='{"key": "value"}'
                  className="mt-1 h-24 resize-none bg-gray-800 border-gray-700 text-gray-200 font-mono text-xs"
                />
              </div>
            </>
          )}

          {/* HTTP 配置 */}
          {selectedNode.type === 'http' && (
            <>
              <div>
                <Label className="text-xs text-gray-400">请求方法</Label>
                <Select
                  value={(nodeData?.method as string) || 'GET'}
                  onValueChange={(v) => updateData('method', v)}
                >
                  <SelectTrigger className="mt-1 bg-gray-800 border-gray-700 text-gray-200">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-gray-800 border-gray-700">
                    <SelectItem value="GET">GET</SelectItem>
                    <SelectItem value="POST">POST</SelectItem>
                    <SelectItem value="PUT">PUT</SelectItem>
                    <SelectItem value="DELETE">DELETE</SelectItem>
                    <SelectItem value="PATCH">PATCH</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-gray-400">URL</Label>
                <Input
                  value={(nodeData?.url as string) || ''}
                  onChange={(e) => updateData('url', e.target.value)}
                  placeholder="https://api.example.com/endpoint"
                  className="mt-1 bg-gray-800 border-gray-700 text-gray-200"
                />
              </div>
              <div>
                <Label className="text-xs text-gray-400">请求头 (JSON)</Label>
                <Textarea
                  value={JSON.stringify(nodeData?.headers || {}, null, 2)}
                  onChange={(e) => {
                    try {
                      updateData('headers', JSON.parse(e.target.value));
                    } catch {
                      // keep old value on parse error
                    }
                  }}
                  placeholder='{"Authorization": "Bearer ..."}'
                  className="mt-1 h-16 resize-none bg-gray-800 border-gray-700 text-gray-200 font-mono text-xs"
                />
              </div>
              <div>
                <Label className="text-xs text-gray-400">请求体 (JSON)</Label>
                <Textarea
                  value={(nodeData?.body as string) || ''}
                  onChange={(e) => updateData('body', e.target.value)}
                  placeholder='{"key": "value"}'
                  className="mt-1 h-24 resize-none bg-gray-800 border-gray-700 text-gray-200 font-mono text-xs"
                />
              </div>
            </>
          )}

          {/* 条件配置 */}
          {selectedNode.type === 'condition' && (
            <>
              <div>
                <Label className="text-xs text-gray-400">条件表达式</Label>
                <Textarea
                  value={(nodeData?.condition as string) || ''}
                  onChange={(e) => updateData('condition', e.target.value)}
                  placeholder="例如: variableName == 'value'"
                  className="mt-1 h-20 resize-none bg-gray-800 border-gray-700 text-gray-200 font-mono text-xs"
                />
              </div>
              <div className="text-xs text-gray-600">
                条件节点有两个输出: "是"(上方绿色) 和 "否"(下方红色)
              </div>
            </>
          )}

          {/* 循环配置 */}
          {selectedNode.type === 'loop' && (
            <>
              <div>
                <Label className="text-xs text-gray-400">循环类型</Label>
                <Select
                  value={(nodeData?.loopType as string) || 'for'}
                  onValueChange={(v) => updateData('loopType', v)}
                >
                  <SelectTrigger className="mt-1 bg-gray-800 border-gray-700 text-gray-200">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-gray-800 border-gray-700">
                    <SelectItem value="for">For 循环</SelectItem>
                    <SelectItem value="forEach">ForEach 循环</SelectItem>
                    <SelectItem value="while">While 循环</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {(nodeData?.loopType as string) !== 'while' && (
                <div>
                  <Label className="text-xs text-gray-400">循环次数</Label>
                  <Input
                    type="number"
                    value={(nodeData?.iterations as number) ?? 10}
                    onChange={(e) => updateData('iterations', parseInt(e.target.value))}
                    className="mt-1 bg-gray-800 border-gray-700 text-gray-200"
                  />
                </div>
              )}
              <div className="text-xs text-gray-600">
                循环节点有两个输出: "循环体"(上方粉色) 和 "循环结束"(下方灰色)
              </div>
            </>
          )}

          {/* 等待配置 */}
          {selectedNode.type === 'wait' && (
            <>
              <div>
                <Label className="text-xs text-gray-400">等待类型</Label>
                <Select
                  value={(nodeData?.waitType as string) || 'duration'}
                  onValueChange={(v) => updateData('waitType', v)}
                >
                  <SelectTrigger className="mt-1 bg-gray-800 border-gray-700 text-gray-200">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-gray-800 border-gray-700">
                    <SelectItem value="duration">固定时长</SelectItem>
                    <SelectItem value="until">直到指定时间</SelectItem>
                    <SelectItem value="event">等待事件</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {(nodeData?.waitType as string) === 'duration' && (
                <div>
                  <Label className="text-xs text-gray-400">等待时长 (毫秒)</Label>
                  <Input
                    type="number"
                    value={(nodeData?.duration as number) ?? 1000}
                    onChange={(e) => updateData('duration', parseInt(e.target.value))}
                    className="mt-1 bg-gray-800 border-gray-700 text-gray-200"
                  />
                </div>
              )}
            </>
          )}

          {/* 通知配置 */}
          {selectedNode.type === 'notify' && (
            <>
              <div>
                <Label className="text-xs text-gray-400">通知类型</Label>
                <Select
                  value={(nodeData?.notifyType as string) || 'message'}
                  onValueChange={(v) => updateData('notifyType', v)}
                >
                  <SelectTrigger className="mt-1 bg-gray-800 border-gray-700 text-gray-200">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-gray-800 border-gray-700">
                    <SelectItem value="message">消息</SelectItem>
                    <SelectItem value="email">邮件</SelectItem>
                    <SelectItem value="webhook">Webhook</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-gray-400">通知目标</Label>
                <Input
                  value={(nodeData?.target as string) || ''}
                  onChange={(e) => updateData('target', e.target.value)}
                  placeholder="输入通知目标（用户/频道/URL）"
                  className="mt-1 bg-gray-800 border-gray-700 text-gray-200"
                />
              </div>
              <div>
                <Label className="text-xs text-gray-400">通知内容</Label>
                <Textarea
                  value={(nodeData?.content as string) || ''}
                  onChange={(e) => updateData('content', e.target.value)}
                  placeholder="输入通知内容模板"
                  className="mt-1 h-20 resize-none bg-gray-800 border-gray-700 text-gray-200"
                />
              </div>
            </>
          )}

          {/* 开始/结束节点提示 */}
          {(selectedNode.type === 'start' || selectedNode.type === 'end') && (
            <div className="text-sm text-gray-500">
              这是一个{selectedNode.type === 'start' ? '开始' : '结束'}节点，无需额外配置。
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
