export interface PlanDefinition {
  id: string;
  name: string;
  displayName: string;
  description: string;
  price: number;
  currency: string;
  interval: "monthly" | "yearly";
  features: string[];
  limits: {
    maxUsers: number;
    maxAgents: number;
    maxKnowledgeBases: number;
    maxDocumentsPerKB: number;
    maxConversationsPerDay: number;
    apiCallsPerDay: number;
    storageGB: number;
  };
  isPopular?: boolean;
}

export const PLANS: Record<string, PlanDefinition> = {
  free: {
    id: "free",
    name: "free",
    displayName: "免费版",
    description: "适合个人用户和小团队体验",
    price: 0,
    currency: "CNY",
    interval: "monthly",
    features: [
      "基础智能体对话",
      "2个智能体",
      "1个知识库",
      "基础文档上传",
      "每日50次对话",
    ],
    limits: {
      maxUsers: 3,
      maxAgents: 2,
      maxKnowledgeBases: 1,
      maxDocumentsPerKB: 50,
      maxConversationsPerDay: 50,
      apiCallsPerDay: 100,
      storageGB: 1,
    },
  },
  basic: {
    id: "basic",
    name: "basic",
    displayName: "基础版",
    description: "适合小型企业日常使用",
    price: 299,
    currency: "CNY",
    interval: "monthly",
    features: [
      "免费版所有功能",
      "10个智能体",
      "5个知识库",
      "OCR图片识别",
      "每日500次对话",
      "邮件支持",
    ],
    limits: {
      maxUsers: 10,
      maxAgents: 10,
      maxKnowledgeBases: 5,
      maxDocumentsPerKB: 200,
      maxConversationsPerDay: 500,
      apiCallsPerDay: 1000,
      storageGB: 10,
    },
  },
  pro: {
    id: "pro",
    name: "pro",
    displayName: "专业版",
    description: "适合中型企业深度使用",
    price: 999,
    currency: "CNY",
    interval: "monthly",
    isPopular: true,
    features: [
      "基础版所有功能",
      "50个智能体",
      "20个知识库",
      "高级AI模型",
      "每日5000次对话",
      "多租户管理",
      "优先技术支持",
    ],
    limits: {
      maxUsers: 50,
      maxAgents: 50,
      maxKnowledgeBases: 20,
      maxDocumentsPerKB: 1000,
      maxConversationsPerDay: 5000,
      apiCallsPerDay: 10000,
      storageGB: 100,
    },
  },
  enterprise: {
    id: "enterprise",
    name: "enterprise",
    displayName: "企业版",
    description: "适合大型企业定制化部署",
    price: 0,
    currency: "CNY",
    interval: "monthly",
    features: [
      "专业版所有功能",
      "无限智能体",
      "无限知识库",
      "私有化部署",
      "无限对话",
      "SLA保障",
      "专属客户经理",
      "定制开发",
    ],
    limits: {
      maxUsers: 999999,
      maxAgents: 999999,
      maxKnowledgeBases: 999999,
      maxDocumentsPerKB: 999999,
      maxConversationsPerDay: 999999,
      apiCallsPerDay: 999999,
      storageGB: 999999,
    },
  },
};

export function getPlan(planId: string): PlanDefinition {
  return PLANS[planId] || PLANS.free;
}

export function getPlanLimits(planId: string): PlanDefinition["limits"] {
  return getPlan(planId).limits;
}

export function canUpgrade(currentPlan: string, targetPlan: string): boolean {
  const planOrder = ["free", "basic", "pro", "enterprise"];
  const currentIndex = planOrder.indexOf(currentPlan);
  const targetIndex = planOrder.indexOf(targetPlan);
  return targetIndex > currentIndex;
}

export function calculateUpgradePrice(
  currentPlan: string,
  targetPlan: string,
  remainingDays: number
): number {
  const current = getPlan(currentPlan);
  const target = getPlan(targetPlan);

  if (current.price === 0) return target.price;

  const dailyRate = target.price / 30;
  const remainingCredit = (current.price / 30) * remainingDays;
  return Math.max(0, Math.round(dailyRate * remainingDays - remainingCredit));
}
