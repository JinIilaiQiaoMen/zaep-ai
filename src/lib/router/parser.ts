/**
 * 智能体能力描述解析器
 * 
 * 解析 YAML frontmatter + Markdown 格式的智能体能力描述文件
 * 支持热更新，从 data/agent_skills/ 目录读取
 */

import * as fs from 'fs';
import * as path from 'path';
import type { AgentSkill, ParsedAgentDocument } from './types';

// 缓存解析结果
let agentCache: Map<string, AgentSkill> | null = null;
let lastLoadTime: number = 0;
const CACHE_TTL = 60000; // 1 分钟缓存

/**
 * 解析 YAML frontmatter
 */
function parseFrontmatter(content: string): { frontmatter: Record<string, unknown>; content: string } {
  const frontmatterRegex = /^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/;
  const match = content.match(frontmatterRegex);
  
  if (!match) {
    return { frontmatter: {}, content };
  }
  
  const frontmatterStr = match[1];
  const markdownContent = match[2];
  
  // 简单的 YAML 解析器 (支持基本格式)
  const frontmatter: Record<string, unknown> = {};
  const lines = frontmatterStr.split('\n');
  let currentKey = '';
  let currentArray: string[] = [];
  let inArray = false;
  
  for (const line of lines) {
    const trimmedLine = line.trim();
    
    // 数组项
    if (trimmedLine.startsWith('- ')) {
      if (!inArray) {
        frontmatter[currentKey] = [];
        inArray = true;
      }
      (frontmatter[currentKey] as string[]).push(trimmedLine.slice(2));
      continue;
    }
    
    // 键值对
    const colonIndex = trimmedLine.indexOf(':');
    if (colonIndex > 0) {
      // 保存之前的数组
      if (inArray && currentArray.length > 0) {
        frontmatter[currentKey] = currentArray;
        currentArray = [];
      }
      inArray = false;
      
      currentKey = trimmedLine.slice(0, colonIndex).trim();
      let value = trimmedLine.slice(colonIndex + 1).trim();
      
      // 移除引号
      if ((value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      
      if (value === '') {
        // 空值，可能是数组开始
        continue;
      }
      
      frontmatter[currentKey] = value;
    }
  }
  
  return { frontmatter, content: markdownContent };
}

/**
 * 将解析的 frontmatter 转换为 AgentSkill
 */
function toAgentSkill(frontmatter: Record<string, unknown>, content: string): AgentSkill {
  return {
    name: (frontmatter.name as string) || 'unknown',
    version: (frontmatter.version as string) || '1.0.0',
    role: (frontmatter.role as string) || 'agent',
    level: (frontmatter.level as AgentSkill['level']) || 'intermediate',
    capabilities: (frontmatter.capabilities as string[]) || [],
    keywords: (frontmatter.keywords as string[]) || [],
    description: (frontmatter.description as string) || '',
    detailedDescription: content,
    status: 'available',
    currentLoad: 0,
    maxCapacity: 5,
  };
}

/**
 * 从文件读取并解析智能体能力描述
 */
function parseAgentFile(filePath: string): AgentSkill | null {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const { frontmatter, content: markdownContent } = parseFrontmatter(content);
    return toAgentSkill(frontmatter, markdownContent);
  } catch (error) {
    console.error(`Failed to parse agent file: ${filePath}`, error);
    return null;
  }
}

/**
 * 获取智能体技能目录路径
 */
function getSkillsDirectory(): string {
  // 优先使用环境变量指定的路径
  const customPath = process.env.AGENT_SKILLS_PATH;
  if (customPath) {
    return customPath;
  }
  
  // 默认路径: data/agent_skills/
  return path.join(process.cwd(), 'data', 'agent_skills');
}

/**
 * 加载所有智能体能力描述
 */
export function loadAllAgents(): Map<string, AgentSkill> {
  const now = Date.now();
  
  // 使用缓存
  if (agentCache && (now - lastLoadTime) < CACHE_TTL) {
    return agentCache;
  }
  
  const skillsDir = getSkillsDirectory();
  const agents = new Map<string, AgentSkill>();
  
  try {
    // 检查目录是否存在
    if (!fs.existsSync(skillsDir)) {
      console.warn(`Agent skills directory not found: ${skillsDir}`);
      // 创建默认智能体
      createDefaultAgents(agents);
      agentCache = agents;
      lastLoadTime = now;
      return agents;
    }
    
    // 读取所有 .md 文件
    const files = fs.readdirSync(skillsDir)
      .filter(file => file.endsWith('.md'));
    
    for (const file of files) {
      const filePath = path.join(skillsDir, file);
      const agent = parseAgentFile(filePath);
      
      if (agent) {
        agents.set(agent.name, agent);
      }
    }
    
// // console.log(`Loaded ${agents.size} agents from ${skillsDir}`);
  } catch (error) {
    console.error('Failed to load agents:', error);
  }
  
  // 如果没有加载到任何智能体，创建默认的
  if (agents.size === 0) {
    createDefaultAgents(agents);
  }
  
  agentCache = agents;
  lastLoadTime = now;
  return agents;
}

/**
 * 创建默认智能体配置
 */
function createDefaultAgents(agents: Map<string, AgentSkill>): void {
  const defaultAgents: AgentSkill[] = [
    {
      name: 'ceo',
      version: '1.0.0',
      role: 'CEO',
      level: 'expert',
      capabilities: [
        '战略规划',
        '决策制定',
        '资源协调',
        '任务分配',
        '团队管理',
      ],
      keywords: ['战略', '决策', '规划', '管理', '协调', '资源', '团队'],
      description: 'CEO 智能体，负责战略决策和资源协调',
      status: 'available',
      currentLoad: 0,
      maxCapacity: 10,
    },
    {
      name: 'cto',
      version: '1.0.0',
      role: 'CTO',
      level: 'expert',
      capabilities: [
        '技术架构',
        '代码审查',
        '技术选型',
        '开发指导',
        '性能优化',
      ],
      keywords: ['技术', '架构', '代码', '开发', '编程', '系统', 'API', '数据库'],
      description: 'CTO 智能体，负责技术架构和开发指导',
      status: 'available',
      currentLoad: 0,
      maxCapacity: 5,
    },
    {
      name: 'cmo',
      version: '1.0.0',
      role: 'CMO',
      level: 'expert',
      capabilities: [
        '营销策略',
        '品牌推广',
        '市场分析',
        '内容创作',
        '广告投放',
      ],
      keywords: ['营销', '推广', '品牌', '市场', '广告', '内容', '策划'],
      description: 'CMO 智能体，负责营销策略和品牌推广',
      status: 'available',
      currentLoad: 0,
      maxCapacity: 5,
    },
    {
      name: 'cfo',
      version: '1.0.0',
      role: 'CFO',
      level: 'expert',
      capabilities: [
        '财务规划',
        '预算管理',
        '成本控制',
        '投资分析',
        '风险评估',
      ],
      keywords: ['财务', '预算', '成本', '投资', '风险', '资金', '利润'],
      description: 'CFO 智能体，负责财务规划和风险管理',
      status: 'available',
      currentLoad: 0,
      maxCapacity: 5,
    },
    {
      name: 'coo',
      version: '1.0.0',
      role: 'COO',
      level: 'expert',
      capabilities: [
        '运营管理',
        '流程优化',
        '质量控制',
        '供应链管理',
        '效率提升',
      ],
      keywords: ['运营', '流程', '质量', '供应链', '效率', '执行', '管理'],
      description: 'COO 智能体，负责运营管理和流程优化',
      status: 'available',
      currentLoad: 0,
      maxCapacity: 5,
    },
    {
      name: 'hr',
      version: '1.0.0',
      role: 'HR',
      level: 'intermediate',
      capabilities: [
        '招聘管理',
        '培训发展',
        '绩效评估',
        '员工关系',
        '薪酬福利',
      ],
      keywords: ['招聘', '培训', '绩效', '员工', 'HR', '人事', '薪酬'],
      description: 'HR 智能体，负责人力资源相关事务',
      status: 'available',
      currentLoad: 0,
      maxCapacity: 5,
    },
  ];
  
  for (const agent of defaultAgents) {
    agents.set(agent.name, agent);
  }
  
// // console.log(`Created ${defaultAgents.length} default agents`);
}

/**
 * 获取缓存的智能体
 */
export function getCachedAgents(): Map<string, AgentSkill> {
  if (!agentCache) {
    return loadAllAgents();
  }
  return agentCache;
}

/**
 * 强制刷新缓存
 */
export function refreshCache(): Map<string, AgentSkill> {
  agentCache = null;
  lastLoadTime = 0;
  return loadAllAgents();
}

/**
 * 获取单个智能体
 */
export function getAgent(name: string): AgentSkill | undefined {
  const agents = getCachedAgents();
  return agents.get(name);
}

/**
 * 搜索智能体
 */
export function searchAgents(query: string): AgentSkill[] {
  const agents = getCachedAgents();
  const results: AgentSkill[] = [];
  const lowerQuery = query.toLowerCase();
  
  for (const agent of agents.values()) {
    // 匹配名称
    if (agent.name.toLowerCase().includes(lowerQuery)) {
      results.push(agent);
      continue;
    }
    
    // 匹配角色
    if (agent.role.toLowerCase().includes(lowerQuery)) {
      results.push(agent);
      continue;
    }
    
    // 匹配关键词
    if (agent.keywords.some(kw => kw.toLowerCase().includes(lowerQuery))) {
      results.push(agent);
      continue;
    }
    
    // 匹配能力
    if (agent.capabilities.some(cap => cap.toLowerCase().includes(lowerQuery))) {
      results.push(agent);
      continue;
    }
  }
  
  return results;
}
