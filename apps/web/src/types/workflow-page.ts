export type NodeType = 
  | "trigger" 
  | "webhook" 
  | "schedule" 
  | "llm" 
  | "http" 
  | "email" 
  | "message" 
  | "database" 
  | "code" 
  | "condition" 
  | "transform" 
  | "agent"
  | "unknown";

export interface WorkflowNode {
  id: string;
  type: NodeType;
  name: string;
  position: { x: number; y: number };
  config: Record<string, any>;
  inputs: string[];
  outputs: string[];
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  label?: string;
}

export interface Workflow {
  id: string;
  name: string;
  description: string;
  status: "draft" | "active" | "paused" | "error";
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  createdAt: string;
  updatedAt: string;
  lastRun?: string;
  runCount: number;
  isTemplate?: boolean;
}