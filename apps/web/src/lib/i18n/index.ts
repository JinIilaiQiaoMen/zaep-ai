/**
 * ZAEP 国际化（i18n）框架 - M4-4.3
 * 中英文支持，一键切换
 */

export type Locale = "zh" | "en";

export interface TranslationDict {
  [key: string]: string | TranslationDict;
}

// ==================== 中文翻译 ====================
const zh: TranslationDict = {
  // 通用
  common: {
    appName: "智元企业AI中台",
    loading: "加载中...",
    save: "保存",
    cancel: "取消",
    delete: "删除",
    edit: "编辑",
    create: "创建",
    search: "搜索",
    filter: "筛选",
    export: "导出",
    refresh: "刷新",
    confirm: "确认",
    back: "返回",
    next: "下一步",
    prev: "上一步",
    submit: "提交",
    retry: "重试",
    skip: "跳过",
    close: "关闭",
    more: "更多",
    settings: "设置",
    help: "帮助",
    noData: "暂无数据",
    success: "操作成功",
    failed: "操作失败",
    error: "出现错误",
    warning: "警告",
    info: "提示信息",
    version: "版本",
  },

  // 导航
  nav: {
    dashboard: "仪表盘",
    agentConsole: "AI 控制台",
    agents: "智能助手",
    chat: "对话",
    knowledge: "知识库",
    workflows: "工作流",
    collaboration: "协作",
    rpa: "RPA 自动化",
    skills: "技能中心",
    enterprise: "企业管理",
    foreignTrade: "外贸业务",
    marketing: "营销发布",
    systemMonitor: "系统监控",
    admin: "管理后台",
    userGuide: "新手引导",
  },

  // Agent 对话
  chat: {
    title: "AI 对话",
    newChat: "新建对话",
    inputPlaceholder: "输入消息，或使用 / 快捷指令...",
    sendMessage: "发送",
    thinking: "正在思考...",
    toolCall: "工具调用",
    toolResult: "工具结果",
    citation: "引用来源",
    clearChat: "清空对话",
    chatHistory: "对话历史",
    tokenUsage: "Token 使用量",
    uploadFile: "上传文件",
    quickCommands: "快捷指令",
  },

  // 知识库
  knowledge: {
    title: "知识库管理",
    createKB: "创建知识库",
    uploadDoc: "上传文档",
    documentList: "文档列表",
    retrievalTest: "检索测试",
    kbSettings: "知识库设置",
    docCount: "文档数量",
    totalWords: "总字数",
    processing: "处理中",
    completed: "已完成",
    failed: "处理失败",
    chunkSize: "切块大小",
    overlap: "重叠大小",
    chunkStrategy: "切块策略",
    embeddingModel: "Embedding 模型",
    topK: "Top-K",
    similarityThreshold: "相似度阈值",
    retrievalMode: "检索模式",
    vectorSearch: "向量检索",
    keywordSearch: "关键词检索",
    hybridSearch: "混合检索",
    similarity: "相似度",
    dragUpload: "拖拽文件到此处上传",
    supportedFormats: "支持 PDF、Word、Excel、TXT",
  },

  // 工作流
  workflow: {
    title: "工作流编排",
    createWorkflow: "创建工作流",
    templateGallery: "模板库",
    saveWorkflow: "保存工作流",
    runWorkflow: "运行工作流",
    nodeTypes: "节点类型",
    llmNode: "LLM 节点",
    toolNode: "工具节点",
    knowledgeNode: "知识库节点",
    httpNode: "HTTP 节点",
    conditionNode: "条件节点",
    loopNode: "循环节点",
    waitNode: "等待节点",
    notifyNode: "通知节点",
    startNode: "开始节点",
    endNode: "结束节点",
    nodeConfig: "节点配置",
    executionStatus: "执行状态",
    waiting: "等待",
    running: "运行中",
    success: "成功",
    failure: "失败",
    skipped: "跳过",
  },

  // 监控
  monitor: {
    title: "系统监控",
    overview: "总览",
    performance: "性能",
    business: "业务",
    alerts: "告警",
    uptime: "运行时间",
    apiCalls: "API 总调用",
    avgResponse: "平均响应",
    errorRate: "错误率",
    activeUsers: "活跃用户",
    tokenUsage: "Token 消耗",
    cpuUsage: "CPU 使用率",
    memoryUsage: "内存使用率",
    diskUsage: "磁盘使用率",
    noAlerts: "暂无告警",
    acknowledge: "确认",
  },
};

