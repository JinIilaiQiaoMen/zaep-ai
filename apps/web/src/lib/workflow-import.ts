import type { WorkflowNode, WorkflowEdge } from "@/types/workflow-page";

export type ImportPlatform = "coze" | "dify" | "auto" | "unknown";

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

export interface ImportResult {
  platform: ImportPlatform;
  name: string;
  description: string;
  nodes: ImportNodeMapping[];
  originalNodeIds: string[];
  originalEdges: any[];
  convertedNodes: WorkflowNode[];
  edges: WorkflowEdge[];
  warnings: string[];
  errors: string[];
}

export interface ImportWorkflowData {
  name: string;
  description: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export interface ImportContext {
  originalNodeIds: string[];
  nodeIdMap: Record<string, string>;
}

const COZE_NODE_TYPES: Record<string, { mappedType: string; mappedName: string; confidence: number }> = {
  "llm": { mappedType: "llm", mappedName: "大模型", confidence: 100 },
  "code": { mappedType: "code", mappedName: "代码执行", confidence: 100 },
  "http": { mappedType: "http", mappedName: "HTTP请求", confidence: 100 },
  "condition": { mappedType: "condition", mappedName: "条件判断", confidence: 100 },
  "transform": { mappedType: "transform", mappedName: "数据转换", confidence: 95 },
  "function_calling": { mappedType: "http", mappedName: "HTTP请求", confidence: 85 },
  "webhook_trigger": { mappedType: "webhook", mappedName: "Webhook", confidence: 95 },
  "schedule_trigger": { mappedType: "schedule", mappedName: "定时触发", confidence: 95 },
  "manual_trigger": { mappedType: "trigger", mappedName: "手动触发", confidence: 100 },
  "email": { mappedType: "email", mappedName: "发送邮件", confidence: 100 },
  "message_notify": { mappedType: "message", mappedName: "发送消息", confidence: 90 },
  "database_query": { mappedType: "database", mappedName: "数据库", confidence: 85 },
  "classifier": { mappedType: "llm", mappedName: "大模型", confidence: 80 },
  "knowledge_retrieval": { mappedType: "unknown", mappedName: "知识库检索", confidence: 0 },
  "plugin_call": { mappedType: "http", mappedName: "HTTP请求", confidence: 75 },
  "vector_search": { mappedType: "unknown", mappedName: "向量搜索", confidence: 0 },
  "loop": { mappedType: "unknown", mappedName: "循环节点", confidence: 0 },
  "parallel": { mappedType: "unknown", mappedName: "并行节点", confidence: 0 },
  "subworkflow": { mappedType: "http", mappedName: "HTTP请求", confidence: 70 },
};

const DIFY_NODE_TYPES: Record<string, { mappedType: string; mappedName: string; confidence: number }> = {
  "llm_node": { mappedType: "llm", mappedName: "大模型", confidence: 100 },
  "code_node": { mappedType: "code", mappedName: "代码执行", confidence: 100 },
  "http_request_node": { mappedType: "http", mappedName: "HTTP请求", confidence: 100 },
  "condition_node": { mappedType: "condition", mappedName: "条件判断", confidence: 100 },
  "prompt_node": { mappedType: "llm", mappedName: "大模型", confidence: 95 },
  "tool_node": { mappedType: "http", mappedName: "HTTP请求", confidence: 85 },
  "database_node": { mappedType: "database", mappedName: "数据库", confidence: 85 },
  "webhook_trigger": { mappedType: "webhook", mappedName: "Webhook", confidence: 95 },
  "schedule_trigger": { mappedType: "schedule", mappedName: "定时触发", confidence: 95 },
  "app_trigger": { mappedType: "webhook", mappedName: "Webhook", confidence: 90 },
  "email_node": { mappedType: "email", mappedName: "发送邮件", confidence: 100 },
  "message_node": { mappedType: "message", mappedName: "发送消息", confidence: 90 },
  "document_retrieval": { mappedType: "unknown", mappedName: "知识库检索", confidence: 0 },
  "vector_search_node": { mappedType: "unknown", mappedName: "向量搜索", confidence: 0 },
  "loop_node": { mappedType: "unknown", mappedName: "循环节点", confidence: 0 },
  "parallel_node": { mappedType: "unknown", mappedName: "并行节点", confidence: 0 },
  "knowledge_qa": { mappedType: "llm", mappedName: "大模型", confidence: 75 },
};

const NODE_NAME_KEYWORDS: Record<string, string> = {
  "大模型": "llm",
  "LLM": "llm",
  "GPT": "llm",
  "AI": "llm",
  "智能体": "agent",
  "代码": "code",
  "函数": "code",
  "HTTP": "http",
  "接口": "http",
  "API": "http",
  "条件": "condition",
  "判断": "condition",
  "如果": "condition",
  "转换": "transform",
  "映射": "transform",
  "格式化": "transform",
  "邮件": "email",
  "消息": "message",
  "通知": "message",
  "数据库": "database",
  "查询": "database",
  "触发器": "trigger",
  "定时": "schedule",
  "Webhook": "webhook",
  "知识库": "unknown",
  "检索": "unknown",
  "循环": "unknown",
  "并行": "unknown",
};

export function detectPlatform(jsonData: any): ImportPlatform {
  if (!jsonData || typeof jsonData !== "object") {
    return "unknown";
  }

  if (jsonData.source === "coze" || jsonData.platform === "coze") {
    return "coze";
  }
  
  if (jsonData.source === "dify" || jsonData.platform === "dify") {
    return "dify";
  }

  if (jsonData.workflow_id || jsonData.app_id) {
    if (jsonData.version && typeof jsonData.version === "string") {
      if (jsonData.version.startsWith("dify")) {
        return "dify";
      }
      if (jsonData.version.startsWith("coze")) {
        return "coze";
      }
    }
  }

  const nodes = jsonData.nodes || jsonData.graph?.nodes || [];
  for (const node of nodes) {
    const nodeType = node.type || node.node_type || "";
    
    if (COZE_NODE_TYPES[nodeType]) {
      return "coze";
    }
    if (DIFY_NODE_TYPES[nodeType]) {
      return "dify";
    }
  }

  if (jsonData.graph && jsonData.graph.nodes) {
    return "dify";
  }

  return "auto";
}

export function mapCozeNode(node: any): ImportNodeMapping {
  const nodeType = node.type || node.node_type || "";
  const nodeName = node.name || node.title || "";
  
  const mapping = COZE_NODE_TYPES[nodeType];
  
  if (mapping) {
    let config: Record<string, any> = {};
    let needsConfiguration = false;
    let suggestedConfig: Record<string, any> = {};

    switch (mapping.mappedType) {
      case "llm":
        config = {
          model: node.config?.model || "doubao",
          temperature: node.config?.temperature || 0.7,
          prompt: node.config?.prompt || "",
          systemPrompt: node.config?.system_prompt || "",
        };
        suggestedConfig = { ...config };
        needsConfiguration = !config.prompt;
        break;

      case "code":
        config = {
          code: node.config?.code || "",
        };
        suggestedConfig = { ...config };
        needsConfiguration = !config.code;
        break;

      case "http":
        config = {
          url: node.config?.url || "",
          method: node.config?.method || "GET",
          headers: node.config?.headers || {},
          body: node.config?.body || {},
        };
        suggestedConfig = { ...config };
        needsConfiguration = !config.url;
        break;

      case "condition":
        config = {
          field: node.config?.field || "",
          operator: node.config?.operator || "equals",
          value: node.config?.value || "",
        };
        suggestedConfig = { ...config };
        needsConfiguration = !config.field;
        break;

      case "transform":
        config = {
          transformType: node.config?.transform_type || "jsonpath",
          expression: node.config?.expression || "$",
          template: node.config?.template || "",
        };
        suggestedConfig = { ...config };
        break;

      case "schedule":
        config = {
          cron: node.config?.cron || "",
        };
        suggestedConfig = { ...config };
        needsConfiguration = !config.cron;
        break;

      case "webhook":
        config = {
          webhookUrl: node.config?.webhook_url || "",
        };
        suggestedConfig = { ...config };
        break;

      case "email":
        config = {
          to: node.config?.to || "",
          subject: node.config?.subject || "",
          body: node.config?.body || "",
        };
        suggestedConfig = { ...config };
        needsConfiguration = !config.to;
        break;

      case "message":
        config = {
          platform: node.config?.platform || "",
          content: node.config?.content || "",
        };
        suggestedConfig = { ...config };
        needsConfiguration = !config.platform;
        break;

      case "database":
        config = {
          table: node.config?.table || "",
          query: node.config?.query || "",
        };
        suggestedConfig = { ...config };
        needsConfiguration = !config.table;
        break;

      case "unknown":
        needsConfiguration = true;
        suggestedConfig = {
          originalType: nodeType,
          originalConfig: node.config || {},
          note: "此节点类型在当前系统中未完全支持，请手动配置或替换为其他节点",
        };
        break;
    }

    return {
      originalType: nodeType,
      originalName: nodeName,
      mappedType: mapping.mappedType,
      mappedName: mapping.mappedName,
      status: mapping.confidence >= 95 ? "direct" : mapping.confidence > 0 ? "mapped" : "unknown",
      confidence: mapping.confidence,
      config,
      needsConfiguration,
      suggestedConfig,
    };
  }

  return mapUnknownNode(nodeType, nodeName, node.config || {});
}

export function mapDifyNode(node: any): ImportNodeMapping {
  const nodeType = node.type || node.node_type || "";
  const nodeName = node.name || node.title || "";
  
  const mapping = DIFY_NODE_TYPES[nodeType];
  
  if (mapping) {
    let config: Record<string, any> = {};
    let needsConfiguration = false;
    let suggestedConfig: Record<string, any> = {};

    switch (mapping.mappedType) {
      case "llm":
        config = {
          model: node.config?.model || "doubao",
          temperature: node.config?.temperature || 0.7,
          prompt: node.config?.prompt || "",
          systemPrompt: node.config?.system_prompt || "",
          maxTokens: node.config?.max_tokens || 2000,
        };
        suggestedConfig = { ...config };
        needsConfiguration = !config.prompt;
        break;

      case "code":
        config = {
          code: node.config?.code || "",
        };
        suggestedConfig = { ...config };
        needsConfiguration = !config.code;
        break;

      case "http":
        config = {
          url: node.config?.url || "",
          method: node.config?.method || "GET",
          headers: node.config?.headers || {},
          body: node.config?.body || {},
        };
        suggestedConfig = { ...config };
        needsConfiguration = !config.url;
        break;

      case "condition":
        config = {
          field: node.config?.field || "",
          operator: node.config?.operator || "equals",
          value: node.config?.value || "",
        };
        suggestedConfig = { ...config };
        needsConfiguration = !config.field;
        break;

      case "transform":
        config = {
          transformType: "template",
          template: node.config?.template || "",
        };
        suggestedConfig = { ...config };
        needsConfiguration = !config.template;
        break;

      case "schedule":
        config = {
          cron: node.config?.schedule || "",
        };
        suggestedConfig = { ...config };
        needsConfiguration = !config.cron;
        break;

      case "webhook":
        config = {
          webhookUrl: node.config?.endpoint || "",
        };
        suggestedConfig = { ...config };
        break;

      case "email":
        config = {
          to: node.config?.to || "",
          subject: node.config?.subject || "",
          body: node.config?.body || "",
        };
        suggestedConfig = { ...config };
        needsConfiguration = !config.to;
        break;

      case "message":
        config = {
          platform: node.config?.platform || "",
          content: node.config?.content || "",
        };
        suggestedConfig = { ...config };
        needsConfiguration = !config.platform;
        break;

      case "database":
        config = {
          table: node.config?.table || "",
          query: node.config?.query || "",
        };
        suggestedConfig = { ...config };
        needsConfiguration = !config.table;
        break;

      case "unknown":
        needsConfiguration = true;
        suggestedConfig = {
          originalType: nodeType,
          originalConfig: node.config || {},
          note: "此节点类型在当前系统中未完全支持，请手动配置或替换为其他节点",
        };
        break;
    }

    return {
      originalType: nodeType,
      originalName: nodeName,
      mappedType: mapping.mappedType,
      mappedName: mapping.mappedName,
      status: mapping.confidence >= 95 ? "direct" : mapping.confidence > 0 ? "mapped" : "unknown",
      confidence: mapping.confidence,
      config,
      needsConfiguration,
      suggestedConfig,
    };
  }

  return mapUnknownNode(nodeType, nodeName, node.config || {});
}

export function mapUnknownNode(nodeType: string, nodeName: string, originalConfig: Record<string, any>): ImportNodeMapping {
  let mappedType = "unknown";
  let mappedName = nodeName || nodeType || "未知节点";
  let confidence = 0;
  let needsConfiguration = true;

  for (const [keyword, type] of Object.entries(NODE_NAME_KEYWORDS)) {
    if (nodeName.toLowerCase().includes(keyword.toLowerCase()) || 
        nodeType.toLowerCase().includes(keyword.toLowerCase())) {
      mappedType = type;
      confidence = 60;
      break;
    }
  }

  const status: ImportNodeMapping["status"] = mappedType !== "unknown" ? "mapped" : "unknown";
  if (mappedType !== "unknown") {
    mappedName = getTypeName(mappedType);
  }

  return {
    originalType: nodeType,
    originalName: nodeName,
    mappedType,
    mappedName,
    status,
    confidence,
    config: {},
    needsConfiguration,
    suggestedConfig: {
      originalType: nodeType,
      originalName: nodeName,
      originalConfig,
      recommendedType: mappedType,
      note: mappedType !== "unknown" 
        ? `已智能映射为"${mappedName}"，建议检查配置是否正确`
        : "此节点类型在当前系统中未支持，请手动配置或替换为其他节点",
    },
  };
}

function getTypeName(type: string): string {
  const typeNames: Record<string, string> = {
    trigger: "手动触发",
    webhook: "Webhook",
    schedule: "定时触发",
    llm: "大模型",
    http: "HTTP请求",
    email: "发送邮件",
    message: "发送消息",
    database: "数据库",
    code: "代码执行",
    condition: "条件判断",
    transform: "数据转换",
    agent: "智能体调用",
    unknown: "未知节点",
  };
  return typeNames[type] || type;
}

export function convertToWorkflowNodes(mappings: ImportNodeMapping[], originalNodeIds?: string[]): { nodes: WorkflowNode[]; nodeIdMap: Record<string, string> } {
  let positionX = 100;
  const positionY = 200;
  const timestamp = Date.now();
  
  const nodeIdMap: Record<string, string> = {};
  
  const nodes = mappings.map((mapping, index) => {
    const newId = `n_${timestamp}_${index}`;
    const originalId = originalNodeIds?.[index] || `node_${index}`;
    nodeIdMap[originalId] = newId;
    
    return {
      id: newId,
      type: mapping.mappedType as any,
      name: mapping.mappedName,
      position: { x: positionX + index * 250, y: positionY },
      config: { ...mapping.config, ...mapping.suggestedConfig },
      inputs: mapping.mappedType === "trigger" || mapping.mappedType === "webhook" || mapping.mappedType === "schedule" ? [] : ["input"],
      outputs: mapping.mappedType === "email" || mapping.mappedType === "message" || mapping.mappedType === "database" ? [] : ["output"],
    };
  });

  return { nodes, nodeIdMap };
}

export function convertToWorkflowEdges(
  mappings: ImportNodeMapping[],
  originalEdges: any[],
  nodeIdMap: Record<string, string>
): WorkflowEdge[] {
  const timestamp = Date.now();
  const newEdges: WorkflowEdge[] = [];

  const allMappedIds = Object.values(nodeIdMap);

  if (originalEdges && originalEdges.length > 0) {
    for (let i = 0; i < originalEdges.length; i++) {
      const edge = originalEdges[i];
      
      let sourceId = nodeIdMap[edge.source] || nodeIdMap[edge.source_node] || nodeIdMap[edge.sourceId];
      let targetId = nodeIdMap[edge.target] || nodeIdMap[edge.target_node] || nodeIdMap[edge.targetId];
      
      if (!sourceId) {
        const sourceIdx = parseInt(String(edge.source || "").replace(/[^0-9]/g, ""));
        if (!isNaN(sourceIdx) && sourceIdx >= 0 && sourceIdx < allMappedIds.length) {
          sourceId = allMappedIds[sourceIdx];
        }
      }
      
      if (!targetId) {
        const targetIdx = parseInt(String(edge.target || "").replace(/[^0-9]/g, ""));
        if (!isNaN(targetIdx) && targetIdx >= 0 && targetIdx < allMappedIds.length) {
          targetId = allMappedIds[targetIdx];
        }
      }
      
      if (!sourceId) {
        sourceId = allMappedIds[Math.min(i, allMappedIds.length - 1)];
      }
      if (!targetId) {
        targetId = allMappedIds[Math.min(i + 1, allMappedIds.length - 1)];
      }
      
      if (sourceId && targetId && sourceId !== targetId) {
        const exists = newEdges.some(e => e.source === sourceId && e.target === targetId);
        if (!exists) {
          newEdges.push({
            id: `e_${timestamp}_${i}`,
            source: sourceId,
            target: targetId,
            label: edge.label || edge.name || "",
          });
        }
      }
    }
  }

  if (newEdges.length === 0 && mappings.length > 1) {
    for (let i = 0; i < mappings.length - 1; i++) {
      newEdges.push({
        id: `e_${timestamp}_${i}`,
        source: allMappedIds[i],
        target: allMappedIds[i + 1],
      });
    }
  }

  return newEdges;
}

export function parseCozeWorkflow(jsonData: any): ImportResult {
  const warnings: string[] = [];
  const errors: string[] = [];
  const nodes: ImportNodeMapping[] = [];
  const originalNodeIds: string[] = [];
  let originalEdges: any[] = [];

  try {
    const workflowNodes = jsonData.nodes || jsonData.graph?.nodes || [];
    originalEdges = jsonData.edges || jsonData.graph?.edges || [];

    for (const node of workflowNodes) {
      const nodeId = node.id || node.node_id || `node_${nodes.length}`;
      originalNodeIds.push(nodeId);
      
      const mapping = mapCozeNode(node);
      nodes.push(mapping);
      
      if (mapping.status === "unknown") {
        warnings.push(`节点 "${mapping.originalName}" (类型: ${mapping.originalType}) 无法映射，标记为未知节点`);
      } else if (mapping.status === "mapped") {
        warnings.push(`节点 "${mapping.originalName}" 已智能映射为 "${mapping.mappedName}"，建议检查配置`);
      }
      
      if (mapping.needsConfiguration) {
        warnings.push(`节点 "${mapping.mappedName}" 需要手动配置`);
      }
    }

    const { nodes: convertedNodes, nodeIdMap } = convertToWorkflowNodes(nodes, originalNodeIds);
    const edges = convertToWorkflowEdges(nodes, originalEdges, nodeIdMap);

    return {
      platform: "coze",
      name: jsonData.name || jsonData.title || "导入的扣子工作流",
      description: jsonData.description || "",
      nodes,
      originalNodeIds,
      originalEdges,
      convertedNodes,
      edges,
      warnings,
      errors,
    };
  } catch (error) {
    return {
      platform: "coze",
      name: jsonData.name || jsonData.title || "导入的扣子工作流",
      description: jsonData.description || "",
      nodes,
      originalNodeIds,
      originalEdges,
      convertedNodes: [],
      edges: [],
      warnings,
      errors: [`解析扣子工作流失败: ${(error as Error).message}`],
    };
  }
}

export function parseDifyWorkflow(jsonData: any): ImportResult {
  const warnings: string[] = [];
  const errors: string[] = [];
  const nodes: ImportNodeMapping[] = [];
  const originalNodeIds: string[] = [];
  let originalEdges: any[] = [];

  try {
    const graph = jsonData.graph || {};
    const workflowNodes = graph.nodes || jsonData.nodes || [];
    originalEdges = graph.edges || jsonData.edges || [];

    for (const node of workflowNodes) {
      const nodeId = node.id || node.node_id || `node_${nodes.length}`;
      originalNodeIds.push(nodeId);
      
      const mapping = mapDifyNode(node);
      nodes.push(mapping);
      
      if (mapping.status === "unknown") {
        warnings.push(`节点 "${mapping.originalName}" (类型: ${mapping.originalType}) 无法映射，标记为未知节点`);
      } else if (mapping.status === "mapped") {
        warnings.push(`节点 "${mapping.originalName}" 已智能映射为 "${mapping.mappedName}"，建议检查配置`);
      }
      
      if (mapping.needsConfiguration) {
        warnings.push(`节点 "${mapping.mappedName}" 需要手动配置`);
      }
    }

    const { nodes: convertedNodes, nodeIdMap } = convertToWorkflowNodes(nodes, originalNodeIds);
    const edges = convertToWorkflowEdges(nodes, originalEdges, nodeIdMap);

    return {
      platform: "dify",
      name: jsonData.name || jsonData.title || "导入的Dify工作流",
      description: jsonData.description || "",
      nodes,
      originalNodeIds,
      originalEdges,
      convertedNodes,
      edges,
      warnings,
      errors,
    };
  } catch (error) {
    return {
      platform: "dify",
      name: jsonData.name || jsonData.title || "导入的Dify工作流",
      description: jsonData.description || "",
      nodes,
      originalNodeIds,
      originalEdges,
      convertedNodes: [],
      edges: [],
      warnings,
      errors: [`解析Dify工作流失败: ${(error as Error).message}`],
    };
  }
}

export function parseAutoWorkflow(jsonData: any): ImportResult {
  const platform = detectPlatform(jsonData);
  
  if (platform === "coze") {
    return parseCozeWorkflow(jsonData);
  } else if (platform === "dify") {
    return parseDifyWorkflow(jsonData);
  }

  return parseGenericWorkflow(jsonData);
}

export function parseGenericWorkflow(jsonData: any): ImportResult {
  const warnings: string[] = [];
  const errors: string[] = [];
  const nodes: ImportNodeMapping[] = [];
  const originalNodeIds: string[] = [];
  let originalEdges: any[] = [];

  try {
    const workflowNodes = jsonData.nodes || jsonData.graph?.nodes || [];
    originalEdges = jsonData.edges || jsonData.graph?.edges || [];

    for (const node of workflowNodes) {
      const nodeId = node.id || node.node_id || `node_${nodes.length}`;
      originalNodeIds.push(nodeId);
      
      const nodeType = node.type || node.node_type || "";
      const nodeName = node.name || node.title || "";
      
      let mapping = mapUnknownNode(nodeType, nodeName, node.config || {});
      
      if (COZE_NODE_TYPES[nodeType]) {
        mapping = mapCozeNode(node);
      } else if (DIFY_NODE_TYPES[nodeType]) {
        mapping = mapDifyNode(node);
      }

      nodes.push(mapping);
      
      if (mapping.status === "unknown") {
        warnings.push(`节点 "${mapping.originalName}" (类型: ${mapping.originalType}) 无法映射，标记为未知节点`);
      } else if (mapping.status === "mapped") {
        warnings.push(`节点 "${mapping.originalName}" 已智能映射为 "${mapping.mappedName}"，建议检查配置`);
      }
      
      if (mapping.needsConfiguration) {
        warnings.push(`节点 "${mapping.mappedName}" 需要手动配置`);
      }
    }

    const { nodes: convertedNodes, nodeIdMap } = convertToWorkflowNodes(nodes, originalNodeIds);
    const edges = convertToWorkflowEdges(nodes, originalEdges, nodeIdMap);

    return {
      platform: "auto",
      name: jsonData.name || jsonData.title || "导入的工作流",
      description: jsonData.description || "",
      nodes,
      originalNodeIds,
      originalEdges,
      convertedNodes,
      edges,
      warnings,
      errors,
    };
  } catch (error) {
    return {
      platform: "auto",
      name: jsonData.name || jsonData.title || "导入的工作流",
      description: jsonData.description || "",
      nodes,
      originalNodeIds,
      originalEdges,
      convertedNodes: [],
      edges: [],
      warnings,
      errors: [`解析工作流失败: ${(error as Error).message}`],
    };
  }
}

export async function fetchWorkflowFromURL(url: string, apiKey?: string): Promise<any> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
  }

  const response = await fetch(url, { headers });
  
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  return response.json();
}

export async function fetchCozeWorkflow(workflowId: string, apiKey: string, baseUrl: string = "https://api.coze.cn"): Promise<any> {
  const url = `${baseUrl}/v3/workflow/${workflowId}/detail`;
  const headers = {
    "Authorization": `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };

  const response = await fetch(url, { headers });
  
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const data = await response.json();
  return data.data || data;
}

export async function fetchDifyWorkflow(appId: string, apiKey: string, baseUrl: string = "https://api.dify.ai"): Promise<any> {
  const url = `${baseUrl}/v1/apps/${appId}`;
  const headers = {
    "Authorization": `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };

  const response = await fetch(url, { headers });
  
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const data = await response.json();
  return data.data || data;
}