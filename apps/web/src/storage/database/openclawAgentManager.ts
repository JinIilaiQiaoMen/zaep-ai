export interface Agent {
  id: string;
  name: string;
  role: string;
  department: string | null;
  description: string | null;
  systemPrompt: string | null;
  capabilities: string[];
  isActive: boolean;
  status: string;
  createdAt: string;
  updatedAt: string;
}

interface AgentInput {
  name: string;
  role: string;
  department?: string | null;
  description?: string | null;
  systemPrompt?: string | null;
  capabilities?: string[];
  status?: string;
}

class AgentManager {
  private agents: Map<string, Agent> = new Map();

  constructor() {
    this.initializeDefaultAgents();
  }

  private initializeDefaultAgents() {
    const defaultAgents: Agent[] = [
      {
        id: 'agent-leader-1',
        name: 'AI Leader',
        role: 'leader',
        department: 'AI',
        description: 'AI团队领导者',
        systemPrompt: '你是一个AI团队领导者',
        capabilities: ['team_management', 'task_assignment', 'coordination'],
        isActive: true,
        status: 'online',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'agent-specialist-1',
        name: 'Data Analyst',
        role: 'specialist',
        department: 'Data',
        description: '数据分析师',
        systemPrompt: '你是一个专业的数据分析师',
        capabilities: ['data_analysis', 'visualization', 'reporting'],
        isActive: true,
        status: 'online',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: 'agent-specialist-2',
        name: 'Content Writer',
        role: 'specialist',
        department: 'Content',
        description: '内容创作专家',
        systemPrompt: '你是一个专业的内容创作者',
        capabilities: ['content_creation', 'copywriting', 'editing'],
        isActive: true,
        status: 'online',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    for (const agent of defaultAgents) {
      this.agents.set(agent.id, agent);
    }
  }

  async createAgent(input: AgentInput & { id?: string }): Promise<Agent> {
    const id = input.id || `agent-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    
    const agent: Agent = {
      id,
      name: input.name,
      role: input.role || 'specialist',
      department: input.department || null,
      description: input.description || null,
      systemPrompt: input.systemPrompt || null,
      capabilities: input.capabilities || [],
      isActive: true,
      status: input.status || 'online',
      createdAt: now,
      updatedAt: now,
    };
    
    this.agents.set(id, agent);
    return agent;
  }

  async getAgentById(id: string): Promise<Agent | null> {
    return this.agents.get(id) || null;
  }

  async getAllAgents(): Promise<Agent[]> {
    return Array.from(this.agents.values());
  }

  async getAgentsByIds(ids: string[]): Promise<Agent[]> {
    return ids
      .map(id => this.agents.get(id))
      .filter((agent): agent is Agent => agent !== undefined);
  }

  async getAgentsByRole(role: string): Promise<Agent[]> {
    return Array.from(this.agents.values()).filter(agent => agent.role === role);
  }

  async updateAgent(id: string, updates: Partial<AgentInput>): Promise<Agent | null> {
    const agent = this.agents.get(id);
    if (!agent) return null;

    const updatedAgent: Agent = {
      ...agent,
      ...updates,
      id: agent.id,
      updatedAt: new Date().toISOString(),
    };

    this.agents.set(id, updatedAgent);
    return updatedAgent;
  }

  async deleteAgent(id: string): Promise<boolean> {
    return this.agents.delete(id);
  }

  async agentExists(id: string): Promise<boolean> {
    return this.agents.has(id);
  }
}

export const openclawAgentManager = new AgentManager();
