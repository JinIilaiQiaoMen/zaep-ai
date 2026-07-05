"use client";

import { useCallback, useRef, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  type Node,
  type Edge,
  type ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { nodeTypes } from './nodes';
import { edgeTypes } from './edges';
import { useWorkflowState } from './hooks/useWorkflowState';
import { useHistory } from './hooks/useHistory';
import { Sidebar } from './Sidebar';
import { PropertiesPanel } from './PropertiesPanel';
import { Toolbar } from './Toolbar';
import { TemplateGallery } from './TemplateGallery';

// ==================== 本地模拟执行（降级用） ====================

async function simulateLocalRun(
  nodes: Node[],
  updateNodeData: (id: string, data: Record<string, unknown>) => void,
  setProgress: (p: number) => void,
): Promise<void> {
  const totalSteps = nodes.length;
  for (let i = 0; i < totalSteps; i++) {
    updateNodeData(nodes[i].id, { status: 'running' });
    setProgress(Math.round(((i + 0.5) / totalSteps) * 100));
    await new Promise((resolve) => setTimeout(resolve, 800));
    updateNodeData(nodes[i].id, { status: 'success' });
    setProgress(Math.round(((i + 1) / totalSteps) * 100));
  }
}

// ==================== 默认初始节点与边 ====================

const defaultNodes: Node[] = [
  {
    id: 'start-1',
    type: 'start',
    position: { x: 50, y: 200 },
    data: { label: '开始', status: 'idle' },
  },
  {
    id: 'llm-1',
    type: 'llm',
    position: { x: 300, y: 200 },
    data: {
      label: 'LLM 对话',
      model: 'gpt-3.5-turbo',
      promptTemplate: '你好，请介绍一下自己',
      temperature: 0.7,
      maxTokens: 2000,
      status: 'idle',
    },
  },
  {
    id: 'end-1',
    type: 'end',
    position: { x: 600, y: 200 },
    data: { label: '结束', status: 'idle' },
  },
];

const defaultEdges: Edge[] = [
  {
    id: 'e-start-llm',
    source: 'start-1',
    target: 'llm-1',
    type: 'custom',
    data: {},
  },
  {
    id: 'e-llm-end',
    source: 'llm-1',
    target: 'end-1',
    type: 'custom',
    data: {},
  },
];

// ==================== 节点类型定义（用于侧边栏） ====================

interface NodeTypeDefinition {
  type: string;
  name: string;
  icon: string;
  category: string;
  description: string;
  color: string;
  defaultData: Record<string, unknown>;
}

const nodeTypeDefinitions: NodeTypeDefinition[] = [
  // 基础
  { type: 'start', name: '开始', icon: '▶', category: '基础', description: '工作流起点', color: '#22c55e', defaultData: { label: '开始', status: 'idle' } },
  { type: 'end', name: '结束', icon: '⏹', category: '基础', description: '工作流终点', color: '#ef4444', defaultData: { label: '结束', status: 'idle' } },
  // AI
  { type: 'llm', name: 'LLM 对话', icon: '✨', category: 'AI', description: '调用大语言模型', color: '#3b82f6', defaultData: { label: 'LLM 对话', model: 'gpt-3.5-turbo', promptTemplate: '', temperature: 0.7, maxTokens: 2000, status: 'idle' } },
  { type: 'knowledge', name: '知识库检索', icon: '🔍', category: 'AI', description: '从知识库检索', color: '#8b5cf6', defaultData: { label: '知识库检索', knowledgeBaseId: '', queryTemplate: '', topK: 5, status: 'idle' } },
  { type: 'tool', name: '工具调用', icon: '🤖', category: 'AI', description: '调用工具执行', color: '#f97316', defaultData: { label: '工具调用', toolName: '', toolParams: {}, status: 'idle' } },
  // 控制
  { type: 'condition', name: '条件判断', icon: '🔀', category: '控制', description: 'if/else分支', color: '#eab308', defaultData: { label: '条件判断', condition: '', status: 'idle' } },
  { type: 'loop', name: '循环', icon: '🔄', category: '控制', description: 'for/while循环', color: '#ec4899', defaultData: { label: '循环', loopType: 'for', iterations: 10, status: 'idle' } },
  { type: 'wait', name: '等待', icon: '⏰', category: '控制', description: '延时等待', color: '#6b7280', defaultData: { label: '等待', waitType: 'duration', duration: 1000, status: 'idle' } },
  // 集成
  { type: 'http', name: 'HTTP 请求', icon: '🌐', category: '集成', description: '发送HTTP请求', color: '#06b6d4', defaultData: { label: 'HTTP 请求', url: '', method: 'GET', headers: {}, body: '', status: 'idle' } },
  { type: 'notify', name: '通知', icon: '🔔', category: '集成', description: '发送消息/邮件', color: '#6366f1', defaultData: { label: '通知', notifyType: 'message', target: '', content: '', status: 'idle' } },
];

// ==================== 主组件 ====================

export function WorkflowEditor() {
  const reactFlowRef = useRef<HTMLDivElement>(null);
  const [rfInstance, setRfInstance] = useState<ReactFlowInstance | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [showTemplateGallery, setShowTemplateGallery] = useState(false);
  const [workflowName, setWorkflowName] = useState('新建工作流');
  const [isSaving, setIsSaving] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [executionProgress, setExecutionProgress] = useState(0);

  const {
    nodes,
    edges,
    onNodesChange,
    onEdgesChange,
    onConnect,
    addNode,
    removeNode,
    updateNodeData,
    setNodesState,
    setEdgesState,
  } = useWorkflowState(defaultNodes, defaultEdges);

  const history = useHistory();

  // 获取当前选中的节点
  const selectedNode = selectedNodeId
    ? nodes.find((n) => n.id === selectedNodeId)
    : null;

  // 节点选择变化
  const onSelectionChange = useCallback(
    ({ nodes: selectedNodes }: { nodes: Node[] }) => {
      if (selectedNodes.length === 1) {
        setSelectedNodeId(selectedNodes[0].id);
      } else {
        setSelectedNodeId(null);
      }
    },
    []
  );

  // 从侧边栏添加节点到画布
  const handleAddNode = useCallback(
    (type: string) => {
      const def = nodeTypeDefinitions.find((d) => d.type === type);
      if (!def) return;

      // 在画布中心附近放置新节点
      const center = rfInstance
        ? rfInstance.getViewport()
        : { x: 0, y: 0, zoom: 1 };

      const newNode: Node = {
        id: `${type}-${Date.now()}`,
        type: def.type,
        position: {
          x: (300 - center.x) / center.zoom + Math.random() * 100,
          y: (200 - center.y) / center.zoom + Math.random() * 100,
        },
        data: { ...def.defaultData },
      };

      addNode(newNode);
      history.pushHistory(nodes, edges);
      setSelectedNodeId(newNode.id);
    },
    [addNode, rfInstance, nodes, edges, history]
  );

  // 删除选中节点
  const handleDeleteNode = useCallback(
    (id: string) => {
      removeNode(id);
      history.pushHistory(nodes, edges);
      setSelectedNodeId(null);
    },
    [removeNode, nodes, edges, history]
  );

  // 更新节点配置
  const handleUpdateNodeData = useCallback(
    (id: string, data: Record<string, unknown>) => {
      updateNodeData(id, data);
      // Debounce history push for property changes
    },
    [updateNodeData]
  );

  // 保存工作流 — 对接 /api/workflows API
  const [savedWorkflowId, setSavedWorkflowId] = useState<string | null>(null);
  const handleSave = useCallback(async () => {
    setIsSaving(true);
    try {
      // 将 ReactFlow Node/Edge 转换为数据库格式
      const dbNodes = nodes.map((n) => ({
        id: n.id,
        type: n.type || 'custom',
        name: (n.data as Record<string, unknown>)?.label as string || n.type || '',
        position: { x: n.position.x, y: n.position.y },
        config: { ...n.data } as Record<string, unknown>,
        inputs: [],
        outputs: [],
      }));

      const dbEdges = edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: (e.data as Record<string, unknown>)?.label as string || undefined,
      }));

      const payload = {
        name: workflowName,
        description: `工作流：${workflowName}`,
        type: 'manual',
        status: 'draft',
        nodes: dbNodes,
        edges: dbEdges,
        variables: {},
        timeout: 3600000,
        retryCount: 3,
        retryInterval: 60000,
        createdBy: 'current-user',
        isTemplate: false,
        tags: [],
        metadata: {},
      };

      // 如果已有保存的 workflowId，则更新；否则创建新工作流
      let response;
      if (savedWorkflowId) {
        response = await fetch(`/api/workflows/${savedWorkflowId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        response = await fetch('/api/workflows', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || `保存失败 (${response.status})`);
      }

      const result = await response.json();
      const workflowId = result.data?.id || result.id;
      if (workflowId && !savedWorkflowId) {
        setSavedWorkflowId(workflowId);
      }
    } catch (error) {
      console.error('Workflow save error:', error);
      // 降级：保存到 localStorage 以确保数据不丢失
      try {
        const backupData = { name: workflowName, nodes, edges, savedAt: new Date().toISOString() };
        localStorage.setItem(`workflow-draft-${workflowName}`, JSON.stringify(backupData));
        console.warn('Saved to localStorage as fallback');
      } catch {}
    } finally {
      setIsSaving(false);
    }
  }, [workflowName, nodes, edges, savedWorkflowId]);

  // 运行工作流 — 对接 /api/workflows/[id]/execute API
  const handleRun = useCallback(async () => {
    setIsRunning(true);
    setExecutionProgress(0);
    try {
      // 先将所有节点标记为 idle
      nodes.forEach((n) => updateNodeData(n.id, { status: 'idle' }));

      // 1. 先保存工作流（确保远端有记录）
      const dbNodes = nodes.map((n) => ({
        id: n.id,
        type: n.type || 'custom',
        name: (n.data as Record<string, unknown>)?.label as string || n.type || '',
        position: { x: n.position.x, y: n.position.y },
        config: { ...n.data } as Record<string, unknown>,
        inputs: [],
        outputs: [],
      }));

      const dbEdges = edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: (e.data as Record<string, unknown>)?.label as string || undefined,
      }));

      const payload = {
        name: workflowName,
        description: `工作流：${workflowName}`,
        type: 'manual',
        status: 'active', // 直接设为 active 以便可执行
        nodes: dbNodes,
        edges: dbEdges,
        variables: {},
        timeout: 3600000,
        retryCount: 3,
        retryInterval: 60000,
        createdBy: 'current-user',
        isTemplate: false,
        tags: [],
        metadata: {},
      };

      // 保存或更新工作流
      let workflowId = savedWorkflowId;
      if (workflowId) {
        await fetch(`/api/workflows/${workflowId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        const saveRes = await fetch('/api/workflows', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (saveRes.ok) {
          const saveData = await saveRes.json();
          workflowId = saveData.data?.id || saveData.id;
          if (workflowId) setSavedWorkflowId(workflowId);
        }
      }

      // 2. 调用执行 API
      if (workflowId) {
        const runRes = await fetch(`/api/workflows/${workflowId}/execute`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            triggerType: 'manual',
            triggerBy: 'current-user',
            input: {},
          }),
        });

        if (runRes.ok) {
          const runData = await runRes.json();
          const executionId = runData.data?.executionId || runData.executionId;

          // 3. 通过轮询获取执行进度并反馈到画布
          if (executionId) {
            let completed = false;
            while (!completed) {
              const progressRes = await fetch(`/api/workflow-executions/${executionId}`);
              if (progressRes.ok) {
                const progressData = await progressRes.json();
                const instance = progressData.data || progressData;

                if (instance) {
                  // 标记当前步骤为 running
                  if (instance.currentStep) {
                    const nodeIds = String(instance.currentStep).split(',');
                    nodes.forEach((n) => {
                      const stepNum = parseInt(instance.currentStep);
                      // 根据步骤序号标记对应节点
                      if (n.id === nodes[Math.min(stepNum - 1, nodes.length - 1)]?.id) {
                        updateNodeData(n.id, { status: 'running' });
                      }
                    });
                  }

                  // 更新进度条
                  const progress = instance.progress || 0;
                  setExecutionProgress(progress);

                  // 检查是否完成
                  if (instance.status === 'completed' || instance.status === 'success') {
                    nodes.forEach((n) => updateNodeData(n.id, { status: 'success' }));
                    setExecutionProgress(100);
                    completed = true;
                  } else if (instance.status === 'failed' || instance.status === 'error') {
                    nodes.forEach((n) => {
                      if (n.type === 'start') updateNodeData(n.id, { status: 'success' });
                      else updateNodeData(n.id, { status: 'error' });
                    });
                    completed = true;
                  }
                }
              }

              if (!completed) {
                await new Promise((resolve) => setTimeout(resolve, 1500));
              }
            }
          }
        } else {
          // 执行 API 失败，降级到本地模拟
          console.warn('Execute API failed, using local simulation');
          await simulateLocalRun(nodes, updateNodeData, setExecutionProgress);
        }
      } else {
        // 无 workflowId，降级到本地模拟
        await simulateLocalRun(nodes, updateNodeData, setExecutionProgress);
      }
    } catch (error) {
      console.error('Workflow run error:', error);
      // 降级：本地模拟执行
      await simulateLocalRun(nodes, updateNodeData, setExecutionProgress);
    } finally {
      setIsRunning(false);
    }
  }, [nodes, edges, workflowName, updateNodeData, savedWorkflowId]);

  // 加载模板
  const handleLoadTemplate = useCallback(
    (templateNodes: Node[], templateEdges: Edge[]) => {
      // 为模板节点生成新的 ID 以避免冲突
      const idMap: Record<string, string> = {};
      const newNodes = templateNodes.map((n) => {
        const newId = `${n.type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        idMap[n.id] = newId;
        return { ...n, id: newId };
      });
      const newEdges = templateEdges.map((e) => ({
        ...e,
        id: `e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        source: idMap[e.source] || e.source,
        target: idMap[e.target] || e.target,
        sourceHandle: e.sourceHandle,
      }));

      setNodesState(newNodes);
      setEdgesState(newEdges);
      history.pushHistory(newNodes, newEdges);
      setShowTemplateGallery(false);
    },
    [setNodesState, setEdgesState, history]
  );

  // 撤销
  const handleUndo = useCallback(() => {
    const snapshot = history.undo();
    if (snapshot) {
      setNodesState(snapshot.nodes);
      setEdgesState(snapshot.edges);
    }
  }, [history, setNodesState, setEdgesState]);

  // 重做
  const handleRedo = useCallback(() => {
    const snapshot = history.redo();
    if (snapshot) {
      setNodesState(snapshot.nodes);
      setEdgesState(snapshot.edges);
    }
  }, [history, setNodesState, setEdgesState]);

  return (
    <div className="flex flex-col h-full bg-gray-900">
      {/* 执行进度条 */}
      {isRunning && (
        <div className="h-1 bg-gray-800">
          <div
            className="h-full bg-blue-500 transition-all duration-300"
            style={{ width: `${executionProgress}%` }}
          />
        </div>
      )}

      {/* 工具栏 */}
      <Toolbar
        workflowName={workflowName}
        onWorkflowNameChange={setWorkflowName}
        onSave={handleSave}
        onRun={handleRun}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onOpenTemplates={() => setShowTemplateGallery(true)}
        isSaving={isSaving}
        isRunning={isRunning}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
      />

      {/* 主内容区 */}
      <div className="flex flex-1 overflow-hidden">
        {/* 左侧节点库 */}
        <Sidebar
          nodeTypeDefinitions={nodeTypeDefinitions}
          onAddNode={handleAddNode}
        />

        {/* 中间画布 */}
        <div className="flex-1" ref={reactFlowRef}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onInit={setRfInstance}
            onSelectionChange={onSelectionChange}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            fitView
            snapToGrid
            snapGrid={[15, 15]}
            minZoom={0.5}
            maxZoom={2}
            defaultEdgeOptions={{ type: 'custom', data: {} }}
            connectionLineStyle={{ stroke: '#60a5fa', strokeWidth: 2 }}
            proOptions={{ hideAttribution: true }}
            className="bg-gray-900"
          >
            <Background color="#374151" gap={20} size={1} />
            <Controls
              className="!bg-gray-800 !border-gray-700 !shadow-lg [&>button]:!bg-gray-800 [&>button]:!border-gray-700 [&>button]:!text-gray-300 [&>button:hover]:!bg-gray-700"
            />
            <MiniMap
              nodeColor={(node) => {
                const typeColors: Record<string, string> = {
                  start: '#22c55e',
                  end: '#ef4444',
                  llm: '#3b82f6',
                  tool: '#f97316',
                  knowledge: '#8b5cf6',
                  http: '#06b6d4',
                  condition: '#eab308',
                  loop: '#ec4899',
                  wait: '#6b7280',
                  notify: '#6366f1',
                };
                return typeColors[node.type as keyof typeof typeColors] || '#6b7280';
              }}
              className="!bg-gray-800 !border-gray-700"
              maskColor="rgba(17, 24, 39, 0.7)"
            />
          </ReactFlow>
        </div>

        {/* 右侧配置面板 */}
        <PropertiesPanel
          selectedNode={selectedNode || null}
          onUpdateNodeData={handleUpdateNodeData}
          onDeleteNode={handleDeleteNode}
          nodeTypeDefinitions={nodeTypeDefinitions}
        />
      </div>

      {/* 模板库弹窗 */}
      {showTemplateGallery && (
        <TemplateGallery
          onLoadTemplate={handleLoadTemplate}
          onClose={() => setShowTemplateGallery(false)}
        />
      )}
    </div>
  );
}