// ==================== 英文翻译 ====================
const en: TranslationDict = {
  common: {
    appName: "ZAEP - Enterprise AI Platform",
    loading: "Loading...",
    save: "Save",
    cancel: "Cancel",
    delete: "Delete",
    edit: "Edit",
    create: "Create",
    search: "Search",
    filter: "Filter",
    export: "Export",
    refresh: "Refresh",
    confirm: "Confirm",
    back: "Back",
    next: "Next",
    prev: "Previous",
    submit: "Submit",
    retry: "Retry",
    skip: "Skip",
    close: "Close",
    more: "More",
    settings: "Settings",
    help: "Help",
    noData: "No data",
    success: "Success",
    failed: "Failed",
    error: "Error occurred",
    warning: "Warning",
    info: "Info",
    version: "Version",
  },

  nav: {
    dashboard: "Dashboard",
    agentConsole: "AI Console",
    agents: "Agents",
    chat: "Chat",
    knowledge: "Knowledge",
    workflows: "Workflows",
    collaboration: "Collaboration",
    rpa: "RPA Automation",
    skills: "Skills Center",
    enterprise: "Enterprise",
    foreignTrade: "Foreign Trade",
    marketing: "Marketing",
    systemMonitor: "System Monitor",
    admin: "Admin",
    userGuide: "User Guide",
  },

  chat: {
    title: "AI Chat",
    newChat: "New Chat",
    inputPlaceholder: "Type a message, or use / for quick commands...",
    sendMessage: "Send",
    thinking: "Thinking...",
    toolCall: "Tool Call",
    toolResult: "Tool Result",
    citation: "Citations",
    clearChat: "Clear Chat",
    chatHistory: "Chat History",
    tokenUsage: "Token Usage",
    uploadFile: "Upload File",
    quickCommands: "Quick Commands",
  },

  knowledge: {
    title: "Knowledge Management",
    createKB: "Create Knowledge Base",
    uploadDoc: "Upload Documents",
    documentList: "Document List",
    retrievalTest: "Retrieval Test",
    kbSettings: "KB Settings",
    docCount: "Document Count",
    totalWords: "Total Words",
    processing: "Processing",
    completed: "Completed",
    failed: "Failed",
    chunkSize: "Chunk Size",
    overlap: "Overlap",
    chunkStrategy: "Chunk Strategy",
    embeddingModel: "Embedding Model",
    topK: "Top-K",
    similarityThreshold: "Similarity Threshold",
    retrievalMode: "Retrieval Mode",
    vectorSearch: "Vector Search",
    keywordSearch: "Keyword Search",
    hybridSearch: "Hybrid Search",
    similarity: "Similarity",
    dragUpload: "Drag files here to upload",
    supportedFormats: "Supports PDF, Word, Excel, TXT",
  },

  workflow: {
    title: "Workflow Editor",
    createWorkflow: "Create Workflow",
    templateGallery: "Template Gallery",
    saveWorkflow: "Save Workflow",
    runWorkflow: "Run Workflow",
    nodeTypes: "Node Types",
    llmNode: "LLM Node",
    toolNode: "Tool Node",
    knowledgeNode: "Knowledge Node",
    httpNode: "HTTP Node",
    conditionNode: "Condition Node",
    loopNode: "Loop Node",
    waitNode: "Wait Node",
    notifyNode: "Notify Node",
    startNode: "Start Node",
    endNode: "End Node",
    nodeConfig: "Node Config",
    executionStatus: "Execution Status",
    waiting: "Waiting",
    running: "Running",
    success: "Success",
    failure: "Failure",
    skipped: "Skipped",
  },

  monitor: {
    title: "System Monitor",
    overview: "Overview",
    performance: "Performance",
    business: "Business",
    alerts: "Alerts",
    uptime: "Uptime",
    apiCalls: "API Calls",
    avgResponse: "Avg Response",
    errorRate: "Error Rate",
    activeUsers: "Active Users",
    tokenUsage: "Token Usage",
    cpuUsage: "CPU Usage",
    memoryUsage: "Memory Usage",
    diskUsage: "Disk Usage",
    noAlerts: "No alerts",
    acknowledge: "Acknowledge",
  },
};

// ==================== 翻译引擎 ====================

const translations: Record<Locale, TranslationDict> = { zh, en };

let currentLocale: Locale = "zh";

/** 设置当前语言 */
export function setLocale(locale: Locale) {
  currentLocale = locale;
  if (typeof window !== "undefined") {
    localStorage.setItem("zaep-locale", locale);
  }
}

/** 获取当前语言 */
export function getLocale(): Locale {
  if (typeof window !== "undefined") {
    const saved = localStorage.getItem("zaep-locale") as Locale;
    if (saved) return saved;
  }
  return currentLocale;
}

/** 翻译函数 */
export function t(key: string, locale?: Locale): string {
  const loc = locale || getLocale();
  const dict = translations[loc];

  // 递归查找嵌套 key（如 "common.save"）
  const parts = key.split(".");
  let result: string | TranslationDict = dict;

  for (const part of parts) {
    if (typeof result === "object" && result[part]) {
      result = result[part];
    } else {
      // fallback: 尝试另一种语言
      const fallbackDict = translations[loc === "zh" ? "en" : "zh"];
      let fallback: string | TranslationDict = fallbackDict;
      for (const p of parts) {
        if (typeof fallback === "object" && fallback[p]) {
          fallback = fallback[p];
        } else {
          return key; // 都找不到，返回 key 本身
        }
      }
      return typeof fallback === "string" ? fallback : key;
    }
  }

  return typeof result === "string" ? result : key;
}

/** 翻译带参数的字符串 */
export function tp(key: string, params: Record<string, string>, locale?: Locale): string {
  let text = t(key, locale);
  for (const [k, v] of Object.entries(params)) {
    text = text.replace(`{${k}}`, v);
  }
  return text;
}

/** 获取所有可用语言 */
export function getAvailableLocales(): Array<{ code: Locale; name: string; flag: string }> {
  return [
    { code: "zh", name: "中文", flag: "🇨🇳" },
    { code: "en", name: "English", flag: "🇺🇸" },
  ];
}

export default { t, tp, setLocale, getLocale, getAvailableLocales };
