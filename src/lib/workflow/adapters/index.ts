/**
 * 外部工作流平台适配器层
 * 
 * 支持的平台：
 * - n8n (社区版/企业版)
 * - Dify
 * - 扣子 (Coze)
 * - ZAEP 自有格式
 * 
 * 功能：
 * - 导入：将外部格式转换为 ZAEP 内部格式
 * - 导出：将 ZAEP 内部格式转换为外部格式
 * - 检测：自动检测工作流格式来源
 */

import type { WorkflowNode, WorkflowEdge } from "@/types/workflow-page";

export type WorkflowPlatform = "n8n" | "dify" | "coze" | "zaep" | "unknown";

export interface WorkflowAdapter {
  platform: WorkflowPlatform;
  detect(data: any): boolean;
  import(data: any): ImportResult;
  export(workflow: {
    name: string;
    description: string;
    nodes: WorkflowNode[];
    edges: WorkflowEdge[];
  }): any;
}

export interface ImportResult {
  platform: WorkflowPlatform;
  name: string;
  description: string;
  nodes: ImportNodeMapping[];
  convertedNodes: WorkflowNode[];
  edges: WorkflowEdge[];
  warnings: string[];
  errors: string[];
}

export interface ImportNodeMapping {
  originalType: string;
  originalName: string;
  mappedType: string;
  mappedName: string;
  status: "direct" | "mapped" | "unknown";
  confidence: number;
  config: Record<string, any>;
  needsConfiguration: boolean;
  suggestedConfig: Record<string, any>;
}

const NODE_TYPES_MAP: Record<string, { type: string; name: string }> = {
  trigger: { type: "trigger", name: "触发节点" },
  webhook: { type: "webhook", name: "Webhook" },
  schedule: { type: "schedule", name: "定时触发" },
  llm: { type: "llm", name: "大模型" },
  http: { type: "http", name: "HTTP请求" },
  email: { type: "email", name: "发送邮件" },
  message: { type: "message", name: "发送消息" },
  database: { type: "database", name: "数据库" },
  code: { type: "code", name: "代码执行" },
  condition: { type: "condition", name: "条件判断" },
  transform: { type: "transform", name: "数据转换" },
  agent: { type: "agent", name: "智能体" },
  wait: { type: "wait", name: "等待" },
  parallel: { type: "parallel", name: "并行执行" },
};

