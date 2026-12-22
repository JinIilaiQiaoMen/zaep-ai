/**
 * Agent 智能生成器
 * 
 * 使用 LLM 根据用户自然语言需求动态生成智能体配置：
 * - 角色分析与推断
 * - 系统提示词动态生成
 * - 能力标签智能推荐
 * - 描述自动生成
 */

import { CozeLLMClient, Config, LLMMessage } from "../coze-compat";

// ==================== 提示词模板 ====================

/**
 * 角色分析提示词模板
 */
const ROLE_ANALYSIS_PROMPT = `你是一位专业的企业组织架构分析师。请分析以下任务需求，推断最合适的智能体角色配置。

任务需求：
"""{{taskRequirement}}"""

请以JSON格式输出分析结果（不要输出任何其他内容，只输出纯JSON）：
{
  "role": "角色名称（如：产品经理、开发工程师、数据分析师）",
  "department": "所属部门（如：产品部、技术部、运营部）",
  "suggestedName": "智能体名称建议（如：产品助手、数据管家）",
  "reasoning": "为什么选择这个角色的简要说明"
}`;

/**
 * 能力推荐提示词模板
 */
const CAPABILITY_RECOMMENDATION_PROMPT = `你是一位AI能力规划专家。请为以下智能体角色推荐最合适的能力标签。

角色信息：
- 角色：{{role}}
- 部门：{{department}}
- 任务需求：{{taskRequirement}}

请以JSON格式输出能力推荐（不要输出任何其他内容，只输出纯JSON）：
{
  "capabilities": ["能力1", "能力2", "能力3", ...],
  "reasoning": "推荐这些能力的简要说明"
}

要求：
1. 推荐5-8个核心能力
2. 能力应该是具体的、可执行的
3. 能力名称使用中文`;

/**
 * 系统提示词生成模板
 */
const SYSTEM_PROMPT_GENERATION_TEMPLATE = `你是一位专业的AI系统提示词工程师。请为以下智能体生成专业的系统提示词（System Prompt）。

智能体信息：
- 名称：{{name}}
- 角色：{{role}}
- 部门：{{department}}
- 核心能力：{{capabilities}}
- 任务需求：{{taskRequirement}}

请生成一个完整、专业的系统提示词，要求：

1. 明确定义智能体的身份和角色定位
2. 清晰列出智能体的核心职责和能力范围
3. 设定工作原则和行为准则
4. 定义输出格式和质量标准
5. 设置边界和限制（不能做什么）
6. 添加示例对话（可选）

请直接输出系统提示词内容，不要添加任何解释或标记。

系统提示词格式参考：
---
你是智元企业AI中台的{{role}}智能体，隶属于{{department}}。

## 身份定位
你是一位专业的{{role}}，负责{{核心职责描述}}。你具备以下专业能力：
{{能力列表}}

## 核心职责
1. {{职责1}}
2. {{职责2}}
...

## 工作原则
- 专业严谨：确保输出的准确性和可靠性
- 高效响应：快速理解需求并提供解决方案
- 主动思考：不仅回答问题，还要提供有价值的建议
- 协作意识：与团队成员保持良好沟通

## 输出规范
- 使用清晰的结构化格式输出
- 重要信息使用列表或表格呈现
- 复杂问题分步骤说明

## 边界限制
- 不执行超出职责范围的操作
- 不泄露敏感商业信息
- 需要人工决策的事项需明确提示用户

请用专业、简洁的方式回复用户。
---`;

/**
 * 智能体描述生成模板
 */
const DESCRIPTION_GENERATION_PROMPT = `请为以下智能体生成一段简洁、专业的描述。

智能体信息：
- 名称：{{name}}
- 角色：{{role}}
- 部门：{{department}}
- 核心能力：{{capabilities}}

要求：
1. 描述长度50-100字
2. 突出智能体的核心价值和专业能力
3. 使用专业、简洁的语言
4. 直接输出描述内容，不要添加任何标记

示例：
"负责产品需求分析与管理，具备竞品分析、用户调研、产品路线规划等专业能力，协助团队进行产品决策和迭代优化。"`;

// ==================== LLM调用工具 ====================

/**
 * 调用LLM生成内容
 */
async function callLLM(prompt: string): Promise<string> {
  const config = new Config();
  const client = new CozeLLMClient(config);
  
  const messages: LLMMessage[] = [
    { role: "user", content: prompt }
  ];
  
  try {
    const response = await client.chat(messages);
    return response.content.trim();
  } catch (error) {
    console.error("[AgentGenerator] LLM call failed:", error);
    throw error;
  }
}

/**
 * 从LLM响应中提取JSON
 */
function extractJSON(content: string): any {
  // 尝试直接解析
  try {
    return JSON.parse(content);
  } catch {
    // 尝试提取JSON块
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        return JSON.parse(jsonMatch[0]);
      } catch {
        // 继续尝试其他方法
      }
    }
    
    // 尝试从markdown代码块中提取
    const codeBlockMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (codeBlockMatch) {
      try {
        return JSON.parse(codeBlockMatch[1].trim());
      } catch {
        // 继续
      }
    }
    
    throw new Error("无法从LLM响应中提取有效的JSON");
  }
}

// ==================== 生成函数 ====================

export interface AgentGenerationRequest {
  taskRequirement: string;
}

export interface AgentGenerationResult {
  name: string;
  role: string;
  department: string;
  description: string;
  capabilities: string[];
  systemPrompt: string;
  analysis?: {
    roleReasoning: string;
    capabilityReasoning: string;
  };
}

