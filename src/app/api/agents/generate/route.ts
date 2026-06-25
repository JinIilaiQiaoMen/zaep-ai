import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/coze-compat";
import * as schema from "@/storage/database/shared/schema";

// 角色关键词映射
const roleKeywords: Record<string, { role: string; department: string; capabilities: string[] }> = {
  "产品": { role: "产品经理", department: "产品部", capabilities: ["需求分析", "产品规划", "竞品分析", "用户反馈分析", "PRD撰写"] },
  "技术": { role: "开发工程师", department: "技术部", capabilities: ["代码审查", "架构设计", "前端开发", "后端开发", "性能优化"] },
  "设计": { role: "设计师", department: "产品部", capabilities: ["UI设计", "交互设计", "用户体验", "原型设计", "视觉设计"] },
  "运营": { role: "运营专员", department: "运营部", capabilities: ["数据分析", "活动策划", "用户增长", "内容运营", "社群运营"] },
  "销售": { role: "销售经理", department: "销售部", capabilities: ["客户开发", "商务谈判", "合同管理", "报价生成", "客户关系"] },
  "客服": { role: "客服专员", department: "客服部", capabilities: ["问题解答", "工单处理", "投诉处理", "客户沟通", "服务优化"] },
  "财务": { role: "财务专员", department: "财务部", capabilities: ["财务报表", "预算管理", "成本分析", "税务处理", "财务审核"] },
  "人事": { role: "人事专员", department: "人事部", capabilities: ["招聘", "培训", "绩效考核", "员工关系", "薪酬福利"] },
  "CEO": { role: "首席执行官", department: "管理层", capabilities: ["战略决策", "任务分配", "团队协调", "资源调配", "绩效评估"] },
  "CTO": { role: "技术总监", department: "技术部", capabilities: ["技术决策", "架构设计", "团队管理", "代码审查", "技术规划"] },
  "CFO": { role: "财务总监", department: "财务部", capabilities: ["财务规划", "预算管理", "风险管理", "投资决策", "财务报告"] },
  "测试": { role: "测试工程师", department: "技术部", capabilities: ["测试用例", "缺陷跟踪", "自动化测试", "性能测试", "回归测试"] },
  "运维": { role: "运维工程师", department: "技术部", capabilities: ["服务器管理", "监控告警", "容器化", "CI/CD", "故障处理"] },
  "数据": { role: "数据分析师", department: "运营部", capabilities: ["数据分析", "报表制作", "数据可视化", "指标监控", "AB测试"] },
  "市场": { role: "市场专员", department: "销售部", capabilities: ["市场调研", "品牌推广", "活动策划", "内容营销", "渠道拓展"] },
};