function generateNodeId(): string {
  return `n_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function generateEdgeId(): string {
  return `e_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function createMapping(
  originalType: string,
  originalName: string,
  mappedKey: string | undefined,
  config: Record<string, any> = {}
): ImportNodeMapping {
  if (mappedKey && NODE_TYPES_MAP[mappedKey]) {
    return {
      originalType,
      originalName,
      mappedType: NODE_TYPES_MAP[mappedKey].type,
      mappedName: NODE_TYPES_MAP[mappedKey].name,
      status: "direct",
      confidence: 100,
      config,
      needsConfiguration: false,
      suggestedConfig: {},
    };
  }
  return {
    originalType,
    originalName,
    mappedType: "unknown",
    mappedName: originalName,
    status: "unknown",
    confidence: 0,
    config: {},
    needsConfiguration: true,
    suggestedConfig: {},
  };
}

// ==========================================
// n8n 适配器
// ==========================================

const n8nNodeTypeMap: Record<string, string> = {
  "n8n-nodes-base.webhook": "webhook",
  "n8n-nodes-base.scheduleTrigger": "schedule",
  "n8n-nodes-base.manualTrigger": "trigger",
  "n8n-nodes-base.httpRequest": "http",
  "n8n-nodes-base.code": "code",
  "n8n-nodes-base.if": "condition",
  "n8n-nodes-base.emailSend": "email",
  "n8n-nodes-base.set": "transform",
  "n8n-nodes-base.executeWorkflow": "http",
  "n8n-nodes-base.wait": "wait",
  "n8n-nodes-base.splitInBatches": "parallel",
  "n8n-nodes-base.merge": "transform",
  "@n8n/n8n-nodes-langchain.openAi": "llm",
  "@n8n/n8n-nodes-langchain.chain": "llm",
  "n8n-nodes-base.postgres": "database",
  "n8n-nodes-base.mongoDb": "database",
  "n8n-nodes-base.telegram": "message",
  "n8n-nodes-base.slack": "message",
  "n8n-nodes-base.discord": "message",
};

const n8nAdapter: WorkflowAdapter = {
  platform: "n8n",

  detect(data: any): boolean {
    return !!(
      data &&
      (data.nodes || data.name) &&
      (data.active !== undefined || data.nodes?.some?.((n: any) => n.type?.includes("n8n")))
    );
  },

  import(data: any): ImportResult {
    const warnings: string[] = [];
    const errors: string[] = [];
    const nodeMappings: ImportNodeMapping[] = [];
    const convertedNodes: WorkflowNode[] = [];
    const edges: WorkflowEdge[] = [];
    const nodeIdMap: Record<string, string> = {};

    const n8nNodes = data.nodes || [];
    const n8nConnections = data.connections || {};

    for (const node of n8nNodes) {
      const newId = generateNodeId();
      nodeIdMap[node.name] = newId;

      const mappedType = n8nNodeTypeMap[node.type];
      const mapping = createMapping(node.type, node.name, mappedType, node.parameters || {});

      if (mapping.status === "unknown") {
        warnings.push(`节点 "${node.name}" (${node.type}) 无法直接映射，需要手动配置`);
        mapping.mappedType = "http";
        mapping.mappedName = node.name;
        mapping.status = "mapped";
        mapping.confidence = 50;
      }

      nodeMappings.push(mapping);

      const position = node.position || [100, 100];
      convertedNodes.push({
        id: newId,
        type: mapping.mappedType as any,
        name: node.name,
        position: { x: position[0] || 100, y: position[1] || 100 },
        config: {
          ...(node.parameters || {}),
          originalType: node.type,
          disabled: node.disabled || false,
          notes: node.notes || "",
        },
        inputs: [],
        outputs: [],
      });
    }

    for (const [sourceName, connections] of Object.entries(n8nConnections)) {
      const sourceId = nodeIdMap[sourceName];
      if (!sourceId) continue;

      const sourceConns = connections as Record<string, any[]>;
      for (const [port, portConns] of Object.entries(sourceConns)) {
        for (const conn of portConns) {
          const targetName = conn.node;
          const targetId = nodeIdMap[targetName];
          if (!targetId) continue;

          edges.push({
            id: generateEdgeId(),
            source: sourceId,
            target: targetId,
            label: port !== "main" ? port : undefined,
          });
        }
      }
    }

    if (convertedNodes.length > 0) {
      const triggerNode = convertedNodes.find(
        (n) => n.type === "trigger" || n.type === "webhook" || n.type === "schedule"
      );
      if (!triggerNode) {
        warnings.push("未找到触发节点，已将第一个节点设为起始节点");
      }
    }

    return {
      platform: "n8n",
      name: data.name || "导入的n8n工作流",
      description: data.description || `从 n8n 导入的工作流`,
      nodes: nodeMappings,
      convertedNodes,
      edges,
      warnings,
      errors,
    };
  },

  export(workflow: any): any {
    const n8nNodes: any[] = [];
    const n8nConnections: Record<string, any> = {};
    const nodeNameMap: Record<string, string> = {};

    for (let i = 0; i < workflow.nodes.length; i++) {
      const node = workflow.nodes[i];
      const nodeName = `Node ${i + 1}`;
      nodeNameMap[node.id] = nodeName;

      let n8nType = "n8n-nodes-base.noOp";
      let parameters: Record<string, any> = { ...node.config };

      switch (node.type) {
        case "trigger":
          n8nType = "n8n-nodes-base.manualTrigger";
          parameters = {};
          break;
        case "webhook":
          n8nType = "n8n-nodes-base.webhook";
          break;
        case "schedule":
          n8nType = "n8n-nodes-base.scheduleTrigger";
          break;
        case "llm":
          n8nType = "@n8n/n8n-nodes-langchain.openAi";
          break;
        case "http":
          n8nType = "n8n-nodes-base.httpRequest";
          break;
        case "code":
          n8nType = "n8n-nodes-base.code";
          break;
        case "condition":
          n8nType = "n8n-nodes-base.if";
          break;
        case "email":
          n8nType = "n8n-nodes-base.emailSend";
          break;
        case "transform":
          n8nType = "n8n-nodes-base.set";
          break;
        case "database":
          n8nType = "n8n-nodes-base.postgres";
          break;
        case "wait":
          n8nType = "n8n-nodes-base.wait";
          break;
      }

      n8nNodes.push({
        parameters,
        id: node.id,
        name: nodeName,
        type: n8nType,
        typeVersion: 1,
        position: [node.position?.x || 100, node.position?.y || 100],
        disabled: false,
      });
    }

    for (const edge of workflow.edges) {
      const sourceName = nodeNameMap[edge.source];
      const targetName = nodeNameMap[edge.target];
      if (!sourceName || !targetName) continue;

      if (!n8nConnections[sourceName]) {
        n8nConnections[sourceName] = { main: [] };
      }
      n8nConnections[sourceName].main.push([
        {
          node: targetName,
          type: "main",
          index: 0,
        },
      ]);
    }

    return {
      name: workflow.name,
      nodes: n8nNodes,
      connections: n8nConnections,
      active: true,
      settings: {},
      staticData: null,
      pinData: {},
      versionId: crypto.randomUUID(),
      id: crypto.randomUUID(),
      tags: [],
    };
  },
};

// ==========================================
// Dify 适配器
// ==========================================

const difyNodeTypeMap: Record<string, string> = {
  "start": "trigger",
  "llm": "llm",
  "http-request": "http",
  "code": "code",
  "if-else": "condition",
  "template-transform": "transform",
  "knowledge-retrieval": "llm",
  "question-classifier": "condition",
  "iteration": "parallel",
  "parameter-extractor": "transform",
  "variable-assigner": "transform",
  "http_request": "http",
  "llm_node": "llm",
  "code_node": "code",
  "condition_node": "condition",
  "transform": "transform",
  "webhook_trigger": "webhook",
  "schedule_trigger": "schedule",
  "app_trigger": "webhook",
  "email_node": "email",
  "message_node": "message",
  "database_node": "database",
  "tool_node": "http",
  "document_retrieval": "llm",
  "vector_search_node": "llm",
  "knowledge_qa": "llm",
};

const difyAdapter: WorkflowAdapter = {
  platform: "dify",

  detect(data: any): boolean {
    return !!(
      data &&
      (data.app || data.workflow || data.graph || data.nodes) &&
      (data.app_type || data.workflow_type || data.nodes?.some?.((n: any) => n.data?.type?.includes("dify") || n.type?.includes("dify")))
    );
  },

  import(data: any): ImportResult {
    const warnings: string[] = [];
    const errors: string[] = [];
    const nodeMappings: ImportNodeMapping[] = [];
    const convertedNodes: WorkflowNode[] = [];
    const edges: WorkflowEdge[] = [];
    const nodeIdMap: Record<string, string> = {};

    let difyNodes: any[] = [];
    let difyEdges: any[] = [];

    if (data.graph) {
      difyNodes = data.graph.nodes || [];
      difyEdges = data.graph.edges || [];
    } else if (data.nodes) {
      difyNodes = data.nodes;
      difyEdges = data.edges || [];
    }

    for (const node of difyNodes) {
      const newId = generateNodeId();
      nodeIdMap[node.id] = newId;

      const nodeData = node.data || node;
      const originalType = nodeData.type || node.type || "unknown";
      const originalName = nodeData.title || node.label || node.name || "未命名节点";

      const mappedType = difyNodeTypeMap[originalType];
      const mapping = createMapping(originalType, originalName, mappedType, nodeData || {});

      if (mapping.status === "unknown") {
        warnings.push(`节点 "${originalName}" (${originalType}) 无法直接映射，需要手动配置`);
        mapping.mappedType = "http";
        mapping.mappedName = originalName;
        mapping.status = "mapped";
        mapping.confidence = 50;
      }

      nodeMappings.push(mapping);

      const position = node.position || node.position_ || { x: 100, y: 100 };
      convertedNodes.push({
        id: newId,
        type: mapping.mappedType as any,
        name: originalName,
        position: {
          x: position.x || position[0] || 100,
          y: position.y || position[1] || 100,
        },
        config: {
          ...(nodeData || {}),
          originalType,
          description: nodeData.description || "",
        },
        inputs: [],
        outputs: [],
      });
    }

    for (const edge of difyEdges) {
      const sourceId = nodeIdMap[edge.source || edge.sourceHandle?.split("-")[0]];
      const targetId = nodeIdMap[edge.target || edge.targetHandle?.split("-")[0]];
      if (!sourceId || !targetId) continue;

      edges.push({
        id: edge.id || generateEdgeId(),
        source: sourceId,
        target: targetId,
        label: edge.label || edge.sourceHandle || undefined,
      });
    }

    return {
      platform: "dify",
      name: data.name || data.app?.name || "导入的Dify工作流",
      description: data.description || data.app?.description || "从 Dify 导入的工作流",
      nodes: nodeMappings,
      convertedNodes,
      edges,
      warnings,
      errors,
    };
  },

  export(workflow: any): any {
    const difyNodes: any[] = [];
    const difyEdges: any[] = [];

    for (const node of workflow.nodes) {
      let difyType = "llm";
      let title = node.name;
      let data: Record<string, any> = { ...node.config };

      switch (node.type) {
        case "trigger":
          difyType = "start";
          title = "开始";
          data = {};
          break;
        case "webhook":
          difyType = "webhook_trigger";
          break;
        case "schedule":
          difyType = "schedule_trigger";
          break;
        case "llm":
          difyType = "llm_node";
          break;
        case "http":
          difyType = "http_request";
          break;
        case "code":
          difyType = "code_node";
          break;
        case "condition":
          difyType = "if-else";
          break;
        case "transform":
          difyType = "template-transform";
          break;
        case "email":
          difyType = "email_node";
          break;
        case "database":
          difyType = "database_node";
          break;
        case "agent":
          difyType = "llm_node";
          break;
      }

      difyNodes.push({
        id: node.id,
        type: "custom",
        position: { x: node.position?.x || 100, y: node.position?.y || 100 },
        data: {
          type: difyType,
          title,
          ...data,
        },
      });
    }

    for (const edge of workflow.edges) {
      difyEdges.push({
        id: edge.id || generateEdgeId(),
        source: edge.source,
        target: edge.target,
        sourceHandle: edge.sourceHandle || `${edge.source}-source`,
        targetHandle: edge.targetHandle || `${edge.target}-target`,
        label: edge.label || "",
      });
    }

    return {
      name: workflow.name,
      description: workflow.description,
      app_type: "workflow",
      workflow_type: "workflow",
      graph: {
        nodes: difyNodes,
        edges: difyEdges,
        viewport: { x: 0, y: 0, zoom: 1 },
      },
    };
  },
};

// ==========================================
// 扣子 (Coze) 适配器
// ==========================================

const cozeNodeTypeMap: Record<string, string> = {
  "start": "trigger",
  "end": "transform",
  "llm": "llm",
  "code": "code",
  "http": "http",
  "condition": "condition",
  "transform": "transform",
  "webhook_trigger": "webhook",
  "schedule_trigger": "schedule",
  "manual_trigger": "trigger",
  "email": "email",
  "message_notify": "message",
  "database_query": "database",
  "function_calling": "http",
  "knowledge_retrieval": "llm",
  "plugin_call": "http",
  "classifier": "condition",
  "vector_search": "llm",
  "subworkflow": "http",
  "loop": "parallel",
  "parallel": "parallel",
};

const cozeAdapter: WorkflowAdapter = {
  platform: "coze",

  detect(data: any): boolean {
    return !!(
      data &&
      (data.workflow_id || data.bot_id || data.space_id ||
        (data.nodes && data.nodes.some((n: any) =>
          n.plugin_id?.includes("coze") ||
          n.connector_id?.includes("coze")
        )))
    );
  },

  import(data: any): ImportResult {
    const warnings: string[] = [];
    const errors: string[] = [];
    const nodeMappings: ImportNodeMapping[] = [];
    const convertedNodes: WorkflowNode[] = [];
    const edges: WorkflowEdge[] = [];
    const nodeIdMap: Record<string, string> = {};

    const cozeNodes = data.nodes || data.graph?.nodes || [];
    const cozeEdges = data.edges || data.graph?.edges || data.connections || [];

    for (const node of cozeNodes) {
      const newId = generateNodeId();
      nodeIdMap[node.id || node.node_id] = newId;

      const originalType = node.type || node.node_type || "unknown";
      const originalName = node.name || node.title || node.node_name || "未命名节点";

      const mappedType = cozeNodeTypeMap[originalType];
      const mapping = createMapping(originalType, originalName, mappedType, node.parameters || node.config || {});

      if (mapping.status === "unknown") {
        warnings.push(`节点 "${originalName}" (${originalType}) 无法直接映射，需要手动配置`);
        mapping.mappedType = "http";
        mapping.mappedName = originalName;
        mapping.status = "mapped";
        mapping.confidence = 50;
      }

      nodeMappings.push(mapping);

      const position = node.position || { x: 100, y: 100 };
      convertedNodes.push({
        id: newId,
        type: mapping.mappedType as any,
        name: originalName,
        position: {
          x: position.x || position[0] || 100,
          y: position.y || position[1] || 100,
        },
        config: {
          ...(node.parameters || node.config || {}),
          originalType,
          description: node.description || "",
        },
        inputs: [],
        outputs: [],
      });
    }

    for (const edge of cozeEdges) {
      const sourceId = nodeIdMap[edge.source || edge.from || edge.source_node];
      const targetId = nodeIdMap[edge.target || edge.to || edge.target_node];
      if (!sourceId || !targetId) continue;

      edges.push({
        id: edge.id || generateEdgeId(),
        source: sourceId,
        target: targetId,
        label: edge.label || edge.condition || undefined,
      });
    }

    return {
      platform: "coze",
      name: data.name || data.workflow_name || "导入的扣子工作流",
      description: data.description || "从扣子(Coze)导入的工作流",
      nodes: nodeMappings,
      convertedNodes,
      edges,
      warnings,
      errors,
    };
  },

  export(workflow: any): any {
    const cozeNodes: any[] = [];
    const cozeEdges: any[] = [];

    for (const node of workflow.nodes) {
      let cozeType = "llm";
      let parameters: Record<string, any> = { ...node.config };

      switch (node.type) {
        case "trigger":
          cozeType = "start";
          parameters = {};
          break;
        case "webhook":
          cozeType = "webhook_trigger";
          break;
        case "schedule":
          cozeType = "schedule_trigger";
          break;
        case "llm":
          cozeType = "llm";
          break;
        case "http":
          cozeType = "http";
          break;
        case "code":
          cozeType = "code";
          break;
        case "condition":
          cozeType = "condition";
          break;
        case "transform":
          cozeType = "transform";
          break;
        case "email":
          cozeType = "email";
          break;
        case "database":
          cozeType = "database_query";
          break;
        case "agent":
          cozeType = "llm";
          break;
      }

      cozeNodes.push({
        id: node.id,
        node_id: node.id,
        name: node.name,
        node_name: node.name,
        type: cozeType,
        node_type: cozeType,
        description: node.config?.description || "",
        parameters,
        position: { x: node.position?.x || 100, y: node.position?.y || 100 },
      });
    }

    for (const edge of workflow.edges) {
      cozeEdges.push({
        id: edge.id || generateEdgeId(),
        source: edge.source,
        target: edge.target,
        label: edge.label || "",
      });
    }

    return {
      name: workflow.name,
      description: workflow.description,
      nodes: cozeNodes,
      edges: cozeEdges,
    };
  },
};

// ==========================================
// ZAEP 自有格式适配器
// ==========================================

const zaepAdapter: WorkflowAdapter = {
  platform: "zaep",

  detect(data: any): boolean {
    return !!(
      data &&
      data.platform === "zaep" &&
      Array.isArray(data.nodes) &&
      Array.isArray(data.edges)
    );
  },

  import(data: any): ImportResult {
    return {
      platform: "zaep",
      name: data.name || "ZAEP工作流",
      description: data.description || "",
      nodes: data.nodes.map((n: any) => ({
        originalType: n.type,
        originalName: n.name,
        mappedType: n.type,
        mappedName: n.name,
        status: "direct" as const,
        confidence: 100,
        config: n.config || {},
        needsConfiguration: false,
        suggestedConfig: {},
      })),
      convertedNodes: data.nodes,
      edges: data.edges,
      warnings: [],
      errors: [],
    };
  },

  export(workflow: any): any {
    return {
      platform: "zaep",
      version: "1.0",
      name: workflow.name,
      description: workflow.description,
      nodes: workflow.nodes,
      edges: workflow.edges,
    };
  },
};

// ==========================================
// 适配器注册表
// ==========================================

const adapters: WorkflowAdapter[] = [n8nAdapter, difyAdapter, cozeAdapter, zaepAdapter];

export function detectWorkflowPlatform(data: any): WorkflowPlatform {
  for (const adapter of adapters) {
    try {
      if (adapter.detect(data)) {
        return adapter.platform;
      }
    } catch {
      continue;
    }
  }
  return "unknown";
}

export function importWorkflow(data: any): ImportResult {
  const platform = detectWorkflowPlatform(data);

  if (platform === "unknown") {
    return {
      platform: "unknown",
      name: data.name || "未命名工作流",
      description: data.description || "未知格式，需要手动配置",
      nodes: [],
      convertedNodes: [],
      edges: [],
      warnings: ["无法识别工作流格式"],
      errors: ["Unsupported workflow format"],
    };
  }

  const adapter = adapters.find((a) => a.platform === platform);
  if (!adapter) {
    return {
      platform: "unknown",
      name: data.name || "未命名工作流",
      description: "",
      nodes: [],
      convertedNodes: [],
      edges: [],
      warnings: [],
      errors: ["Adapter not found"],
    };
  }

  return adapter.import(data);
}

export function exportWorkflow(
  workflow: {
    name: string;
    description: string;
    nodes: WorkflowNode[];
    edges: WorkflowEdge[];
  },
  targetPlatform: WorkflowPlatform
): any {
  const adapter = adapters.find((a) => a.platform === targetPlatform);
  if (!adapter) {
    throw new Error(`Unknown platform: ${targetPlatform}`);
  }
  return adapter.export(workflow);
}

export function getSupportedPlatforms(): WorkflowPlatform[] {
  return adapters.map((a) => a.platform).filter((p) => p !== "zaep");
}