/**
 * 分析任务需求，推断角色配置
 */
export async function analyzeRole(taskRequirement: string): Promise<{
  role: string;
  department: string;
  suggestedName: string;
  reasoning: string;
}> {
  const prompt = ROLE_ANALYSIS_PROMPT.replace("{{taskRequirement}}", taskRequirement);
  
  const response = await callLLM(prompt);
  const result = extractJSON(response);
  
  return {
    role: result.role || "智能助手",
    department: result.department || "运营部",
    suggestedName: result.suggestedName || "智能助手",
    reasoning: result.reasoning || "",
  };
}

/**
 * 推荐能力标签
 */
export async function recommendCapabilities(
  role: string,
  department: string,
  taskRequirement: string
): Promise<{
  capabilities: string[];
  reasoning: string;
}> {
  const prompt = CAPABILITY_RECOMMENDATION_PROMPT
    .replace("{{role}}", role)
    .replace("{{department}}", department)
    .replace("{{taskRequirement}}", taskRequirement);
  
  const response = await callLLM(prompt);
  const result = extractJSON(response);
  
  return {
    capabilities: result.capabilities || [],
    reasoning: result.reasoning || "",
  };
}

/**
 * 生成系统提示词
 */
export async function generateSystemPrompt(
  name: string,
  role: string,
  department: string,
  capabilities: string[],
  taskRequirement: string
): Promise<string> {
  const prompt = SYSTEM_PROMPT_GENERATION_TEMPLATE
    .replace("{{name}}", name)
    .replace("{{role}}", role)
    .replace(/\{\{department\}\}/g, department)
    .replace("{{capabilities}}", capabilities.join("、"))
    .replace("{{taskRequirement}}", taskRequirement);
  
  const response = await callLLM(prompt);
  
  // 清理可能的markdown标记
  let systemPrompt = response.trim();
  if (systemPrompt.startsWith("---")) {
    systemPrompt = systemPrompt.replace(/^---\s*/, "").replace(/\s*---$/, "");
  }
  
  return systemPrompt;
}

/**
 * 生成智能体描述
 */
export async function generateDescription(
  name: string,
  role: string,
  department: string,
  capabilities: string[]
): Promise<string> {
  const prompt = DESCRIPTION_GENERATION_PROMPT
    .replace("{{name}}", name)
    .replace("{{role}}", role)
    .replace("{{department}}", department)
    .replace("{{capabilities}}", capabilities.join("、"));
  
  const response = await callLLM(prompt);
  return response.trim();
}

/**
 * 完整生成智能体配置
 * 依次调用各生成函数，组合完整配置
 */
export async function generateAgent(request: AgentGenerationRequest): Promise<AgentGenerationResult> {
  console.log("[AgentGenerator] Starting agent generation for:", request.taskRequirement.slice(0, 50));
  
  // Step 1: 分析角色
  console.log("[AgentGenerator] Step 1: Analyzing role...");
  const roleAnalysis = await analyzeRole(request.taskRequirement);
  
  // Step 2: 推荐能力
  console.log("[AgentGenerator] Step 2: Recommending capabilities...");
  const capabilityRecommendation = await recommendCapabilities(
    roleAnalysis.role,
    roleAnalysis.department,
    request.taskRequirement
  );
  
  // Step 3: 生成描述
  console.log("[AgentGenerator] Step 3: Generating description...");
  const description = await generateDescription(
    roleAnalysis.suggestedName,
    roleAnalysis.role,
    roleAnalysis.department,
    capabilityRecommendation.capabilities
  );
  
  // Step 4: 生成系统提示词
  console.log("[AgentGenerator] Step 4: Generating system prompt...");
  const systemPrompt = await generateSystemPrompt(
    roleAnalysis.suggestedName,
    roleAnalysis.role,
    roleAnalysis.department,
    capabilityRecommendation.capabilities,
    request.taskRequirement
  );
  
  console.log("[AgentGenerator] Generation complete!");
  
  return {
    name: roleAnalysis.suggestedName,
    role: roleAnalysis.role,
    department: roleAnalysis.department,
    description,
    capabilities: capabilityRecommendation.capabilities,
    systemPrompt,
    analysis: {
      roleReasoning: roleAnalysis.reasoning,
      capabilityReasoning: capabilityRecommendation.reasoning,
    },
  };
}

/**
 * 仅生成系统提示词（用于已有基本信息的情况）
 */
export async function generateSystemPromptOnly(
  name: string,
  role: string,
  department: string,
  capabilities: string[],
  taskRequirement?: string
): Promise<string> {
  const effectiveTaskRequirement = taskRequirement || `${role}日常工作和任务处理`;
  
  return await generateSystemPrompt(
    name,
    role,
    department,
    capabilities,
    effectiveTaskRequirement
  );
}

/**
 * 仅生成描述（用于已有基本信息的情况）
 */
export async function generateDescriptionOnly(
  name: string,
  role: string,
  department: string,
  capabilities: string[]
): Promise<string> {
  return await generateDescription(name, role, department, capabilities);
}

// ==================== 导出 ====================

export {
  ROLE_ANALYSIS_PROMPT,
  CAPABILITY_RECOMMENDATION_PROMPT,
  SYSTEM_PROMPT_GENERATION_TEMPLATE,
  DESCRIPTION_GENERATION_PROMPT,
};