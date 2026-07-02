import type { NodeTypes } from '@xyflow/react';
import { StartNode } from './StartNode';
import { EndNode } from './EndNode';
import { LLMNode } from './LLMNode';
import { ToolNode } from './ToolNode';
import { KnowledgeNode } from './KnowledgeNode';
import { HttpNode } from './HttpNode';
import { ConditionNode } from './ConditionNode';
import { LoopNode } from './LoopNode';
import { WaitNode } from './WaitNode';
import { NotifyNode } from './NotifyNode';

// nodeTypes must be defined outside of the component to prevent re-rendering
// https://reactflow.dev/learn/troubleshooting#my-custom-node-or-edge-does-not-update
export const nodeTypes: NodeTypes = {
  start: StartNode,
  end: EndNode,
  llm: LLMNode,
  tool: ToolNode,
  knowledge: KnowledgeNode,
  http: HttpNode,
  condition: ConditionNode,
  loop: LoopNode,
  wait: WaitNode,
  notify: NotifyNode,
};