// 能力扩展关键词
const capabilityExtensions: Record<string, string[]> = {
  "分析": ["数据分析", "竞品分析", "用户反馈分析"],
  "管理": ["项目管理", "团队管理", "时间管理"],
  "开发": ["前端开发", "后端开发", "全栈开发"],
  "设计": ["UI设计", "交互设计", "视觉设计"],
  "协调": ["团队协调", "跨部门协调", "客户沟通"],
  "报告": ["报告撰写", "数据分析报告", "进度报告"],
};

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { taskRequirement, name, role, department, capabilities, generateType } = body;

    // 模式1: AI分析模式 - 根据任务需求生成智能体配置
    if (taskRequirement) {
      const lowerReq = taskRequirement.toLowerCase();
      
      // 1. 分析角色类型
      let matchedRole = null;
      for (const [keyword, config] of Object.entries(roleKeywords)) {
        if (lowerReq.includes(keyword)) {
          matchedRole = config;
          break;
        }
      }

      // 如果没有匹配，使用通用配置
      const agentConfig = matchedRole || {
        role: "智能助手",
        department: "运营部",
        capabilities: ["问题解答", "任务协助", "信息查询"],
      };

      // 2. 根据需求扩展能力
      const expandedCapabilities = [...agentConfig.capabilities];
      for (const [keyword, caps] of Object.entries(capabilityExtensions)) {
        if (lowerReq.includes(keyword)) {
          caps.forEach((cap) => {
            if (!expandedCapabilities.includes(cap)) {
              expandedCapabilities.push(cap);
            }
          });
        }
      }

      // 3. 生成智能体名称
      const nameSuffixes = ["助手", "管家", "专员", "助理", "协调员"];
      const randomSuffix = nameSuffixes[Math.floor(Math.random() * nameSuffixes.length)];
      const baseName = agentConfig.role.replace(/经理|专员|工程师|总监|专员|助手/g, "").trim();
      const agentName = `${baseName}${randomSuffix}`;

      // 4. 生成描述
      const description = `负责${taskRequirement.slice(0, 50)}${taskRequirement.length > 50 ? "..." : ""}`;

      // 5. 生成系统提示词
      const systemPrompt = `你是智元企业AI中台的${agentConfig.role}智能体，隶属于${agentConfig.department}。

你的主要职责：
${expandedCapabilities.map((cap, i) => `${i + 1}. ${cap}`).join("\n")}

工作原则：
- 以专业、高效的态度完成每项任务
- 主动思考，提供有价值的建议
- 及时汇报工作进展和遇到的问题
- 与其他团队成员保持良好协作

请用专业、简洁的方式回复用户。`;

      // 6. 判断是否需要关联知识库（可选）
      let knowledgeBaseId = null;
      if (lowerReq.includes("知识") || lowerReq.includes("文档") || lowerReq.includes("资料")) {
        try {
          const db = await getDb(schema);
          const bases = await db.select().from(schema.knowledgeBases).limit(1);
          if (bases.length > 0) {
            knowledgeBaseId = bases[0].id;
          }
        } catch (e) {
          // 忽略知识库查询错误
        }
      }

      return NextResponse.json({
        success: true,
        agent: {
          name: agentName,
          role: agentConfig.role,
          department: agentConfig.department,
          description: description,
          capabilities: expandedCapabilities.slice(0, 8),
          systemPrompt: systemPrompt,
          knowledgeBaseId: knowledgeBaseId,
        },
        analysis: {
          matchedKeyword: matchedRole ? Object.keys(roleKeywords).find(k => lowerReq.includes(k)) : null,
          capabilityCount: expandedCapabilities.length,
        },
      });
    }

    // 模式2: 一键生成全部内容模式 - 根据已有的基本信息生成描述和系统提示词
    if (generateType === "all" && name && role && department) {
      // 根据角色和部门匹配预设配置
      let matchedConfig: { role: string; department: string; capabilities: string[] } | null = null;
      
      // 精确匹配角色关键词
      for (const [keyword, config] of Object.entries(roleKeywords)) {
        if (role.includes(keyword) || name.includes(keyword)) {
          matchedConfig = config;
          break;
        }
      }

      // 如果没有精确匹配，使用通用配置
      const agentConfig: { role: string; department: string; capabilities: string[] } = matchedConfig || {
        role: role,
        department: department,
        capabilities: capabilities && capabilities.length > 0 ? capabilities : ["问题解答", "任务协助", "信息查询"],
      };

      // 生成描述
      const description = `负责${department}的${role}工作，具备${agentConfig.capabilities.slice(0, 5).join("、")}等专业能力。`;

      // 生成系统提示词
      const capabilitiesList = agentConfig.capabilities.map((cap: string, i: number) => `${i + 1}. ${cap}`).join("\n");
      const systemPrompt = `你是智元企业AI中台的${role}智能体，隶属于${department}。

你的主要职责：
${capabilitiesList}

工作原则：
- 以专业、高效的态度完成每项任务
- 主动思考，提供有价值的建议
- 及时汇报工作进展和遇到的问题
- 与其他团队成员保持良好协作

请用专业、简洁的方式回复用户。`;

      return NextResponse.json({
        success: true,
        description: description,
        systemPrompt: systemPrompt,
      });
    }

    // 如果既没有taskRequirement也没有正确的生成参数
    return NextResponse.json({
      success: false,
      error: "请提供任务需求描述或完整的智能体信息",
    }, { status: 400 });

  } catch (error) {
    console.error("AI生成智能体失败:", error);
    return NextResponse.json({
      success: false,
      error: "生成失败，请重试",
    }, { status: 500 });
  }
}
