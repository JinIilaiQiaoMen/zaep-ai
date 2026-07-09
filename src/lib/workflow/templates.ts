import type { Node, Edge } from '@xyflow/react';

// ==================== 模板类型定义 ====================

export interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  category: '基础' | '内容生成' | '数据处理' | '自动化' | '协作';
  nodes: Node[];
  edges: Edge[];
  icon: string;
}

// ==================== 预置模板 ====================

export const workflowTemplates: WorkflowTemplate[] = [
  // ===== 基础 =====
  {
    id: 'template-basic',
    name: '基础对话流程',
    description: '简单的开始→LLM→结束流程，适合基础对话场景',
    category: '基础',
    icon: '💬',
    nodes: [
      {
        id: 'start-1',
        type: 'start',
        position: { x: 0, y: 200 },
        data: { label: '开始' },
      },
      {
        id: 'llm-1',
        type: 'llm',
        position: { x: 300, y: 200 },
        data: {
          label: 'LLM 对话',
          model: 'gpt-3.5-turbo',
          promptTemplate: '你好，请介绍一下自己',
          temperature: 0.7,
          maxTokens: 2000,
          status: 'idle',
        },
      },
      {
        id: 'end-1',
        type: 'end',
        position: { x: 600, y: 200 },
        data: { label: '结束' },
      },
    ],
    edges: [
      { id: 'e-start-llm', source: 'start-1', target: 'llm-1', type: 'custom', data: {} },
      { id: 'e-llm-end', source: 'llm-1', target: 'end-1', type: 'custom', data: {} },
    ],
  },
  {
    id: 'template-basic-qa',
    name: '问答流程',
    description: '知识库检索 + LLM 回答的问答流程',
    category: '基础',
    icon: '🔍',
    nodes: [
      {
        id: 'start-1',
        type: 'start',
        position: { x: 0, y: 200 },
        data: { label: '开始' },
      },
      {
        id: 'knowledge-1',
        type: 'knowledge',
        position: { x: 300, y: 100 },
        data: {
          label: '知识库检索',
          knowledgeBaseId: 'kb-default',
          queryTemplate: '{{query}}',
          topK: 5,
          status: 'idle',
        },
      },
      {
        id: 'llm-1',
        type: 'llm',
        position: { x: 300, y: 300 },
        data: {
          label: 'LLM 回答',
          model: 'gpt-4',
          promptTemplate: '基于以下知识库内容回答问题:\n{{knowledgeResult}}\n\n问题: {{query}}',
          temperature: 0.5,
          status: 'idle',
        },
      },
      {
        id: 'end-1',
        type: 'end',
        position: { x: 600, y: 200 },
        data: { label: '结束' },
      },
    ],
    edges: [
      { id: 'e-start-kb', source: 'start-1', target: 'knowledge-1', type: 'custom', data: {} },
      { id: 'e-start-llm', source: 'start-1', target: 'llm-1', type: 'custom', data: {} },
      { id: 'e-kb-llm', source: 'knowledge-1', target: 'llm-1', type: 'custom', data: {} },
      { id: 'e-llm-end', source: 'llm-1', target: 'end-1', type: 'custom', data: {} },
    ],
  },

  // ===== 内容生成 =====
  {
    id: 'template-content-generation',
    name: '内容生成流程',
    description: 'LLM生成 + 模板渲染 + 通知的完整内容创作流程',
    category: '内容生成',
    icon: '📝',
    nodes: [
      {
        id: 'start-1',
        type: 'start',
        position: { x: 0, y: 200 },
        data: { label: '开始' },
      },
      {
        id: 'llm-1',
        type: 'llm',
        position: { x: 300, y: 200 },
        data: {
          label: '内容生成',
          model: 'gpt-4',
          promptTemplate: '请根据以下主题生成一篇专业文章:\n主题: {{topic}}\n风格: {{style}}',
          temperature: 0.8,
          status: 'idle',
        },
      },
      {
        id: 'notify-1',
        type: 'notify',
        position: { x: 600, y: 200 },
        data: {
          label: '发送通知',
          notifyType: 'email',
          target: 'editor-team',
          status: 'idle',
        },
      },
      {
        id: 'end-1',
        type: 'end',
        position: { x: 900, y: 200 },
        data: { label: '结束' },
      },
    ],
    edges: [
      { id: 'e-start-llm', source: 'start-1', target: 'llm-1', type: 'custom', data: {} },
      { id: 'e-llm-notify', source: 'llm-1', target: 'notify-1', type: 'custom', data: {} },
      { id: 'e-notify-end', source: 'notify-1', target: 'end-1', type: 'custom', data: {} },
    ],
  },
  {
    id: 'template-blog-writing',
    name: '博客写作流程',
    description: '知识库调研 + LLM写作 + 条件审核的博客创作流程',
    category: '内容生成',
    icon: '✍️',
    nodes: [
      {
        id: 'start-1',
        type: 'start',
        position: { x: 0, y: 200 },
        data: { label: '开始' },
      },
      {
        id: 'knowledge-1',
        type: 'knowledge',
        position: { x: 300, y: 200 },
        data: {
          label: '素材检索',
          knowledgeBaseId: 'kb-blog',
          queryTemplate: '{{topic}}',
          topK: 10,
          status: 'idle',
        },
      },
      {
        id: 'llm-1',
        type: 'llm',
        position: { x: 600, y: 200 },
        data: {
          label: '博客写作',
          model: 'gpt-4',
          promptTemplate: '基于检索到的素材，撰写一篇关于{{topic}}的博客',
          temperature: 0.9,
          status: 'idle',
        },
      },
      {
        id: 'condition-1',
        type: 'condition',
        position: { x: 900, y: 200 },
        data: {
          label: '质量审核',
          condition: 'content.length > 500',
          status: 'idle',
        },
      },
      {
        id: 'notify-1',
        type: 'notify',
        position: { x: 1200, y: 100 },
        data: {
          label: '发布通知',
          notifyType: 'message',
          target: 'blog-channel',
          status: 'idle',
        },
      },
      {
        id: 'llm-2',
        type: 'llm',
        position: { x: 1200, y: 300 },
        data: {
          label: '改进写作',
          model: 'gpt-4',
          promptTemplate: '请改进以下内容使其更丰富: {{prevContent}}',
          temperature: 0.8,
          status: 'idle',
        },
      },
      {
        id: 'end-1',
        type: 'end',
        position: { x: 1500, y: 100 },
        data: { label: '结束' },
      },
    ],
    edges: [
      { id: 'e-start-kb', source: 'start-1', target: 'knowledge-1', type: 'custom', data: {} },
      { id: 'e-kb-llm', source: 'knowledge-1', target: 'llm-1', type: 'custom', data: {} },
      { id: 'e-llm-cond', source: 'llm-1', target: 'condition-1', type: 'custom', data: {} },
      { id: 'e-cond-yes', source: 'condition-1', sourceHandle: 'true', target: 'notify-1', type: 'custom', data: { label: '是' } },
      { id: 'e-cond-no', source: 'condition-1', sourceHandle: 'false', target: 'llm-2', type: 'custom', data: { label: '否' } },
      { id: 'e-notify-end', source: 'notify-1', target: 'end-1', type: 'custom', data: {} },
    ],
  },

  // ===== 数据处理 =====
  {
    id: 'template-data-pipeline',
    name: '数据管道',
    description: 'HTTP获取 + LLM处理 + HTTP输出的数据处理流程',
    category: '数据处理',
    icon: '🔄',
    nodes: [
      {
        id: 'start-1',
        type: 'start',
        position: { x: 0, y: 200 },
        data: { label: '开始' },
      },
      {
        id: 'http-1',
        type: 'http',
        position: { x: 300, y: 200 },
        data: {
          label: '获取数据',
          url: 'https://api.example.com/data',
          method: 'GET',
          status: 'idle',
        },
      },
      {
        id: 'llm-1',
        type: 'llm',
        position: { x: 600, y: 200 },
        data: {
          label: '数据处理',
          model: 'gpt-3.5-turbo',
          promptTemplate: '请处理以下数据并提取关键信息: {{rawData}}',
          temperature: 0.3,
          status: 'idle',
        },
      },
      {
        id: 'http-2',
        type: 'http',
        position: { x: 900, y: 200 },
        data: {
          label: '输出数据',
          url: 'https://api.example.com/output',
          method: 'POST',
          status: 'idle',
        },
      },
      {
        id: 'end-1',
        type: 'end',
        position: { x: 1200, y: 200 },
        data: { label: '结束' },
      },
    ],
    edges: [
      { id: 'e-start-http1', source: 'start-1', target: 'http-1', type: 'custom', data: {} },
      { id: 'e-http1-llm', source: 'http-1', target: 'llm-1', type: 'custom', data: {} },
      { id: 'e-llm-http2', source: 'llm-1', target: 'http-2', type: 'custom', data: {} },
      { id: 'e-http2-end', source: 'http-2', target: 'end-1', type: 'custom', data: {} },
    ],
  },
  {
    id: 'template-batch-processing',
    name: '批量处理流程',
    description: '循环处理批量数据的自动化流程',
    category: '数据处理',
    icon: '📦',
    nodes: [
      {
        id: 'start-1',
        type: 'start',
        position: { x: 0, y: 200 },
        data: { label: '开始' },
      },
      {
        id: 'loop-1',
        type: 'loop',
        position: { x: 300, y: 200 },
        data: {
          label: '批量循环',
          loopType: 'forEach',
          iterations: 10,
          status: 'idle',
        },
      },
      {
        id: 'llm-1',
        type: 'llm',
        position: { x: 600, y: 200 },
        data: {
          label: '逐条处理',
          model: 'gpt-3.5-turbo',
          promptTemplate: '处理数据项: {{item}}',
          temperature: 0.3,
          status: 'idle',
        },
      },
      {
        id: 'end-1',
        type: 'end',
        position: { x: 900, y: 200 },
        data: { label: '结束' },
      },
    ],
    edges: [
      { id: 'e-start-loop', source: 'start-1', target: 'loop-1', type: 'custom', data: {} },
      { id: 'e-loop-llm', source: 'loop-1', sourceHandle: 'loopBody', target: 'llm-1', type: 'custom', data: {} },
      { id: 'e-loop-end', source: 'loop-1', sourceHandle: 'loopEnd', target: 'end-1', type: 'custom', data: {} },
    ],
  },

  // ===== 自动化 =====
  {
    id: 'template-auto-monitor',
    name: '自动化监控流程',
    description: '定时HTTP检查 + 条件判断 + 通知的监控流程',
    category: '自动化',
    icon: '🛡️',
    nodes: [
      {
        id: 'start-1',
        type: 'start',
        position: { x: 0, y: 200 },
        data: { label: '开始' },
      },
      {
        id: 'http-1',
        type: 'http',
        position: { x: 300, y: 200 },
        data: {
          label: '健康检查',
          url: 'https://api.example.com/health',
          method: 'GET',
          status: 'idle',
        },
      },
      {
        id: 'condition-1',
        type: 'condition',
        position: { x: 600, y: 200 },
        data: {
          label: '状态判断',
          condition: 'response.status === 200',
          status: 'idle',
        },
      },
      {
        id: 'notify-1',
        type: 'notify',
        position: { x: 900, y: 100 },
        data: {
          label: '正常通知',
          notifyType: 'message',
          target: 'ops-channel',
          status: 'idle',
        },
      },
      {
        id: 'notify-2',
        type: 'notify',
        position: { x: 900, y: 300 },
        data: {
          label: '异常告警',
          notifyType: 'email',
          target: 'ops-team@example.com',
          status: 'idle',
        },
      },
      {
        id: 'end-1',
        type: 'end',
        position: { x: 1200, y: 200 },
        data: { label: '结束' },
      },
    ],
    edges: [
      { id: 'e-start-http', source: 'start-1', target: 'http-1', type: 'custom', data: {} },
      { id: 'e-http-cond', source: 'http-1', target: 'condition-1', type: 'custom', data: {} },
      { id: 'e-cond-yes', source: 'condition-1', sourceHandle: 'true', target: 'notify-1', type: 'custom', data: { label: '是' } },
      { id: 'e-cond-no', source: 'condition-1', sourceHandle: 'false', target: 'notify-2', type: 'custom', data: { label: '否' } },
      { id: 'e-n1-end', source: 'notify-1', target: 'end-1', type: 'custom', data: {} },
      { id: 'e-n2-end', source: 'notify-2', target: 'end-1', type: 'custom', data: {} },
    ],
  },
  {
    id: 'template-auto-report',
    name: '自动化日报生成',
    description: 'HTTP获取数据 + LLM生成报告 + 定时通知',
    category: '自动化',
    icon: '📊',
    nodes: [
      {
        id: 'start-1',
        type: 'start',
        position: { x: 0, y: 200 },
        data: { label: '开始' },
      },
      {
        id: 'http-1',
        type: 'http',
        position: { x: 300, y: 200 },
        data: {
          label: '获取指标',
          url: 'https://api.example.com/metrics',
          method: 'GET',
          status: 'idle',
        },
      },
      {
        id: 'llm-1',
        type: 'llm',
        position: { x: 600, y: 200 },
        data: {
          label: '生成报告',
          model: 'gpt-4',
          promptTemplate: '基于以下数据生成日报:\n{{metricsData}}',
          temperature: 0.5,
          status: 'idle',
        },
      },
      {
        id: 'notify-1',
        type: 'notify',
        position: { x: 900, y: 200 },
        data: {
          label: '发送日报',
          notifyType: 'email',
          target: 'team@example.com',
          status: 'idle',
        },
      },
      {
        id: 'end-1',
        type: 'end',
        position: { x: 1200, y: 200 },
        data: { label: '结束' },
      },
    ],
    edges: [
      { id: 'e-start-http', source: 'start-1', target: 'http-1', type: 'custom', data: {} },
      { id: 'e-http-llm', source: 'http-1', target: 'llm-1', type: 'custom', data: {} },
      { id: 'e-llm-notify', source: 'llm-1', target: 'notify-1', type: 'custom', data: {} },
      { id: 'e-notify-end', source: 'notify-1', target: 'end-1', type: 'custom', data: {} },
    ],
  },

  // ===== 协作 =====
  {
    id: 'template-collaborative-review',
    name: '协作审核流程',
    description: 'LLM生成 + 条件判断 + 人工审核通知的协作流程',
    category: '协作',
    icon: '👥',
    nodes: [
      {
        id: 'start-1',
        type: 'start',
        position: { x: 0, y: 200 },
        data: { label: '开始' },
      },
      {
        id: 'llm-1',
        type: 'llm',
        position: { x: 300, y: 200 },
        data: {
          label: 'AI初稿',
          model: 'gpt-4',
          promptTemplate: '请根据要求生成初稿: {{requirement}}',
          temperature: 0.7,
          status: 'idle',
        },
      },
      {
        id: 'condition-1',
        type: 'condition',
        position: { x: 600, y: 200 },
        data: {
          label: '质量评估',
          condition: 'qualityScore >= 80',
          status: 'idle',
        },
      },
      {
        id: 'notify-1',
        type: 'notify',
        position: { x: 900, y: 100 },
        data: {
          label: '直接发布',
          notifyType: 'message',
          target: 'publish-channel',
          status: 'idle',
        },
      },
      {
        id: 'notify-2',
        type: 'notify',
        position: { x: 900, y: 300 },
        data: {
          label: '人工审核',
          notifyType: 'email',
          target: 'reviewer@example.com',
          status: 'idle',
        },
      },
      {
        id: 'end-1',
        type: 'end',
        position: { x: 1200, y: 200 },
        data: { label: '结束' },
      },
    ],
    edges: [
      { id: 'e-start-llm', source: 'start-1', target: 'llm-1', type: 'custom', data: {} },
      { id: 'e-llm-cond', source: 'llm-1', target: 'condition-1', type: 'custom', data: {} },
      { id: 'e-cond-yes', source: 'condition-1', sourceHandle: 'true', target: 'notify-1', type: 'custom', data: { label: '是' } },
      { id: 'e-cond-no', source: 'condition-1', sourceHandle: 'false', target: 'notify-2', type: 'custom', data: { label: '否' } },
      { id: 'e-n1-end', source: 'notify-1', target: 'end-1', type: 'custom', data: {} },
      { id: 'e-n2-end', source: 'notify-2', target: 'end-1', type: 'custom', data: {} },
    ],
  },
  {
    id: 'template-multi-agent',
    name: '多Agent协作流程',
    description: '多个LLM节点分工协作的复杂任务流程',
    category: '协作',
    icon: '🤝',
    nodes: [
      {
        id: 'start-1',
        type: 'start',
        position: { x: 0, y: 250 },
        data: { label: '开始' },
      },
      {
        id: 'llm-1',
        type: 'llm',
        position: { x: 300, y: 100 },
        data: {
          label: '研究员',
          model: 'gpt-4',
          promptTemplate: '请对以下主题进行深度研究: {{topic}}',
          temperature: 0.5,
          status: 'idle',
        },
      },
      {
        id: 'llm-2',
        type: 'llm',
        position: { x: 300, y: 300 },
        data: {
          label: '分析师',
          model: 'gpt-4',
          promptTemplate: '请对以下数据进行深度分析: {{data}}',
          temperature: 0.4,
          status: 'idle',
        },
      },
      {
        id: 'llm-3',
        type: 'llm',
        position: { x: 600, y: 250 },
        data: {
          label: '合成者',
          model: 'gpt-4',
          promptTemplate: '请综合研究与分析结果，生成最终报告:\n研究: {{researchResult}}\n分析: {{analysisResult}}',
          temperature: 0.6,
          status: 'idle',
        },
      },
      {
        id: 'notify-1',
        type: 'notify',
        position: { x: 900, y: 250 },
        data: {
          label: '发送报告',
          notifyType: 'email',
          target: 'team@example.com',
          status: 'idle',
        },
      },
      {
        id: 'end-1',
        type: 'end',
        position: { x: 1200, y: 250 },
        data: { label: '结束' },
      },
    ],
    edges: [
      { id: 'e-start-r', source: 'start-1', target: 'llm-1', type: 'custom', data: {} },
      { id: 'e-start-a', source: 'start-1', target: 'llm-2', type: 'custom', data: {} },
      { id: 'e-r-synth', source: 'llm-1', target: 'llm-3', type: 'custom', data: {} },
      { id: 'e-a-synth', source: 'llm-2', target: 'llm-3', type: 'custom', data: {} },
      { id: 'e-synth-notify', source: 'llm-3', target: 'notify-1', type: 'custom', data: {} },
      { id: 'e-notify-end', source: 'notify-1', target: 'end-1', type: 'custom', data: {} },
    ],
  },
  {
    id: 'template-songwriting',
    name: 'AI词曲创作（带顿挫感）',
    description: '自动生成有顿挫感的完整歌曲：歌词+旋律+节奏+编曲+动态力度，解决作曲缺乏起伏的问题',
    category: '内容生成',
    icon: '🎵',
    nodes: [
      {
        id: 'start-1',
        type: 'start',
        position: { x: 0, y: 300 },
        data: { label: '开始' },
      },
      {
        id: 'llm-lyrics',
        type: 'llm',
        position: { x: 250, y: 100 },
        data: {
          label: '歌词生成',
          model: 'gpt-4',
          promptTemplate: '根据以下主题和情绪生成歌词：\n主题：{{theme}}\n情绪：{{mood}}\n风格：{{style}}\n\n要求：\n- 包含主歌、预副歌、副歌、桥段等完整结构\n- 每句8-12字，韵律工整\n- 情感有起伏变化',
          temperature: 0.8,
          maxTokens: 2000,
          status: 'idle',
        },
      },
      {
        id: 'llm-emotion',
        type: 'llm',
        position: { x: 250, y: 350 },
        data: {
          label: '情感分析',
          model: 'gpt-4',
          promptTemplate: '分析以下歌词的情感变化曲线，输出每段的情感能量值（0-1）：\n{{lyrics}}\n\n输出格式：JSON数组，每段一个能量值',
          temperature: 0.3,
          status: 'idle',
        },
      },
      {
        id: 'code-chord',
        type: 'code',
        position: { x: 500, y: 100 },
        data: {
          label: '和弦生成',
          language: 'javascript',
          code: '// 根据情感曲线生成和弦进行\nfunction generateChords(emotionCurve, key) {\n  const progressions = [\n    ["I", "V", "vi", "IV"],\n    ["vi", "IV", "I", "V"],\n    ["I", "vi", "IV", "V"],\n    ["ii", "V", "I"],\n  ];\n  const idx = Math.floor(emotionCurve[0] * progressions.length);\n  return { progression: progressions[idx % progressions.length], key };\n}',
          status: 'idle',
        },
      },
      {
        id: 'code-melody',
        type: 'code',
        position: { x: 500, y: 350 },
        data: {
          label: '旋律生成（带起伏）',
          language: 'javascript',
          code: '// 根据情感曲线生成有起伏的旋律\nfunction generateMelody(lyrics, chords, emotionCurve) {\n  const phrases = [];\n  let currentPitch = 60;\n  \n  lyrics.forEach((line, i) => {\n    const targetPitch = 60 + emotionCurve[i] * 12;\n    const contour = i % 3 === 0 ? "arch" : i % 3 === 1 ? "ascending" : "wave";\n    phrases.push({\n      line,\n      contour,\n      startPitch: currentPitch,\n      endPitch: targetPitch,\n      dynamic: emotionCurve[i] > 0.7 ? "f" : emotionCurve[i] > 0.4 ? "mf" : "mp",\n    });\n    currentPitch = targetPitch;\n  });\n  \n  return phrases;\n}',
          status: 'idle',
        },
      },
      {
        id: 'code-rhythm',
        type: 'code',
        position: { x: 750, y: 100 },
        data: {
          label: '节奏编排（切分+swing）',
          language: 'javascript',
          code: '// 生成有切分感的节奏型\nfunction generateRhythm(bpm, energy, style) {\n  const patterns = {\n    straight: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],\n    syncopated: [0, 0.75, 1.5, 2, 2.75, 3.5],\n    offbeat: [0.5, 1.5, 2.5, 3.5],\n    triplet: [0, 0.33, 0.67, 1, 1.33, 1.67],\n  };\n  \n  const swingAmount = style === "rnb" || style === "shuffle" ? 0.5 : 0.2;\n  const patternNames = Object.keys(patterns);\n  const selected = patternNames[Math.floor(energy * patternNames.length)];\n  \n  return {\n    pattern: patterns[selected],\n    swingAmount,\n    humanize: 0.3,\n    velocityVariation: 0.3 + energy * 0.3,\n  };\n}',
          status: 'idle',
        },
      },
      {
        id: 'code-arrangement',
        type: 'code',
        position: { x: 750, y: 350 },
        data: {
          label: '编曲层次（织体变化）',
          language: 'javascript',
          code: '// 根据段落类型编排乐器层次\nfunction arrangeSections(sections, style) {\n  const layerProgression = {\n    intro: ["foundation"],\n    verse: ["foundation", "rhythm"],\n    pre_chorus: ["foundation", "rhythm", "harmony"],\n    chorus: ["foundation", "rhythm", "harmony", "melody"],\n    bridge: ["foundation", "harmony", "melody"],\n    outro: ["foundation", "harmony"],\n  };\n  \n  return sections.map(section => ({\n    ...section,\n    layers: layerProgression[section.type] || layerProgression.verse,\n    density: (layerProgression[section.type]?.length || 2) / 6,\n  }));\n}',
          status: 'idle',
        },
      },
      {
        id: 'code-dynamics',
        type: 'code',
        position: { x: 1000, y: 220 },
        data: {
          label: '顿挫感引擎（核心）',
          language: 'javascript',
          code: '// 四维动态变化：节奏+旋律+和声+音色\nfunction applyDynamics(arrangement, emotionCurve) {\n  const dynamics = {\n    rhythm: [],\n    melody: [],\n    harmony: [],\n    timbre: [],\n  };\n  \n  arrangement.sections.forEach((section, i) => {\n    const tension = emotionCurve[i] || 0.5;\n    \n    dynamics.rhythm.push({\n      bar: i * 8,\n      velocityMultiplier: 0.7 + tension * 0.6,\n      syncopationAmount: tension * 0.4,\n    });\n    \n    dynamics.melody.push({\n      bar: i * 8,\n      contour: tension > 0.7 ? "arch" : "wave",\n      dynamicRange: tension > 0.5 ? "wide" : "narrow",\n      crescendo: tension > 0.6,\n    });\n    \n    dynamics.harmony.push({\n      bar: i * 8,\n      chordDensity: 0.5 + tension * 0.5,\n      inversionVariety: tension > 0.5 ? "high" : "low",\n    });\n    \n    dynamics.timbre.push({\n      bar: i * 8,\n      layerCount: Math.ceil(2 + tension * 4),\n      brightness: 0.3 + tension * 0.7,\n    });\n  });\n  \n  return dynamics;\n}',
          status: 'idle',
        },
      },
      {
        id: 'code-export',
        type: 'code',
        position: { x: 1250, y: 220 },
        data: {
          label: '生成完整歌谱',
          language: 'javascript',
          code: '// 输出完整歌谱：歌词+和弦+曲式+力度标记\nfunction exportSheetMusic(lyrics, chords, melody, arrangement, dynamics) {\n  return {\n    title: arrangement.title,\n    key: arrangement.key,\n    bpm: arrangement.bpm,\n    timeSignature: "4/4",\n    sections: arrangement.sections.map((section, i) => ({\n      name: section.name,\n      bars: section.bars,\n      chords: chords.progression,\n      lyrics: lyrics[i] || [],\n      melodyContour: melody[i]?.contour || "wave",\n      dynamic: dynamics.melody[i]?.dynamicRange || "mf",\n      layers: section.layers || [],\n    })),\n    dynamicsTimeline: dynamics,\n    cadencePoints: generateCadences(chords, dynamics),\n    tensionArc: emotionCurve,\n  };\n}',
          status: 'idle',
        },
      },
      {
        id: 'end-1',
        type: 'end',
        position: { x: 1500, y: 220 },
        data: { label: '完成' },
      },
    ],
    edges: [
      { id: 'e-start-lyrics', source: 'start-1', target: 'llm-lyrics', type: 'custom', data: {} },
      { id: 'e-start-emotion', source: 'start-1', target: 'llm-emotion', type: 'custom', data: {} },
      { id: 'e-lyrics-chord', source: 'llm-lyrics', target: 'code-chord', type: 'custom', data: {} },
      { id: 'e-lyrics-melody', source: 'llm-lyrics', target: 'code-melody', type: 'custom', data: {} },
      { id: 'e-emotion-chord', source: 'llm-emotion', target: 'code-chord', type: 'custom', data: {} },
      { id: 'e-emotion-melody', source: 'llm-emotion', target: 'code-melody', type: 'custom', data: {} },
      { id: 'e-chord-rhythm', source: 'code-chord', target: 'code-rhythm', type: 'custom', data: {} },
      { id: 'e-melody-arrangement', source: 'code-melody', target: 'code-arrangement', type: 'custom', data: {} },
      { id: 'e-rhythm-dynamics', source: 'code-rhythm', target: 'code-dynamics', type: 'custom', data: {} },
      { id: 'e-arrangement-dynamics', source: 'code-arrangement', target: 'code-dynamics', type: 'custom', data: {} },
      { id: 'e-dynamics-export', source: 'code-dynamics', target: 'code-export', type: 'custom', data: {} },
      { id: 'e-export-end', source: 'code-export', target: 'end-1', type: 'custom', data: {} },
    ],
  },
];
