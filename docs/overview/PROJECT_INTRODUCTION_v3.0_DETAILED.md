# 智元企业AI中台（ZAEP）v3.0 详细技术实现文档

> **版本**：v3.0  
> **更新日期**：2026-05-26  
> **技术栈**：Next.js 16 + React 19 + TypeScript + PostgreSQL + Drizzle ORM

---

## 目录

1. [系统架构详解](#一系统架构详解)
2. [核心功能模块详细实现](#二核心功能模块详细实现)
3. [数据库设计详解](#三数据库设计详解)
4. [API 接口规范详解](#四api-接口规范详解)
5. [部署与运维详解](#五部署与运维详解)

---

## 一、系统架构详解

### 1.1 技术架构分层设计

#### 表现层（Presentation Layer）

**技术选型**：
- **Next.js 16 App Router**：采用最新的 App Router 架构，支持服务端渲染（SSR）和静态生成（SSG）
- **React 19**：利用最新的 React 特性，如服务器组件、并发渲染等
- **shadcn/ui**：基于 Radix UI 的企业级组件库，提供专业的商务风格
- **Three.js**：用于全球 3D 业务看板的可视化渲染
- **Recharts**：数据图表库，用于业务数据分析展示

**核心文件结构**：
```
src/
├── app/
│   ├── (routes)/            # 页面路由
│   │   ├── agent-console/   # 智能体控制台
│   │   ├── trade/           # 外贸业务模块
│   │   ├── enterprise/      # 企业管理
│   │   └── ...
│   └── api/                 # API 路由
├── components/
│   ├── ui/                  # shadcn/ui 组件
│   ├── layout/              # 布局组件
│   └── business/            # 业务组件
└── lib/
    └── hooks/               # 自定义 Hooks
```

#### API 层（API Layer）

**架构设计**：
- 采用 Next.js Route Handler 实现 RESTful API
- 统一响应格式规范
- 中间件支持认证、权限验证、日志记录

**核心 API 模块**：
- `/api/agents/*`：智能体管理
- `/api/tasks/*`：任务管理
- `/api/knowledge-bases/*`：知识库管理
- `/api/collaboration/*`：多智能体协作
- `/api/notifications/*`：通知系统
- `/api/audit-logs/*`：审计日志

#### 业务逻辑层（Business Logic Layer）

**核心管理器**：
- [AgentManager](file:///c:/Users/rcg16/Downloads/project_20260427_023528/projects/src/storage/database/agentManager.ts)：智能体生命周期管理
- [TaskManager](file:///c:/Users/rcg16/Downloads/project_20260427_023528/projects/src/storage/database/taskManager.ts)：任务调度与执行
- [KnowledgeBaseManager](file:///c:/Users/rcg16/Downloads/project_20260427_023528/projects/src/storage/database/knowledgeBaseManager.ts)：知识库管理
- [WorkflowEngine](file:///c:/Users/rcg16/Downloads/project_20260427_023528/projects/src/lib/workflow/executor.ts)：工作流引擎
- [RAGEngine]()：RAG 增强检索引擎

#### 数据访问层（Data Access Layer）

**技术选型**：
- **Drizzle ORM**：类型安全的数据库 ORM，支持 SQL 构建和查询
- **PostgreSQL**：主数据库，支持关系型数据存储
- **Redis**：缓存层，用于会话管理和热点数据缓存
- **S3**：对象存储，用于文件和文档存储

**数据库连接管理**：
```typescript
// src/lib/db-client.ts
export async function getDb(schema: any) {
  // 数据库连接池管理
  // 支持多租户隔离
  // 连接健康检查
}
```

---

## 二、核心功能模块详细实现

### 2.1 全球 3D 业务看板模块

#### 架构设计

**技术栈**：Three.js + React Three Fiber（可选）

**组件层次结构**：
```
GlobeWrapper (SSR 安全包装)
  └── Globe3D (核心 3D 组件)
       ├── EarthModel (地球模型)
       ├── CountryNodes (业务节点)
       ├── BusinessFlows (业务流向)
       └── HeatmapOverlay (热力图)
```

#### 核心实现详解

**1. GlobeWrapper 组件** ([GlobeWrapper.tsx](file:///c:/Users/rcg16/Downloads/project_20260427_023528/projects/src/components/trade/GlobeWrapper.tsx))

```typescript
// 动态导入避免 SSR 问题
const Globe3DDynamic = dynamic(() => import("./Globe3D"), { ssr: false });

// 数据接口定义
export interface CountryNode {
  id: string;
  name: string;
  lat: number;
  lng: number;
  value: number;
  color: string;
  revenue: number;
  orders: number;
  customers: number;
  type: "factory" | "warehouse" | "customer" | "supplier";
  status: "normal" | "warning" | "critical";
}

export interface BusinessFlow {
  id: string;
  from: string;
  to: string;
  type: "logistics" | "finance" | "information";
  volume: number;
  color: string;
}
```

**2. 3D 地球渲染实现**

```typescript
// Globe3D.tsx 核心实现
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';

export default function Globe3D({ countries, flows, onCountrySelect }: Globe3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const earthGroupRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    // 1. 初始化场景
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0a1a);
    
    // 2. 初始化相机
    const camera = new THREE.PerspectiveCamera(
      75,
      containerRef.current.clientWidth / containerRef.current.clientHeight,
      0.1,
      1000
    );
    camera.position.z = 5;

    // 3. 初始化渲染器
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(
      containerRef.current.clientWidth,
      containerRef.current.clientHeight
    );
    containerRef.current.appendChild(renderer.domElement);

    // 4. 创建地球模型
    const earthGeometry = new THREE.SphereGeometry(2, 64, 64);
    const earthMaterial = new THREE.MeshPhongMaterial({
      color: 0x2233aa,
      transparent: true,
      opacity: 0.8,
    });
    const earth = new THREE.Mesh(earthGeometry, earthMaterial);
    const group = new THREE.Group();
    group.add(earth);
    scene.add(group);

    // 5. 添加光照
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);
    
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
    directionalLight.position.set(5, 3, 5);
    scene.add(directionalLight);

    // 6. 添加控制器
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;

    // 7. 渲染循环
    function animate() {
      requestAnimationFrame(animate);
      controls.update();
      group.rotation.y += 0.001;
      renderer.render(scene, camera);
    }
    animate();

    // 8. 存储引用
    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;
    earthGroupRef.current = group;

    // 9. 清理函数
    return () => {
      renderer.dispose();
      containerRef.current?.removeChild(renderer.domElement);
    };
  }, []);

  // 添加业务节点和流向
  useEffect(() => {
    if (!sceneRef.current || !earthGroupRef.current) return;
    
    // 清理旧节点
    // 添加新的业务节点
    // 添加业务流向
  }, [countries, flows]);

  return <div ref={containerRef} className="w-full h-full" />;
}
```

**3. 业务节点渲染**

```typescript
// 创建业务节点
function createCountryNode(country: CountryNode): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(0.05, 16, 16);
  const material = new THREE.MeshBasicMaterial({ 
    color: country.status === 'critical' ? 0xff0000 :
           country.status === 'warning' ? 0xffa500 : 0x00ff00
  });
  const mesh = new THREE.Mesh(geometry, material);
  
  // 经纬度转换为 3D 坐标
  const phi = (90 - country.lat) * (Math.PI / 180);
  const theta = (country.lng + 180) * (Math.PI / 180);
  const radius = 2.1; // 略大于地球半径
  
  mesh.position.x = -radius * Math.sin(phi) * Math.cos(theta);
  mesh.position.y = radius * Math.cos(phi);
  mesh.position.z = radius * Math.sin(phi) * Math.sin(theta);
  
  // 存储数据
  mesh.userData = { country };
  
  return mesh;
}
```

**4. 业务流向可视化**

```typescript
// 创建贝塞尔曲线路径
function createFlowLine(flow: BusinessFlow, nodes: Map<string, CountryNode>): THREE.Line {
  const fromNode = nodes.get(flow.from);
  const toNode = nodes.get(flow.to);
  if (!fromNode || !toNode) return null;

  // 创建控制点实现弧形效果
  const curve = new THREE.CatmullRomCurve3([
    // 起点
    new THREE.Vector3(/* from 坐标 */),
    // 控制点（提升高度）
    new THREE.Vector3(/* control 坐标 */),
    // 终点
    new THREE.Vector3(/* to 坐标 */)
  ]);

  const points = curve.getPoints(50);
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.LineBasicMaterial({ 
    color: flow.color,
    transparent: true,
    opacity: 0.8
  });

  return new THREE.Line(geometry, material);
}
```

**5. 热力图实现**

```typescript
// 使用 Canvas 生成热力图纹理
function createHeatmapTexture(data: CountryNode[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  
  if (!ctx) return new THREE.CanvasTexture(canvas);
  
  // 绘制热力图
  data.forEach(node => {
    // 将经纬度映射到 Canvas 坐标
    const x = ((node.lng + 180) / 360) * canvas.width;
    const y = ((90 - node.lat) / 180) * canvas.height;
    
    // 创建径向渐变
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, node.value * 5);
    gradient.addColorStop(0, `rgba(255, 0, 0, 0.8)`);
    gradient.addColorStop(0.5, `rgba(255, 255, 0, 0.4)`);
    gradient.addColorStop(1, 'rgba(0, 0, 255, 0)');
    
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, node.value * 5, 0, Math.PI * 2);
    ctx.fill();
  });

  return new THREE.CanvasTexture(canvas);
}
```

#### 数据实时更新机制

```typescript
// WebSocket 实时数据推送
useEffect(() => {
  const ws = new WebSocket('ws://localhost:8080/global-data');
  
  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    // 更新节点数据
    // 触发重渲染
  };
  
  return () => ws.close();
}, []);
```

---

### 2.2 智能体控制台模块

#### 对话面板实现

**1. 流式响应实现**

```typescript
// src/app/api/chat/route.ts
import { streamText } from '@/lib/llm-client';

export async function POST(request: Request) {
  const { messages, agentId } = await request.json();

  // 创建可读取流
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      try {
        // 调用 LLM 流式接口
        const llmStream = await streamText({
          messages,
          agentId,
          onChunk: (chunk) => {
            controller.enqueue(encoder.encode(chunk));
          },
          onComplete: () => {
            controller.close();
          }
        });
      } catch (error) {
        controller.error(error);
      }
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Transfer-Encoding': 'chunked',
    },
  });
}
```

**2. 前端流式渲染**

```typescript
// src/components/ChatPanel.tsx
async function sendMessage(content: string) {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, agentId }),
  });

  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  let aiMessage = '';

  if (reader) {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      aiMessage += decoder.decode(value);
      // 实时更新 UI
      updateAIMessage(aiMessage);
    }
  }
}
```

#### 智能体树形结构管理

**1. 数据结构设计**

```typescript
// src/types/agent.ts
export interface Agent {
  id: string;
  name: string;
  role: string;
  department: string;
  parentId?: string;  // 支持树形结构
  description: string;
  systemPrompt: string;
  capabilities: string[];
  knowledgeBaseId?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
```

**2. AgentManager 实现** ([agentManager.ts](file:///c:/Users/rcg16/Downloads/project_20260427_023528/projects/src/storage/database/agentManager.ts))

```typescript
export class AgentManager {
  // 获取智能体树形结构
  async getAgentTree(): Promise<Agent[]> {
    const db = await getDb(schema);
    const allAgents: Agent[] = await db.query.agents.findMany({
      where: eq(agents.isActive, true),
    });

    // 构建树形结构
    const agentMap = new Map<string, Agent & { children?: Agent[] }>();
    const roots: (Agent & { children?: Agent[] })[] = [];

    // 先将所有智能体存入 Map
    allAgents.forEach((agent: Agent) => {
      agentMap.set(agent.id, { ...agent, children: [] });
    });

    // 构建父子关系
    allAgents.forEach((agent: Agent) => {
      const agentWithChildren = agentMap.get(agent.id)!;
      if (agent.parentId && agentMap.has(agent.parentId)) {
        const parent = agentMap.get(agent.parentId)!;
        if (!parent.children) parent.children = [];
        parent.children.push(agentWithChildren);
      } else {
        roots.push(agentWithChildren);
      }
    });

    return roots;
  }
}
```

**3. 前端树形组件** ([AgentTree.tsx](file:///c:/Users/rcg16/Downloads/project_20260427_023528/projects/src/components/AgentTree.tsx))

```typescript
// 递归渲染树形结构
function AgentTreeItem({ agent, level = 0 }: { agent: Agent & { children?: Agent[] }, level?: number }) {
  const [isExpanded, setIsExpanded] = useState(true);
  const hasChildren = agent.children && agent.children.length > 0;

  return (
    <div className="select-none">
      <div 
        className="flex items-center gap-2 py-1 px-2 hover:bg-muted rounded cursor-pointer"
        style={{ paddingLeft: `${level * 16}px` }}
        onClick={() => hasChildren && setIsExpanded(!isExpanded)}
      >
        {hasChildren && (
          <ChevronRight 
            className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-90' : ''}`}
          />
        )}
        {!hasChildren && <div className="w-4" />}
        <User className="w-4 h-4" />
        <span className="text-sm">{agent.name}</span>
        <Badge variant="outline" className="text-xs">{agent.role}</Badge>
      </div>
      
      {isExpanded && hasChildren && agent.children?.map(child => (
        <AgentTreeItem key={child.id} agent={child} level={level + 1} />
      ))}
    </div>
  );
}
```

---

### 2.3 多智能体协作框架

#### 核心架构设计

```
Coordinator (协调者)
    ↓
MessageBus (消息总线)
    ↓
Agent1 ←→ Agent2 ←→ Agent3
    ↓
Shared Memory (共享记忆)
```

#### 协调者（Coordinator）实现

```typescript
// src/lib/agent-collab/coordinator.ts
export class Coordinator {
  private messageBus: MessageBus;
  private agents: Map<string, AgentRuntime>;
  private taskQueue: TaskQueue;

  constructor() {
    this.messageBus = new MessageBus();
    this.agents = new Map();
    this.taskQueue = new TaskQueue();
  }

  // 分解任务
  async decomposeTask(task: Task): Promise<SubTask[]> {
    // 调用 LLM 分析任务
    const analysis = await analyzeTask(task);
    
    // 分解为子任务
    const subTasks = await this.createSubTasks(analysis);
    
    // 分配给合适的智能体
    return this.assignTasks(subTasks);
  }

  // 分配任务给智能体
  async assignTasks(subTasks: SubTask[]): Promise<Assignment[]> {
    const assignments: Assignment[] = [];
    
    for (const subTask of subTasks) {
      const bestAgent = await this.findBestAgent(subTask);
      assignments.push({
        taskId: subTask.id,
        agentId: bestAgent.id,
        status: 'pending'
      });
    }
    
    return assignments;
  }

  // 执行协作
  async executeCollaboration(task: Task): Promise<TaskResult> {
    // 1. 分解任务
    const subTasks = await this.decomposeTask(task);
    
    // 2. 创建协作会话
    const session = await this.createCollaborationSession(subTasks);
    
    // 3. 启动智能体执行
    const results = await Promise.all(
      subTasks.map(subTask => this.executeSubTask(subTask, session))
    );
    
    // 4. 汇总结果
    return this.synthesizeResults(results);
  }
}
```

#### 消息总线（MessageBus）实现

```typescript
// src/lib/agent-collab/message-bus.ts
export class MessageBus {
  private subscribers: Map<string, Set<(message: Message) => void>>;
  private messageHistory: Message[];

  constructor() {
    this.subscribers = new Map();
    this.messageHistory = [];
  }

  // 发布消息
  publish(topic: string, message: Message): void {
    message.timestamp = new Date();
    this.messageHistory.push(message);
    
    const subscribers = this.subscribers.get(topic);
    if (subscribers) {
      subscribers.forEach(callback => callback(message));
    }
  }

  // 订阅主题
  subscribe(topic: string, callback: (message: Message) => void): () => void {
    if (!this.subscribers.has(topic)) {
      this.subscribers.set(topic, new Set());
    }
    
    this.subscribers.get(topic)!.add(callback);
    
    // 返回取消订阅函数
    return () => {
      this.subscribers.get(topic)?.delete(callback);
    };
  }

  // 请求-响应模式
  async request(topic: string, request: Message, timeout = 30000): Promise<Message> {
    return new Promise((resolve, reject) => {
      const responseTopic = `${topic}:response:${request.id}`;
      const timer = setTimeout(() => reject(new Error('Request timeout')), timeout);
      
      const unsubscribe = this.subscribe(responseTopic, (response) => {
        clearTimeout(timer);
        unsubscribe();
        resolve(response);
      });
      
      this.publish(topic, request);
    });
  }
}
```

#### 智能体运行时（AgentRuntime）

```typescript
// src/lib/agent-collab/agent-runtime.ts
export class AgentRuntime {
  private agent: Agent;
  private messageBus: MessageBus;
  private memory: AgentMemory;

  constructor(agent: Agent, messageBus: MessageBus) {
    this.agent = agent;
    this.messageBus = messageBus;
    this.memory = new AgentMemory(agent.id);
    
    this.subscribeToMessages();
  }

  private subscribeToMessages() {
    // 订阅分配给自己的任务
    this.messageBus.subscribe(`agent:${this.agent.id}:task`, async (message) => {
      await this.handleTask(message.payload);
    });
    
    // 订阅广播消息
    this.messageBus.subscribe('broadcast', async (message) => {
      await this.handleBroadcast(message);
    });
  }

  async handleTask(task: SubTask) {
    // 更新任务状态
    this.updateTaskStatus(task.id, 'in_progress');
    
    try {
      // 执行任务
      const result = await this.executeTask(task);
      
      // 发布结果
      this.messageBus.publish('task:completed', {
        taskId: task.id,
        agentId: this.agent.id,
        result
      });
      
      this.updateTaskStatus(task.id, 'completed');
    } catch (error) {
      this.updateTaskStatus(task.id, 'failed');
      this.messageBus.publish('task:failed', {
        taskId: task.id,
        agentId: this.agent.id,
        error: error.message
      });
    }
  }

  private async executeTask(task: SubTask) {
    // 从记忆中获取上下文
    const context = await this.memory.getRelevantContext(task.description);
    
    // 构建提示词
    const prompt = this.buildPrompt(task, context);
    
    // 调用 LLM
    const response = await this.callLLM(prompt);
    
    // 保存到记忆
    await this.memory.addInteraction({
      task,
      response,
      timestamp: new Date()
    });
    
    return response;
  }
}
```

#### 前端协作画布实现

```typescript
// src/components/collaboration/CollaborationCanvas.tsx
import { useEffect, useRef, useState } from 'react';
import ReactFlow, {
  ReactFlowProvider,
  addEdge,
  useNodesState,
  useEdgesState,
  Controls,
  Background,
  MiniMap,
  Node,
  Edge,
} from 'reactflow';
import 'reactflow/dist/style.css';

function CollaborationCanvas({ session }: { session: CollaborationSession }) {
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [reactFlowInstance, setReactFlowInstance] = useState<any>(null);

  // 从会话数据构建节点和边
  useEffect(() => {
    const newNodes: Node[] = session.agents.map((agent, index) => ({
      id: agent.id,
      type: 'agent',
      position: { x: index * 200, 100 },
      data: { label: agent.name, agent },
    }));

    const newEdges: Edge[] = session.messages
      .filter(msg => msg.type === 'agent_to_agent')
      .map(msg => ({
        id: msg.id,
        source: msg.from,
        target: msg.to,
        animated: true,
      }));

    setNodes(newNodes);
    setEdges(newEdges);
  }, [session, setNodes, setEdges]);

  const onConnect = (params: any) => setEdges((eds) => addEdge(params, eds));

  return (
    <div ref={reactFlowWrapper} className="w-full h-[600px]">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onInit={setReactFlowInstance}
        fitView
      >
        <Background />
        <Controls />
        <MiniMap />
      </ReactFlow>
    </div>
  );
}
```

---

### 2.4 通知系统实现

#### 系统架构

```
WebSocket Server
    ↓
Notification Service
    ↓
Frontend Hooks (useNotification)
    ↓
UI Components (NotificationCenter, NotificationToast)
```

#### 通知数据结构

```typescript
// src/types/notification.ts
export type NotificationType =
  | 'task_assigned'
  | 'workflow_completed'
  | 'workflow_failed'
  | 'agent_response'
  | 'system_alert'
  | 'cost_warning'
  | 'knowledge_updated'
  | 'message_received';

export type NotificationPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, any>;
  priority: NotificationPriority;
  read: boolean;
  readAt?: Date;
  createdAt: Date;
}
```

#### Notification Hook 实现 ([use-notification.ts](file:///c:/Users/rcg16/Downloads/project_20260427_023528/projects/src/hooks/use-notification.ts))

```typescript
import { useState, useEffect, useCallback, createContext, useContext } from 'react';
import { io, Socket } from 'socket.io-client';

interface NotificationContextType {
  notifications: Notification[];
  unreadCount: number;
  isConnected: boolean;
  isLoading: boolean;
  fetchNotifications: () => Promise<void>;
  markAsRead: (ids: string[]) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (ids: string[]) => Promise<void>;
  clearAll: () => Promise<void>;
  sendNotification: (notification: Omit<Notification, 'id' | 'createdAt' | 'read'>) => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | null>(null);

export function NotificationProvider({ children, userId }: { children: React.ReactNode, userId: string }) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [socket, setSocket] = useState<Socket | null>(null);

  // 初始化 WebSocket 连接
  useEffect(() => {
    const newSocket = io(process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:8080', {
      query: { userId }
    });

    newSocket.on('connect', () => setIsConnected(true));
    newSocket.on('disconnect', () => setIsConnected(false));
    newSocket.on('notification', (notification: Notification) => {
      setNotifications(prev => [notification, ...prev]);
    });

    setSocket(newSocket);
    return () => newSocket.disconnect();
  }, [userId]);

  // 获取通知列表
  const fetchNotifications = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/notifications');
      const data = await response.json();
      setNotifications(data.notifications);
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // 标记已读
  const markAsRead = useCallback(async (ids: string[]) => {
    await fetch('/api/notifications/mark-read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids })
    });
    
    setNotifications(prev => prev.map(n => 
      ids.includes(n.id) ? { ...n, read: true, readAt: new Date() } : n
    ));
  }, []);

  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <NotificationContext.Provider value={{
      notifications,
      unreadCount,
      isConnected,
      isLoading,
      fetchNotifications,
      markAsRead,
      markAllAsRead: () => markAsRead(notifications.filter(n => !n.read).map(n => n.id)),
      deleteNotification: async (ids) => { /* 实现 */ },
      clearAll: async () => { /* 实现 */ },
      sendNotification: async (notification) => { /* 实现 */ },
    }}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotification({ userId }: { userId?: string } = {}) {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotification must be used within a NotificationProvider');
  }
  return context;
}
```

#### 通知中心组件 ([notification.tsx](file:///c:/Users/rcg16/Downloads/project_20260427_023528/projects/src/components/ui/notification.tsx))

```typescript
// 通知项组件
function NotificationItem({ notification, onMarkRead, onDelete }: NotificationItemProps) {
  const [isHovered, setIsHovered] = useState(false);
  
  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    
    if (diff < 60000) return '刚刚';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}分钟前`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}小时前`;
    if (diff < 604800000) return `${Math.floor(diff / 86400000)}天前`;
    return date.toLocaleDateString('zh-CN');
  };

  return (
    <div
      className={cn(
        'p-4 border-b border-border transition-colors',
        !notification.read && 'bg-primary/5',
        isHovered && 'bg-muted/50'
      )}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="flex gap-3">
        {/* 图标 */}
        <div className="flex-shrink-0 mt-1">
          {notificationIcons[notification.type]}
        </div>

        {/* 内容 */}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h4 className={cn(
              'text-sm font-medium',
              !notification.read && 'font-semibold'
            )}>
              {notification.title}
            </h4>
            <Badge
              variant="secondary"
              className={cn(
                'text-xs px-1.5 py-0.5',
                priorityColors[notification.priority]
              )}
            >
              {notification.priority === 'urgent' ? '紧急' :
               notification.priority === 'high' ? '高' :
               notification.priority === 'medium' ? '中' : '低'}
            </Badge>
          </div>
          
          <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
            {notification.message}
          </p>
          
          <div className="flex items-center gap-2 mt-2">
            <Badge variant="outline" className="text-xs">
              {notificationLabels[notification.type]}
            </Badge>
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {formatTime(notification.createdAt)}
            </span>
          </div>
        </div>

        {/* 操作按钮 */}
        {isHovered && (
          <div className="flex-shrink-0 flex gap-1">
            {!notification.read && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => onMarkRead(notification.id)}
                title="标记已读"
              >
                <Check className="w-4 h-4" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-red-500 hover:text-red-600"
              onClick={() => onDelete(notification.id)}
              title="删除"
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
```

---

### 2.5 RBAC 权限管理系统

#### 权限模型设计

```typescript
// src/types/rbac.ts
export type Resource =
  | 'agent'
  | 'task'
  | 'knowledge'
  | 'workflow'
  | 'user'
  | 'role'
  | 'report'
  | 'settings';

export type Action =
  | 'create'
  | 'read'
  | 'update'
  | 'delete'
  | 'execute'
  | 'share'
  | 'publish';

export type PermissionScope = 'own' | 'department' | 'organization' | 'all';

export interface Permission {
  resource: Resource;
  action: Action;
  scope: PermissionScope;
  conditions?: Record<string, any>;
}

export interface Role {
  id: string;
  name: string;
  description: string;
  permissions: Permission[];
  isDefault?: boolean;
  createdAt: Date;
  updatedAt: Date;
}
```

#### 权限检查引擎 ([auth-permissions.ts](file:///c:/Users/rcg16/Downloads/project_20260427_023528/projects/src/lib/auth-permissions.ts))

```typescript
import { type Permission, type Resource, type Action, type PermissionScope } from '@/types/rbac';

// 预定义角色权限
const ROLE_PERMISSIONS: Record<string, Permission[]> = {
  admin: [
    // 管理员拥有所有权限
    { resource: 'agent', action: 'create', scope: 'all' },
    { resource: 'agent', action: 'read', scope: 'all' },
    { resource: 'agent', action: 'update', scope: 'all' },
    { resource: 'agent', action: 'delete', scope: 'all' },
    // ... 更多权限
  ],
  manager: [
    { resource: 'agent', action: 'read', scope: 'department' },
    { resource: 'task', action: 'create', scope: 'department' },
    { resource: 'task', action: 'read', scope: 'department' },
    // ...
  ],
  user: [
    { resource: 'agent', action: 'read', scope: 'own' },
    { resource: 'task', action: 'create', scope: 'own' },
    { resource: 'task', action: 'read', scope: 'own' },
    // ...
  ],
};

export function checkPermission(
  userRole: string,
  userPermissions: Permission[],
  required: { resource: Resource; action: Action; scope?: PermissionScope }
): boolean {
  // 合并角色权限和用户自定义权限
  const allPermissions = [
    ...(ROLE_PERMISSIONS[userRole] || []),
    ...userPermissions
  ];

  // 检查是否有匹配的权限
  return allPermissions.some(permission => {
    // 资源匹配
    if (permission.resource !== required.resource && permission.resource !== 'all') {
      return false;
    }
    
    // 动作匹配
    if (permission.action !== required.action && permission.action !== 'all') {
      return false;
    }
    
    // 范围匹配
    const requiredScope = required.scope || 'own';
    const scopeHierarchy = ['own', 'department', 'organization', 'all'];
    const permissionScopeIndex = scopeHierarchy.indexOf(permission.scope);
    const requiredScopeIndex = scopeHierarchy.indexOf(requiredScope);
    
    if (permissionScopeIndex < requiredScopeIndex) {
      return false;
    }
    
    // 检查条件
    if (permission.conditions) {
      // 这里可以实现复杂的条件检查逻辑
      // 例如：只允许在工作时间内操作，或者只允许操作特定的数据
    }
    
    return true;
  });
}

// 权限装饰器
export function requirePermission(permission: Permission) {
  return function (target: any, propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;
    
    descriptor.value = async function (...args: any[]) {
      // 从上下文获取用户信息
      const user = this?.user || args[0]?.user;
      
      if (!user) {
        throw new Error('Unauthorized: No user found');
      }
      
      if (!checkPermission(user.role, user.permissions || [], permission)) {
        throw new Error(`Forbidden: Requires ${permission.resource}:${permission.action}`);
      }
      
      return originalMethod.apply(this, args);
    };
    
    return descriptor;
  };
}
```

#### 权限中间件实现

```typescript
// src/middleware.ts
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getUserFromRequest } from '@/lib/auth';
import { checkPermission } from '@/lib/rbac';

// 定义受保护的路由和所需权限
const PROTECTED_ROUTES: Record<string, { resource: string; action: string }> = {
  '/api/agents': { resource: 'agent', action: 'read' },
  '/api/agents/create': { resource: 'agent', action: 'create' },
  '/api/tasks': { resource: 'task', action: 'read' },
  '/api/tasks/create': { resource: 'task', action: 'create' },
  '/api/knowledge-bases': { resource: 'knowledge', action: 'read' },
};

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  
  // 检查是否是受保护的路由
  const requiredPermission = PROTECTED_ROUTES[path];
  if (!requiredPermission) {
    return NextResponse.next();
  }
  
  // 获取用户
  const user = await getUserFromRequest(request);
  if (!user) {
    return new NextResponse(
      JSON.stringify({ success: false, error: 'Unauthorized' }),
      { status: 401, headers: { 'content-type': 'application/json' } }
    );
  }
  
  // 检查权限
  const hasPermission = checkPermission(
    user.role,
    user.permissions || [],
    requiredPermission
  );
  
  if (!hasPermission) {
    return new NextResponse(
      JSON.stringify({ success: false, error: 'Forbidden' }),
      { status: 403, headers: { 'content-type': 'application/json' } }
    );
  }
  
  return NextResponse.next();
}

export const config = {
  matcher: ['/api/:path*'],
};
```

#### 权限管理 API 实现

```typescript
// src/app/api/roles/route.ts
import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db-client';
import { roles, userRoles } from '@/storage/database/shared/schema';
import { eq } from 'drizzle-orm';
import { withPermission } from '@/lib/auth-permissions';

// 获取角色列表
export async function GET() {
  const db = await getDb();
  const allRoles = await db.query.roles.findMany();
  return NextResponse.json({ success: true, roles: allRoles });
}

// 创建角色
export async function POST(request: Request) {
  const data = await request.json();
  const db = await getDb();
  
  const [newRole] = await db
    .insert(roles)
    .values({
      ...data,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .returning();
  
  return NextResponse.json({ success: true, role: newRole });
}

// src/app/api/roles/[id]/route.ts
export async function PUT(request: Request, { params }: { params: { id: string } }) {
  const data = await request.json();
  const db = await getDb();
  
  const [updatedRole] = await db
    .update(roles)
    .set({
      ...data,
      updatedAt: new Date(),
    })
    .where(eq(roles.id, params.id))
    .returning();
  
  return NextResponse.json({ success: true, role: updatedRole });
}
```

---

### 2.6 审计日志系统

#### 审计日志实现 ([audit.ts](file:///c:/Users/rcg16/Downloads/project_20260427_023528/projects/src/lib/audit.ts))

```typescript
import { createLogger } from '@/lib/logger';
import fs from 'fs';
import path from 'path';

const logger = createLogger('audit');
const AUDIT_LOG_FILE = path.join(process.cwd(), 'data', 'audit-logs.json');

interface AuditLogEntry {
  id: string;
  userId?: string;
  action: string;
  resource: string;
  resourceId?: string;
  details?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
  organizationId?: string;
  timestamp: string;
}

function ensureAuditFile(): void {
  const dir = path.dirname(AUDIT_LOG_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirsSync(dir, { recursive: true });
  }
  if (!fs.existsSync(AUDIT_LOG_FILE)) {
    fs.writeFileSync(AUDIT_LOG_FILE, JSON.stringify([], null, 2), 'utf-8');
  }
}

function readAuditLogs(): AuditLogEntry[] {
  ensureAuditFile();
  try {
    const data = fs.readFileSync(AUDIT_LOG_FILE, 'utf-8');
    return JSON.parse(data);
  } catch {
    return [];
  }
}

function writeAuditLogs(logs: AuditLogEntry[]): void {
  ensureAuditFile();
  const trimmed = logs.slice(-10000); // 只保留最近 10000 条
  fs.writeFileSync(AUDIT_LOG_FILE, JSON.stringify(trimmed, null, 2), 'utf-8');
}

export function logAudit(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): void {
  try {
    const logs = readAuditLogs();
    const newEntry: AuditLogEntry = {
      ...entry,
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      timestamp: new Date().toISOString(),
    };
    logs.push(newEntry);
    writeAuditLogs(logs);
    logger.info('审计日志', { action: entry.action, resource: entry.resource, userId: entry.userId });
  } catch (error) {
    logger.error('审计日志写入失败', { error: error instanceof Error ? error.message : String(error) });
  }
}

// 查询审计日志
export function queryAuditLogs(options: {
  userId?: string;
  action?: string;
  resource?: string;
  organizationId?: string;
  startTime?: string;
  endTime?: string;
  limit?: number;
  offset?: number;
}): { logs: AuditLogEntry[]; total: number } {
  let logs = readAuditLogs();

  // 应用过滤条件
  if (options.userId) {
    logs = logs.filter(l => l.userId === options.userId);
  }
  if (options.action) {
    logs = logs.filter(l => l.action === options.action);
  }
  if (options.resource) {
    logs = logs.filter(l => l.resource === options.resource);
  }
  if (options.startTime) {
    logs = logs.filter(l => l.timestamp >= options.startTime!);
  }
  if (options.endTime) {
    logs = logs.filter(l => l.timestamp <= options.endTime!);
  }

  // 按时间倒序排序
  logs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const total = logs.length;
  const offset = options.offset || 0;
  const limit = options.limit || 50;
  const paginated = logs.slice(offset, offset + limit);

  return { logs: paginated, total };
}
```

#### 审计日志中间件

```typescript
// src/middleware/audit.ts
import { logAudit } from '@/lib/audit';
import { NextResponse } from 'next/server';

const AUDITED_ACTIONS: Record<string, { action: string; resource: string }> = {
  'POST /api/agents': { action: 'create', resource: 'agent' },
  'PUT /api/agents': { action: 'update', resource: 'agent' },
  'DELETE /api/agents': { action: 'delete', resource: 'agent' },
  'POST /api/tasks': { action: 'create', resource: 'task' },
  'PUT /api/tasks': { action: 'update', resource: 'task' },
  'DELETE /api/tasks': { action: 'delete', resource: 'task' },
  'POST /api/knowledge-bases/upload': { action: 'upload', resource: 'knowledge' },
  'POST /api/auth/login': { action: 'login', resource: 'user' },
};

export function auditMiddleware(request: Request, response: NextResponse, user: any) {
  const method = request.method;
  const path = new URL(request.url).pathname;
  const key = `${method} ${path}`;
  
  const auditConfig = AUDITED_ACTIONS[key];
  if (auditConfig) {
    logAudit({
      userId: user?.id,
      action: auditConfig.action,
      resource: auditConfig.resource,
      details: {
        method,
        path,
        status: response.status,
      },
      ipAddress: request.headers.get('x-forwarded-for') || undefined,
      userAgent: request.headers.get('user-agent') || undefined,
    });
  }
}
```

---

### 2.7 RAG 增强检索系统

#### RAG 架构设计

```
用户查询
    ↓
Query Rewriting (查询重写)
    ↓
Hybrid Search (混合检索)
    ├── 语义检索 (Semantic Search)
    └── 关键词检索 (Keyword Search)
    ↓
Reranking (重排序)
    ↓
Context Augmentation (上下文增强)
    ↓
LLM 生成答案
    ↓
引用溯源
```

#### 文档向量化实现

```typescript
// src/lib/rag/vectorizer.ts
import { embedText } from '@/lib/llm-client';

export interface DocumentChunk {
  id: string;
  documentId: string;
  content: string;
  embedding: number[];
  metadata: Record<string, any>;
  startIndex: number;
  endIndex: number;
}

export class DocumentVectorizer {
  // 分块策略
  private chunkSize: number = 1000;
  private chunkOverlap: number = 200;

  // 向量化文档
  async vectorizeDocument(document: { id: string; content: string; metadata?: any }): Promise<DocumentChunk[]> {
    // 1. 文档分块
    const chunks = this.splitDocument(document.content);
    
    // 2. 批量向量化
    const embeddings = await embedText(chunks.map(c => c.content));
    
    // 3. 构建分块对象
    return chunks.map((chunk, index) => ({
      id: `${document.id}_chunk_${index}`,
      documentId: document.id,
      content: chunk.content,
      embedding: embeddings[index],
      metadata: {
        ...document.metadata,
        chunkIndex: index,
      },
      startIndex: chunk.startIndex,
      endIndex: chunk.endIndex,
    }));
  }

  // 文档分块
  private splitDocument(content: string): Array<{ content: string; startIndex: number; endIndex: number }> {
    const chunks: Array<{ content: string; startIndex: number; endIndex: number }> = [];
    let currentIndex = 0;
    
    // 优先按段落分割
    const paragraphs = content.split(/\n\n+/);
    
    let currentChunk = '';
    let chunkStartIndex = 0;
    
    for (const paragraph of paragraphs) {
      if (currentChunk.length + paragraph.length <= this.chunkSize) {
        currentChunk += (currentChunk ? '\n\n' : '') + paragraph;
      } else {
        if (currentChunk) {
          chunks.push({
            content: currentChunk,
            startIndex: chunkStartIndex,
            endIndex: chunkStartIndex + currentChunk.length,
          });
        }
        
        // 如果单段超过 chunkSize，需要进一步分割
        if (paragraph.length > this.chunkSize) {
          const subChunks = this.splitLongParagraph(paragraph, chunkStartIndex + currentChunk.length + 2);
          chunks.push(...subChunks);
          currentChunk = '';
          chunkStartIndex = chunks[chunks.length - 1].endIndex;
        } else {
          currentChunk = paragraph;
          chunkStartIndex += currentChunk.length + 2;
        }
      }
    }
    
    if (currentChunk) {
      chunks.push({
        content: currentChunk,
        startIndex: chunkStartIndex,
        endIndex: chunkStartIndex + currentChunk.length,
      });
    }
    
    return chunks;
  }

  // 分割长段落（按句子）
  private splitLongParagraph(paragraph: string, startOffset: number): Array<{ content: string; startIndex: number; endIndex: number }> {
    // 实现略...
  }
}
```

#### 混合检索引擎

```typescript
// src/lib/rag/hybrid-retriever.ts
import { cosineSimilarity } from '@/lib/math';

export class HybridRetriever {
  private vectorStore: VectorStore;
  private keywordStore: KeywordStore;

  constructor(vectorStore: VectorStore, keywordStore: KeywordStore) {
    this.vectorStore = vectorStore;
    this.keywordStore = keywordStore;
  }

  // 混合检索
  async retrieve(query: string, options: {
    topK?: number;
    semanticWeight?: number;
    keywordWeight?: number;
    filters?: any;
  } = {}): Promise<RetrievedChunk[]> {
    const {
      topK = 10,
      semanticWeight = 0.7,
      keywordWeight = 0.3,
      filters,
    } = options;

    // 1. 查询重写
    const rewrittenQueries = await this.rewriteQuery(query);

    // 2. 并行执行语义检索和关键词检索
    const [semanticResults, keywordResults] = await Promise.all([
      this.semanticSearch(rewrittenQueries, topK * 2, filters),
      this.keywordSearch(query, topK * 2, filters),
    ]);

    // 3. 结果融合与重排序
    const mergedResults = this.mergeResults(
      semanticResults,
      keywordResults,
      semanticWeight,
      keywordWeight
    );

    // 4. 使用 Cross-Encoder 重排序
    const rerankedResults = await this.rerank(query, mergedResults, topK);

    return rerankedResults;
  }

  // 查询重写
  private async rewriteQuery(query: string): Promise<string[]> {
    // 使用 LLM 重写查询，生成多个变体
    const rewritten = await callLLM(`
      请为以下查询生成 3 个搜索优化的变体：
      查询：${query}
      
      要求：
      1. 使用同义词替换
      2. 添加相关术语
      3. 保持原义
      
      请以 JSON 数组格式返回：
    `, { temperature: 0.7 });

    try {
      const parsed = JSON.parse(rewritten);
      return [query, ...parsed];
    } catch {
      return [query];
    }
  }

  // 语义检索
  private async semanticSearch(queries: string[], topK: number, filters?: any): Promise<RetrievedChunk[]> {
    // 向量化查询
    const queryEmbedding = await embedText(queries.join(' '));
    
    // 检索最相似的文档块
    const results = await this.vectorStore.similaritySearch(
      queryEmbedding,
      topK,
      filters
    );
    
    return results.map(result => ({
      ...result,
      score: result.similarity,
      source: 'semantic',
    }));
  }

  // 关键词检索
  private async keywordSearch(query: string, topK: number, filters?: any): Promise<RetrievedChunk[]> {
    // 使用 BM25 或 TF-IDF 算法
    return this.keywordStore.search(query, topK, filters);
  }

  // 结果融合
  private mergeResults(
    semanticResults: RetrievedChunk[],
    keywordResults: RetrievedChunk[],
    semanticWeight: number,
    keywordWeight: number
  ): RetrievedChunk[] {
    // 归一化分数
    const normalizedSemantic = this.normalizeScores(semanticResults);
    const normalizedKeyword = this.normalizeScores(keywordResults);

    // 合并结果
    const scoreMap = new Map<string, { chunk: RetrievedChunk; score: number }>();

    normalizedSemantic.forEach(chunk => {
      scoreMap.set(chunk.id, {
        chunk,
        score: chunk.score * semanticWeight,
      });
    });

    normalizedKeyword.forEach(chunk => {
      const existing = scoreMap.get(chunk.id);
      if (existing) {
        existing.score += chunk.score * keywordWeight;
      } else {
        scoreMap.set(chunk.id, {
          chunk,
          score: chunk.score * keywordWeight,
        });
      }
    });

    // 排序并返回
    return Array.from(scoreMap.values())
      .sort((a, b) => b.score - a.score)
      .map(item => ({
        ...item.chunk,
        score: item.score,
      }));
  }

  // Cross-Encoder 重排序
  private async rerank(query: string, chunks: RetrievedChunk[], topK: number): Promise<RetrievedChunk[]> {
    // 构建 (query, chunk) 对
    const pairs = chunks.map(chunk => [query, chunk.content]);
    
    // 调用 Cross-Encoder 评分
    const scores = await crossEncode(pairs);
    
    // 重新排序
    return chunks
      .map((chunk, index) => ({ ...chunk, rerankScore: scores[index] }))
      .sort((a, b) => b.rerankScore! - a.rerankScore!)
      .slice(0, topK);
  }

  private normalizeScores(chunks: RetrievedChunk[]): RetrievedChunk[] {
    if (chunks.length === 0) return [];
    
    const minScore = Math.min(...chunks.map(c => c.score));
    const maxScore = Math.max(...chunks.map(c => c.score));
    
    if (maxScore === minScore) {
      return chunks.map(c => ({ ...c, score: 1 }));
    }
    
    return chunks.map(c => ({
      ...c,
      score: (c.score - minScore) / (maxScore - minScore),
    }));
  }
}
```

#### RAG 问答实现

```typescript
// src/lib/rag/rag-qa.ts
export class RAGQuestionAnswering {
  private retriever: HybridRetriever;
  private llm: LLMClient;

  constructor(retriever: HybridRetriever, llm: LLMClient) {
    this.retriever = retriever;
    this.llm = llm;
  }

  async answerQuestion(question: string, options?: RAGOptions): Promise<RAGAnswer> {
    // 1. 检索相关文档
    const contextChunks = await this.retriever.retrieve(question, {
      topK: options?.topK || 5,
    });

    // 2. 构建提示词
    const prompt = this.buildPrompt(question, contextChunks);

    // 3. 调用 LLM 生成答案
    const answer = await this.llm.generate(prompt, {
      temperature: 0.1,
      maxTokens: options?.maxTokens || 1000,
    });

    // 4. 提取引用
    const citations = this.extractCitations(answer, contextChunks);

    return {
      answer,
      citations,
      sources: contextChunks.map(chunk => ({
        documentId: chunk.documentId,
        chunkId: chunk.id,
        content: chunk.content,
        score: chunk.score,
        metadata: chunk.metadata,
      })),
    };
  }

  private buildPrompt(question: string, chunks: RetrievedChunk[]): string {
    const context = chunks
      .map((chunk, index) => `[${index + 1}] ${chunk.content}`)
      .join('\n\n');

    return `
你是一个专业的 AI 助手，请基于以下参考文档回答用户的问题。

参考文档：
${context}

用户问题：${question}

要求：
1. 只能基于参考文档回答
2. 如果文档中没有相关信息，请明确说明
3. 回答中使用 [n] 标记引用来源
4. 保持回答准确、简洁、专业
`;
  }

  private extractCitations(answer: string, chunks: RetrievedChunk[]): Citation[] {
    const citations: Citation[] = [];
    const citationRegex = /\[(\d+)\]/g;
    let match;

    while ((match = citationRegex.exec(answer)) !== null) {
      const index = parseInt(match[1]) - 1;
      if (chunks[index]) {
        citations.push({
          index: index + 1,
          documentId: chunks[index].documentId,
          chunkId: chunks[index].id,
          content: chunks[index].content.substring(0, 200) + '...',
        });
      }
    }

    return citations;
  }
}
```

---

### 2.8 RPA 自动化发布系统

#### Playwright 浏览器自动化

```typescript
// src/lib/rpa/browser.ts
import { chromium, Browser, Page, BrowserContext } from 'playwright';

export class BrowserAutomation {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;

  async launch(options?: { headless?: boolean; slowMo?: number }) {
    this.browser = await chromium.launch({
      headless: options?.headless ?? true,
      slowMo: options?.slowMo ?? 0,
    });
    
    this.context = await this.browser.newContext({
      viewport: { width: 1920, height: 1080 },
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    });
    
    this.page = await this.context.newPage();
  }

  async navigate(url: string) {
    if (!this.page) throw new Error('Browser not initialized');
    await this.page.goto(url, { waitUntil: 'networkidle' });
  }

  async fill(selector: string, value: string) {
    if (!this.page) throw new Error('Browser not initialized');
    await this.page.fill(selector, value);
  }

  async click(selector: string) {
    if (!this.page) throw new Error('Browser not initialized');
    await this.page.click(selector);
  }

  async screenshot(path?: string): Promise<Buffer> {
    if (!this.page) throw new Error('Browser not initialized');
    const buffer = await this.page.screenshot({ path, fullPage: true });
    return buffer;
  }

  async getCookies() {
    if (!this.context) throw new Error('Browser not initialized');
    return this.context.cookies();
  }

  async setCookies(cookies: any[]) {
    if (!this.context) throw new Error('Browser not initialized');
    await this.context.addCookies(cookies);
  }

  async close() {
    await this.browser?.close();
  }
}
```

#### 小红书发布机器人 ([xiaohongshu-api.ts](file:///c:/Users/rcg16/Downloads/project_20260427_023528/projects/src/lib/xiaohongshu-api.ts))

```typescript
// src/lib/rpa/xiaohongshu-publisher.ts
import { BrowserAutomation } from './browser';
import { uploadToS3 } from '@/lib/storage';

export class XiaohongshuPublisher {
  private browser: BrowserAutomation;

  constructor() {
    this.browser = new BrowserAutomation();
  }

  async publish(options: {
    title: string;
    content: string;
    images?: string[];
    topics?: string[];
  }): Promise<PublishResult> {
    try {
      // 1. 启动浏览器
      await this.browser.launch({ headless: false, slowMo: 500 });

      // 2. 检查登录状态
      const isLoggedIn = await this.checkLogin();
      if (!isLoggedIn) {
        return {
          success: false,
          error: 'NOT_LOGGED_IN',
          message: '需要先登录小红书账号',
        };
      }

      // 3. 导航到发布页面
      await this.browser.navigate('https://creator.xiaohongshu.com/publish/publish');
      
      // 4. 上传图片
      if (options.images && options.images.length > 0) {
        await this.uploadImages(options.images);
      }

      // 5. 填写标题
      await this.browser.fill('input[placeholder*="标题"]', options.title);

      // 6. 填写正文
      await this.browser.fill('div[contenteditable="true"]', options.content);

      // 7. 添加话题
      if (options.topics) {
        await this.addTopics(options.topics);
      }

      // 8. 截图预览
      const screenshot = await this.browser.screenshot();
      const screenshotUrl = await uploadToS3(screenshot, 'screenshots/xiaohongshu-preview.png');

      // 9. 点击发布（实际使用时取消注释）
      // await this.browser.click('button:has-text("发布")');

      // 10. 等待发布结果
      // await this.browser.page.waitForNavigation();

      return {
        success: true,
        previewUrl: screenshotUrl,
        message: '发布预览已生成，请在浏览器中确认发布',
      };
    } catch (error) {
      console.error('小红书发布失败:', error);
      return {
        success: false,
        error: 'PUBLISH_FAILED',
        message: error instanceof Error ? error.message : '发布失败',
      };
    } finally {
      await this.browser.close();
    }
  }

  private async checkLogin(): Promise<boolean> {
    await this.browser.navigate('https://www.xiaohongshu.com');
    // 检查是否有用户头像或登录按钮
    const hasUserProfile = await this.browser.page?.$('.avatar');
    return !!hasUserProfile;
  }

  private async uploadImages(images: string[]) {
    const fileInput = await this.browser.page?.$('input[type="file"]');
    if (fileInput) {
      await fileInput.setInputFiles(images);
    }
  }

  private async addTopics(topics: string[]) {
    for (const topic of topics) {
      // 找到话题输入框并输入话题
      // 这需要根据小红书实际页面结构调整选择器
    }
  }
}
```

---

## 三、数据库设计详解

### 3.1 核心数据表结构

#### 用户与认证表
```sql
-- 用户表
CREATE TABLE users (
  id VARCHAR(255) PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  name VARCHAR(255) NOT NULL,
  avatar VARCHAR(255),
  role VARCHAR(50) NOT NULL DEFAULT 'user',
  permissions JSON,
  organization_id VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 认证账户表（支持多平台登录）
CREATE TABLE accounts (
  id VARCHAR(255) PRIMARY KEY,
  user_id VARCHAR(255) NOT NULL REFERENCES users(id),
  provider VARCHAR(50) NOT NULL,
  provider_account_id VARCHAR(255) NOT NULL,
  access_token TEXT,
  refresh_token TEXT,
  expires_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(provider, provider_account_id)
);
```

#### 智能体相关表
```sql
-- 智能体表
CREATE TABLE agents (
  id VARCHAR(255) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  role VARCHAR(100),
  department VARCHAR(100),
  parent_id VARCHAR(255) REFERENCES agents(id),
  system_prompt TEXT,
  knowledge_base_id VARCHAR(255),
  is_active BOOLEAN DEFAULT TRUE,
  created_by VARCHAR(255) REFERENCES users(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 智能体能力表
CREATE TABLE agent_capabilities (
  id VARCHAR(255) PRIMARY KEY,
  agent_id VARCHAR(255) NOT NULL REFERENCES agents(id),
  capability VARCHAR(100) NOT NULL,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### 任务与协作表
```sql
-- 任务表
CREATE TABLE tasks (
  id VARCHAR(255) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  description TEXT,
  status VARCHAR(50) NOT NULL DEFAULT 'pending',
  priority VARCHAR(50) NOT NULL DEFAULT 'medium',
  assigned_agent_id VARCHAR(255) REFERENCES agents(id),
  created_by VARCHAR(255) REFERENCES users(id),
  parent_task_id VARCHAR(255) REFERENCES tasks(id),
  due_date TIMESTAMP,
  completed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 协作会话表
CREATE TABLE collaboration_sessions (
  id VARCHAR(255) PRIMARY KEY,
  name VARCHAR(255),
  status VARCHAR(50) NOT NULL DEFAULT 'active',
  created_by VARCHAR(255) REFERENCES users(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 协作会话参与智能体
CREATE TABLE session_agents (
  id VARCHAR(255) PRIMARY KEY,
  session_id VARCHAR(255) NOT NULL REFERENCES collaboration_sessions(id),
  agent_id VARCHAR(255) NOT NULL REFERENCES agents(id),
  joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 协作消息表
CREATE TABLE collaboration_messages (
  id VARCHAR(255) PRIMARY KEY,
  session_id VARCHAR(255) NOT NULL REFERENCES collaboration_sessions(id),
  sender_agent_id VARCHAR(255) REFERENCES agents(id),
  recipient_agent_id VARCHAR(255) REFERENCES agents(id),
  content TEXT NOT NULL,
  message_type VARCHAR(50) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### 知识库相关表
```sql
-- 知识库表
CREATE TABLE knowledge_bases (
  id VARCHAR(255) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  created_by VARCHAR(255) REFERENCES users(id),
  organization_id VARCHAR(255),
  is_public BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 文档表
CREATE TABLE documents (
  id VARCHAR(255) PRIMARY KEY,
  knowledge_base_id VARCHAR(255) NOT NULL REFERENCES knowledge_bases(id),
  title VARCHAR(255) NOT NULL,
  content TEXT,
  file_url VARCHAR(255),
  file_type VARCHAR(50),
  uploaded_by VARCHAR(255) REFERENCES users(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 文档分块表（用于RAG）
CREATE TABLE document_chunks (
  id VARCHAR(255) PRIMARY KEY,
  document_id VARCHAR(255) NOT NULL REFERENCES documents(id),
  content TEXT NOT NULL,
  embedding VECTOR(1536), -- 假设使用1536维向量
  metadata JSON,
  start_index INT,
  end_index INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### 工作流相关表
```sql
-- 工作流模板表
CREATE TABLE workflow_templates (
  id VARCHAR(255) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  definition JSON NOT NULL,
  created_by VARCHAR(255) REFERENCES users(id),
  is_public BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 工作流实例表
CREATE TABLE workflow_instances (
  id VARCHAR(255) PRIMARY KEY,
  template_id VARCHAR(255) REFERENCES workflow_templates(id),
  status VARCHAR(50) NOT NULL DEFAULT 'pending',
  current_step VARCHAR(255),
  input_data JSON,
  output_data JSON,
  started_by VARCHAR(255) REFERENCES users(id),
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 工作流步骤执行表
CREATE TABLE workflow_steps (
  id VARCHAR(255) PRIMARY KEY,
  workflow_instance_id VARCHAR(255) NOT NULL REFERENCES workflow_instances(id),
  step_name VARCHAR(255) NOT NULL,
  step_type VARCHAR(100) NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'pending',
  input_data JSON,
  output_data JSON,
  error_message TEXT,
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

---

## 四、API 接口规范详解

### 4.1 接口设计规范

#### 响应格式
```typescript
interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: any;
  };
  meta?: {
    total?: number;
    page?: number;
    pageSize?: number;
    [key: string]: any;
  };
}
```

#### 分页参数
```typescript
interface PaginationParams {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}
```

### 4.2 核心 API 接口

#### 智能体管理 API

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | `/api/agents` | 获取智能体列表 |
| POST | `/api/agents` | 创建智能体 |
| GET | `/api/agents/:id` | 获取智能体详情 |
| PUT | `/api/agents/:id` | 更新智能体 |
| DELETE | `/api/agents/:id` | 删除智能体 |
| GET | `/api/agents/tree` | 获取智能体树形结构 |
| POST | `/api/agents/:id/chat` | 与智能体对话 |

#### 任务管理 API

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | `/api/tasks` | 获取任务列表 |
| POST | `/api/tasks` | 创建任务 |
| GET | `/api/tasks/:id` | 获取任务详情 |
| PUT | `/api/tasks/:id` | 更新任务 |
| DELETE | `/api/tasks/:id` | 删除任务 |
| POST | `/api/tasks/:id/assign` | 分配任务给智能体 |
| POST | `/api/tasks/:id/complete` | 完成任务 |

#### 知识库管理 API

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | `/api/knowledge-bases` | 获取知识库列表 |
| POST | `/api/knowledge-bases` | 创建知识库 |
| POST | `/api/knowledge-bases/:id/documents` | 上传文档 |
| GET | `/api/knowledge-bases/:id/search` | 搜索知识库 |
| POST | `/api/knowledge-bases/:id/qa` | 知识库问答 |

#### 多智能体协作 API

| 方法 | 路径 | 描述 |
|------|------|------|
| POST | `/api/collaboration/sessions` | 创建协作会话 |
| GET | `/api/collaboration/sessions/:id` | 获取协作会话详情 |
| POST | `/api/collaboration/sessions/:id/agents` | 添加智能体到会话 |
| POST | `/api/collaboration/sessions/:id/start` | 开始协作 |
| GET | `/api/collaboration/sessions/:id/messages` | 获取协作消息 |
| POST | `/api/collaboration/sessions/:id/messages` | 发送协作消息 |

---

## 五、部署与运维详解

### 5.1 Docker 部署

#### Dockerfile
```dockerfile
FROM node:20-alpine AS builder

WORKDIR /app

# 安装依赖
COPY package*.json ./
RUN npm ci

# 复制代码
COPY . .

# 构建应用
RUN npm run build

FROM node:20-alpine AS runner

WORKDIR /app

# 只复制生产依赖
COPY package*.json ./
RUN npm ci --only=production

# 复制构建产物
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/next.config.js ./

# 设置环境变量
ENV NODE_ENV=production
ENV PORT=3000

# 暴露端口
EXPOSE 3000

# 启动应用
CMD ["npm", "start"]
```

#### docker-compose.yml
```yaml
version: '3.8'

services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - DATABASE_URL=postgresql://postgres:password@db:5432/zaep
      - REDIS_URL=redis://redis:6379
      - NEXTAUTH_URL=http://localhost:3000
      - NEXTAUTH_SECRET=${NEXTAUTH_SECRET}
    depends_on:
      - db
      - redis
    volumes:
      - ./data:/app/data

  db:
    image: postgres:15-alpine
    environment:
      - POSTGRES_USER=postgres
      - POSTGRES_PASSWORD=password
      - POSTGRES_DB=zaep
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  redis:
    image: redis:7-alpine
    volumes:
      - redis_data:/data
    ports:
      - "6379:6379"

volumes:
  postgres_data:
  redis_data:
```

### 5.2 环境变量配置

```bash
# .env.example

# 应用
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=your-secret-key-here

# 数据库
DATABASE_URL=postgresql://user:password@localhost:5432/zaep

# Redis
REDIS_URL=redis://localhost:6379

# LLM 提供商
OPENAI_API_KEY=your-openai-api-key
ANTHROPIC_API_KEY=your-anthropic-api-key

# 存储
S3_ACCESS_KEY=your-access-key
S3_SECRET_KEY=your-secret-key
S3_BUCKET=your-bucket-name
S3_REGION=us-east-1

# 监控
SENTRY_DSN=your-sentry-dsn

# 企业微信配置
WECHAT_CORP_ID=your-corp-id
WECHAT_APP_SECRET=your-app-secret
WECHAT_AGENT_ID=your-agent-id
```

### 5.3 数据库迁移

使用 Drizzle ORM 进行数据库迁移：

```bash
# 生成迁移文件
npm run db:generate

# 应用迁移
npm run db:push

# 查看数据库状态
npm run db:studio
```

---

## 六、总结

智元企业 AI 中台（ZAEP）v3.0 是一个功能全面、架构先进的企业级 AI 应用平台。本文档详细介绍了：

1. **系统架构**：从表现层到数据访问层的完整分层设计
2. **核心功能**：全球 3D 业务看板、智能体控制台、多智能体协作、通知系统、RBAC 权限管理、审计日志、RAG 增强检索、RPA 自动化等模块的详细实现
3. **数据库设计**：核心数据表结构和关系
4. **API 接口**：规范的 RESTful API 设计
5. **部署运维**：Docker 容器化部署方案

通过本详细技术实现文档，开发者可以全面了解 ZAEP v3.0 的技术选型、架构设计和各功能模块的实现细节，为二次开发和功能扩展提供完整的技术参考。