import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  Table,
  TableRow,
  TableCell,
  WidthType,
  AlignmentType,
  PageBreak,
  TabStopType,
  TabStopPosition,
} from "docx";
import fs from "fs";
import path from "path";

const projectRoot = path.resolve(process.cwd(), "..");

function createCell(text, opts = {}) {
  return new TableCell({
    children: [
      new Paragraph({
        children: [new TextRun({ text, bold: opts.bold || false, size: opts.size || 22 })],
        spacing: { before: 60, after: 60 },
      }),
    ],
    width: opts.width ? { size: opts.width, type: WidthType.PERCENTAGE } : undefined,
    shading: opts.shading || undefined,
  });
}

function createHeaderCell(text, width) {
  return createCell(text, {
    bold: true,
    width,
    shading: { fill: "2D3748" },
  });
}

function heading1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    children: [new TextRun({ text, bold: true, size: 36, color: "1A202C" })],
    spacing: { before: 400, after: 200 },
  });
}

function heading2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    children: [new TextRun({ text, bold: true, size: 28, color: "2D3748" })],
    spacing: { before: 300, after: 150 },
  });
}

function heading3(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    children: [new TextRun({ text, bold: true, size: 24, color: "4A5568" })],
    spacing: { before: 200, after: 100 },
  });
}

function para(text, opts = {}) {
  return new Paragraph({
    children: [new TextRun({ text, size: 22, ...opts })],
    spacing: { before: 100, after: 100, line: 360 },
  });
}

function bullet(text) {
  return new Paragraph({
    bullet: { level: 0 },
    children: [new TextRun({ text, size: 22 })],
    spacing: { before: 60, after: 60, line: 320 },
  });
}

function bullet2(text) {
  return new Paragraph({
    bullet: { level: 1 },
    children: [new TextRun({ text, size: 21 })],
    spacing: { before: 40, after: 40, line: 300 },
  });
}

const children = [];

// ====== 封面 ======
children.push(new Paragraph({ spacing: { before: 2000 } }));
children.push(
  new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "智元企业AI中台（ZAEP）", bold: true, size: 56, color: "1A202C" })],
    spacing: { after: 200 },
  })
);
children.push(
  new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "项目总结与技术评估报告", size: 36, color: "4A5568" })],
    spacing: { after: 600 },
  })
);
children.push(
  new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "—— 用于第三方检测认证 ——", size: 26, color: "718096" })],
    spacing: { after: 1200 },
  })
);

children.push(
  new Table({
    width: { size: 60, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [createCell("项目版本", { bold: true, width: 40 }), createCell("v4.2.0")],
      }),
      new TableRow({
        children: [createCell("技术负责人", { bold: true }), createCell("研发团队")],
      }),
      new TableRow({
        children: [createCell("文档生成日期", { bold: true }), createCell(new Date().toISOString().split("T")[0])],
      }),
      new TableRow({
        children: [createCell("文档用途", { bold: true }), createCell("第三方检测认证")],
      }),
      new TableRow({
        children: [createCell("保密级别", { bold: true }), createCell("内部机密")],
      }),
    ],
  })
);

children.push(new PageBreak());

// ====== 目录 ======
children.push(heading1("目  录"));
const tocItems = [
  "一、项目概述",
  "二、技术架构",
  "三、功能模块详解",
  "四、API接口清单",
  "五、数据库设计",
  "六、安全机制",
  "七、测试体系",
  "八、部署方案",
  "九、性能与监控",
  "十、合规与知识产权",
];
tocItems.forEach((item, i) => {
  children.push(
    new Paragraph({
      children: [new TextRun({ text: item, size: 24 })],
      spacing: { before: 120, after: 120 },
      tabStops: [
        {
          type: TabStopType.RIGHT,
          position: 9000,
        },
      ],
    })
  );
});

children.push(new PageBreak());

// ====== 一、项目概述 ======
children.push(heading1("一、项目概述"));

children.push(heading2("1.1 项目简介"));
children.push(
  para(
    "智元企业AI中台（ZAEP，Zhiyuan AI Enterprise Platform）是一套面向企业级应用的全栈式AI智能化管理平台。平台以AI能力为核心，整合了智能体引擎、知识库系统、工作流自动化、外贸业务管理、企业运营管理、营销发布自动化等六大核心模块，致力于成为企业数字化转型的AI基础设施。"
  )
);
children.push(
  para(
    "平台采用Next.js 16全栈框架构建，支持多模型接入、私有化部署，具备完善的权限管理、数据安全和审计追踪机制，可广泛应用于外贸、制造、金融、教育等多个行业领域。"
  )
);

children.push(heading2("1.2 项目背景与目标"));
children.push(para("在AI技术快速发展的背景下，企业面临以下核心痛点："));
children.push(bullet("AI能力分散：不同业务系统使用不同的AI服务，难以统一管理和调度"));
children.push(bullet("数据孤岛严重：知识库、业务数据、客户数据分散在不同系统，无法有效整合"));
children.push(bullet("自动化程度低：大量重复性工作依赖人工，效率低下且容易出错"));
children.push(bullet("技术门槛高：AI模型开发和运维需要专业团队，中小企业难以负担"));
children.push(para("ZAEP的核心目标是："));
children.push(bullet("构建统一的AI能力中台，为全企业提供AI服务"));
children.push(bullet("打造知识驱动的智能工作流，实现业务自动化"));
children.push(bullet("提供低代码/无代码的AI应用构建能力，降低使用门槛"));
children.push(bullet("建立完善的数据安全与合规体系，保障企业信息安全"));

children.push(heading2("1.3 核心功能概览"));
children.push(
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [createHeaderCell("模块", 20), createHeaderCell("主要功能", 50), createHeaderCell("技术要点", 30)],
      }),
      new TableRow({
        children: [
          createCell("AI引擎", { width: 20 }),
          createCell("多模型智能体管理、AI对话、文本嵌入、图像理解、语义路由", { width: 50 }),
          createCell("LLM多模型支持、RAG检索增强、意图识别", { width: 30 }),
        ],
      }),
      new TableRow({
        children: [
          createCell("知识库"),
          createCell("企业知识库构建、文档上传解析、智能检索、知识图谱"),
          createCell("向量数据库、语义检索、OCR识别、文档解析"),
        ],
      }),
      new TableRow({
        children: [
          createCell("工作流"),
          createCell("可视化工作流编排、自动化执行、任务调度、Agent协作"),
          createCell("DAG工作流引擎、定时调度、多Agent协作"),
        ],
      }),
      new TableRow({
        children: [
          createCell("外贸业务"),
          createCell("贸易数据统计、客户/订单/产品管理、3D地球看板、供应链分析"),
          createCell("SQLite数据库、Three.js 3D可视化、数据实时聚合"),
        ],
      }),
      new TableRow({
        children: [
          createCell("企业管理"),
          createCell("组织架构、员工/考勤/招聘/资产/薪酬管理、尽调报告"),
          createCell("RBAC权限、企业数据接入、尽职调查引擎"),
        ],
      }),
      new TableRow({
        children: [
          createCell("营销发布"),
          createCell("小红书自动运营、邮件智能回复、网页数据采集、RPA自动化"),
          createCell("浏览器自动化、内容生成、多平台发布"),
        ],
      }),
      new TableRow({
        children: [
          createCell("AI音乐生成"),
          createCell("歌曲生成、风格克隆、年龄画像适配、国风民乐创作"),
          createCell("音乐理论引擎、旋律生成、风格迁移、混音母带"),
        ],
      }),
    ],
  })
);

children.push(new PageBreak());

// ====== 二、技术架构 ======
children.push(heading1("二、技术架构"));

children.push(heading2("2.1 技术栈"));
children.push(
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [createHeaderCell("类别", 25), createHeaderCell("技术选型", 45), createHeaderCell("版本", 30)],
      }),
      new TableRow({ children: [createCell("前端框架"), createCell("Next.js (App Router)"), createCell("16.1.1")] }),
      new TableRow({ children: [createCell("UI框架"), createCell("React"), createCell("19.2.3")] }),
      new TableRow({ children: [createCell("编程语言"), createCell("TypeScript"), createCell("5.9.3")] }),
      new TableRow({ children: [createCell("CSS框架"), createCell("Tailwind CSS"), createCell("4.3.0")] }),
      new TableRow({ children: [createCell("UI组件库"), createCell("shadcn/ui + Radix UI"), createCell("4.7.0")] }),
      new TableRow({ children: [createCell("数据库"), createCell("SQLite (better-sqlite3)"), createCell("12.10.0")] }),
      new TableRow({ children: [createCell("ORM"), createCell("Drizzle ORM"), createCell("0.45.2")] }),
      new TableRow({ children: [createCell("认证授权"), createCell("NextAuth.js + JWT (jose)"), createCell("4.24.14 / 6.2.3")] }),
      new TableRow({ children: [createCell("状态管理"), createCell("Zustand"), createCell("5.0.14")] }),
      new TableRow({ children: [createCell("表单处理"), createCell("React Hook Form + Zod"), createCell("7.75.0 / 4.4.3")] }),
      new TableRow({ children: [createCell("图表可视化"), createCell("Recharts"), createCell("2.15.4")] }),
      new TableRow({ children: [createCell("3D可视化"), createCell("Three.js"), createCell("0.184.0")] }),
      new TableRow({ children: [createCell("工作流引擎"), createCell("React Flow (@xyflow/react)"), createCell("12.11.1")] }),
      new TableRow({ children: [createCell("错误监控"), createCell("Sentry"), createCell("10.53.1")] }),
      new TableRow({ children: [createCell("测试框架"), createCell("Vitest + Playwright"), createCell("2.1.9 / 1.60.0")] }),
      new TableRow({ children: [createCell("包管理器"), createCell("pnpm"), createCell("9.0+")] }),
      new TableRow({ children: [createCell("运行环境"), createCell("Node.js"), createCell("24+")] }),
    ],
  })
);

children.push(heading2("2.2 系统架构"));
children.push(para("ZAEP采用分层架构设计，从下至上依次为："));
children.push(heading3("基础设施层"));
children.push(bullet("数据存储：SQLite关系型数据库 + 向量检索引擎"));
children.push(bullet("文件存储：本地文件系统 + S3兼容对象存储支持"));
children.push(bullet("消息队列：内置异步任务队列 + 定时调度器"));
children.push(bullet("网络通信：HTTP/HTTPS + WebSocket实时通信"));

children.push(heading3("服务层"));
children.push(bullet("AI模型服务：多模型路由、统一API接口、成本统计"));
children.push(bullet("知识库服务：文档解析、向量化、语义检索、知识管理"));
children.push(bullet("智能体服务：Agent生成、任务分解、协作执行、结果评审"));
children.push(bullet("工作流服务：流程编排、节点执行、状态追踪、版本管理"));
children.push(bullet("用户服务：认证授权、账号管理、权限控制、审计日志"));

children.push(heading3("应用层"));
children.push(bullet("外贸业务应用：客户/订单/产品/供应商管理、3D数据看板"));
children.push(bullet("企业管理应用：组织架构、人力资源、资产管理、尽调报告"));
children.push(bullet("营销自动化：小红书运营、邮件回复、内容生成、RPA执行"));
children.push(bullet("AI音乐创作：歌曲生成、风格克隆、年龄画像适配、国风民乐"));

children.push(heading3("呈现层"));
children.push(bullet("Web端：响应式管理后台，支持PC端完整功能"));
children.push(bullet("移动端：H5移动应用，覆盖核心业务场景"));
children.push(bullet("API接口：RESTful API + WebSocket实时接口"));

children.push(heading2("2.3 目录结构"));
children.push(para("项目采用标准的Next.js monorepo结构："));
children.push(bullet("src/app/ — Next.js App Router（页面 + API路由，37个页面，150+ API）"));
children.push(bullet("src/components/ — React组件库（shadcn/ui体系，40+基础组件）"));
children.push(bullet("src/lib/ — 核心业务逻辑库（AI、数据库、鉴权、音乐生成等）"));
children.push(bullet("src/storage/ — 数据持久层（Drizzle ORM + SQLite管理）"));
children.push(bullet("src/hooks/ — React Hooks（移动端检测、通知、SSE等）"));
children.push(bullet("public/ — 静态资源（页面、图片、移动端H5）"));
children.push(bullet("scripts/ — 运维脚本（部署、迁移、测试、备份）"));
children.push(bullet("tests/ — 测试用例（单元测试、集成测试、E2E测试、性能测试）"));
children.push(bullet("skills/ — AI Agent技能包（183个文件，涵盖多领域专业技能）"));
children.push(bullet("data/ — SQLite数据库文件与种子数据"));

children.push(new PageBreak());

// ====== 三、功能模块详解 ======
children.push(heading1("三、功能模块详解"));

children.push(heading2("3.1 AI引擎模块"));
children.push(para("AI引擎是ZAEP的核心动力，负责管理和调度各类AI模型能力。"));
children.push(heading3("核心功能："));
children.push(bullet("多模型管理：支持DeepSeek、OpenAI、Claude、本地模型等多种LLM接入"));
children.push(bullet("智能路由：基于关键词和语义的混合路由策略，自动选择最优模型"));
children.push(bullet("成本统计：实时统计各模型调用次数、Token消耗和费用"));
children.push(bullet("使用监控：模型使用趋势、成功率、响应时间等指标监控"));
children.push(bullet("对话能力：支持多轮对话、上下文管理、流式输出"));
children.push(bullet("嵌入服务：文本向量化，支持语义检索和相似度计算"));
children.push(bullet("图像理解：图片内容识别、OCR文字提取"));

children.push(heading3("技术实现："));
children.push(bullet("统一API接口：标准化的AI调用接口，屏蔽底层模型差异"));
children.push(bullet("语义路由引擎：结合关键词路由和语义路由的混合策略"));
children.push(bullet("缓存机制：语义缓存，重复请求直接返回结果，降低成本"));
children.push(bullet("限流保护：基于令牌桶的速率限制，防止API滥用"));

children.push(heading2("3.2 知识库模块"));
children.push(para("知识库系统为企业提供统一的知识管理和智能检索能力。"));
children.push(heading3("核心功能："));
children.push(bullet("多知识库管理：支持按业务领域创建独立知识库"));
children.push(bullet("文档上传解析：支持PDF、Word、Excel、PPT、TXT、Markdown等格式"));
children.push(bullet("OCR识别：图片和扫描件中的文字提取"));
children.push(bullet("智能检索：语义检索 + 关键词检索混合模式"));
children.push(bullet("知识分类：支持多级分类标签，便于知识组织"));
children.push(bullet("权限控制：细粒度的知识库访问权限管理"));
children.push(bullet("版本管理：文档版本追踪，支持历史版本回溯"));

children.push(heading3("技术实现："));
children.push(bullet("文档解析引擎：基于mammoth、pdf-parse等库的多格式解析"));
children.push(bullet("向量检索：文本分块 + Embedding向量化 + 相似度匹配"));
children.push(bullet("分块策略：智能语义分块，保持上下文完整性"));
children.push(bullet("RAG引擎：检索增强生成，结合知识库回答问题"));

children.push(heading2("3.3 智能体引擎"));
children.push(para("智能体引擎支持自动生成和执行专业领域Agent，实现复杂任务自动化。"));
children.push(heading3("核心功能："));
children.push(bullet("Agent生成：根据任务描述自动生成专业智能体"));
children.push(bullet("任务分解：复杂任务自动拆解为子任务，分配给不同Agent"));
children.push(bullet("多Agent协作：通过消息总线实现多智能体协同工作"));
children.push(bullet("技能系统：Agent可调用专业技能库，扩展能力边界"));
children.push(bullet("工具调用：Agent可使用API工具、搜索工具、代码执行等"));
children.push(bullet("结果评审：自动评审Agent输出质量，必要时迭代优化"));
children.push(bullet("React执行器：基于ReAct范式的推理-行动循环执行引擎"));

children.push(heading3("内置Agent角色："));
children.push(bullet("CEO — 首席执行官，战略决策与全局协调"));
children.push(bullet("CTO — 技术总监，技术架构与方案评审"));
children.push(bullet("CFO — 财务总监，成本核算与财务分析"));
children.push(bullet("HR经理 — 人力资源，人员管理与招聘"));
children.push(bullet("销售经理 — 销售总监，客户开发与销售策略"));
children.push(bullet("律师 — 法务顾问，合同审查与法律风险评估"));

children.push(heading2("3.4 工作流自动化"));
children.push(para("可视化工作流编排系统，支持复杂业务流程的自动化执行。"));
children.push(heading3("核心功能："));
children.push(bullet("可视化编排：拖拽式工作流设计器，支持复杂DAG流程"));
children.push(bullet("节点类型：AI节点、条件节点、数据处理节点、API调用节点等"));
children.push(bullet("流程模板：内置常用工作流模板，快速创建"));
children.push(bullet("定时调度：支持Cron表达式定时触发工作流"));
children.push(bullet("事件触发：支持Webhook、消息等事件驱动触发"));
children.push(bullet("执行追踪：实时查看工作流执行状态和节点输出"));
children.push(bullet("版本管理：工作流版本控制，支持回滚"));

children.push(heading2("3.5 外贸业务管理"));
children.push(para("面向外贸企业的一体化业务管理系统，涵盖客户、产品、订单、供应商全流程。"));
children.push(heading3("核心功能："));
children.push(bullet("客户管理：客户信息维护、联系人管理、客户分级、跟进记录"));
children.push(bullet("产品管理：产品目录、规格参数、价格管理、库存跟踪"));
children.push(bullet("订单管理：订单创建、状态追踪、发货管理、收付款记录"));
children.push(bullet("供应商管理：供应商档案、采购记录、评级管理"));
children.push(bullet("3D地球看板：全球贸易数据可视化，客户/订单地理分布展示"));
children.push(bullet("数据统计：销售额、订单量、客户增长等多维度统计分析"));
children.push(bullet("供应链分析：供应商绩效分析、采购成本优化建议"));
children.push(bullet("商业计划：AI生成个性化商业发展计划和市场洞察"));

children.push(heading3("技术特点："));
children.push(bullet("实时数据聚合：仪表板数据10秒内实时更新"));
children.push(bullet("种子数据管理：统一的种子数据初始化机制"));
children.push(bullet("国家/地区标准化：固定选项下拉，确保数据一致性"));
children.push(bullet("纯Three.js 3D渲染：高性能地球可视化，无依赖第三方框架"));

children.push(heading2("3.6 企业管理模块"));
children.push(para("涵盖企业日常运营管理的各个方面，提升企业运营效率。"));
children.push(heading3("人力资源管理："));
children.push(bullet("组织架构：部门管理、岗位设置、汇报关系"));
children.push(bullet("员工管理：员工档案、入职离职、合同管理"));
children.push(bullet("考勤管理：考勤记录、请假审批、加班管理"));
children.push(bullet("招聘管理：职位发布、简历管理、面试安排"));
children.push(bullet("绩效管理：绩效考核、目标管理、评分系统"));
children.push(bullet("薪酬管理：工资核算、社保公积金、薪资条"));

children.push(heading3("资产管理："));
children.push(bullet("资产档案：固定资产登记、分类管理"));
children.push(bullet("资产盘点：扫码盘点、盘点报告"));
children.push(bullet("领用归还：资产领用登记、归还管理"));

children.push(heading3("尽职调查："));
children.push(bullet("企业信息查询：工商、股东、高管等基础信息"));
children.push(bullet("风险检测：失信被执行人、裁判文书、行政处罚"));
children.push(bullet("知识产权：专利、商标、著作权查询"));
children.push(bullet("尽调报告：自动生成企业尽职调查报告"));
children.push(bullet("批量查询：支持批量企业尽调，效率更高"));

children.push(heading2("3.7 营销发布自动化"));
children.push(para("智能化营销内容创作和多平台发布自动化系统。"));
children.push(heading3("小红书运营："));
children.push(bullet("内容生成：AI生成小红书笔记文案和标题"));
children.push(bullet("自动回复：智能回复评论和私信"));
children.push(bullet("数据采集：笔记数据、粉丝数据、互动数据采集"));
children.push(bullet("定时发布：支持定时发布笔记"));
children.push(bullet("账号管理：多账号统一管理"));

children.push(heading3("邮件智能回复："));
children.push(bullet("邮件分类：自动识别邮件类型和意图"));
children.push(bullet("智能回复：根据邮件内容生成回复建议"));
children.push(bullet("模板管理：常用邮件模板维护"));

children.push(heading3("网页数据采集："));
children.push(bullet("爬虫引擎：智能网页数据爬取"));
children.push(bullet("数据提取：结构化数据提取和清洗"));
children.push(bullet("批量采集：支持批量URL采集任务"));
children.push(bullet("Agent爬虫：AI驱动的智能采集策略"));

children.push(heading2("3.8 AI音乐生成模块"));
children.push(para("创新性的AI音乐创作系统，支持歌曲生成、风格克隆和国风民乐创作。"));
children.push(heading3("核心功能："));
children.push(bullet("歌曲生成：根据主题、情绪、风格自动生成完整歌曲"));
children.push(bullet("歌词创作：支持多种韵脚方案（ABAB、AABB、ABBA等）、行数控制"));
children.push(bullet("旋律生成：基于音乐理论的智能旋律创作"));
children.push(bullet("编曲配器：自动编曲，支持多种乐器组合"));
children.push(bullet("风格克隆：上传参考音频，克隆音乐风格特征"));
children.push(bullet("年龄画像适配：根据年轻人/中年人/老年人/青年人适配音乐风格"));
children.push(bullet("国风民乐：五声调式、民族乐器、传统曲风支持"));
children.push(bullet("混音母带：自动混音和母带处理，达到发行级音质"));
children.push(bullet("乐谱生成：自动生成五线谱和简谱"));

children.push(heading3("专业音乐参数："));
children.push(bullet("速度（BPM）：60-180 BPM可调，支持自动匹配"));
children.push(bullet("拍号：4/4、3/4、6/8、2/4等常用拍号"));
children.push(bullet("调性：12个大小调可选（C、C#、D...B）"));
children.push(bullet("调式：大调、小调、多利亚、混合利底亚、爱奥尼亚等"));
children.push(bullet("力度层级：pp（很弱）到ff（很强）的力度控制"));
children.push(bullet("编曲策略：渐进式、突变式、波浪式三种编曲风格"));

children.push(heading3("音乐生成子模块："));
children.push(bullet("song-generator.ts — 歌曲生成总控制器"));
children.push(bullet("lyrics-generator.ts — 歌词生成引擎"));
children.push(bullet("melody-generator.ts — 旋律生成引擎"));
children.push(bullet("arrangement.ts — 编曲配器引擎"));
children.push(bullet("rhythm-arranger.ts — 节奏编排器"));
children.push(bullet("dynamics-engine.ts — 力度变化引擎"));
children.push(bullet("mixing-mastering.ts — 混音母带处理"));
children.push(bullet("style-transfer.ts — 风格迁移引擎"));
children.push(bullet("voice-clone.ts — 声音克隆模块"));
children.push(bullet("age-profiler.ts — 年龄画像适配器"));
children.push(bullet("pentatonic-scale.ts — 五声调式系统"));
children.push(bullet("music-theory.ts — 音乐理论基础库"));
children.push(bullet("chinese-genres.ts — 国风曲式库"));
children.push(bullet("genre-presets.ts — 风格预设库"));
children.push(bullet("sheet-music.ts — 乐谱生成器"));
children.push(bullet("copyright-check.ts — 版权检测引擎"));

children.push(new PageBreak());

// ====== 四、API接口清单 ======
children.push(heading1("四、API接口清单"));
children.push(para("ZAEP提供完整的RESTful API接口，共计150+个端点，覆盖8大业务模块。"));

children.push(heading2("4.1 接口统计"));
children.push(
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [createHeaderCell("模块", 30), createHeaderCell("接口数量", 20), createHeaderCell("主要接口", 50)],
      }),
      new TableRow({ children: [createCell("系统监控"), createCell("8+"), createCell("健康检查、遥测、告警、自动检查、状态查询")] }),
      new TableRow({ children: [createCell("认证权限"), createCell("12+"), createCell("登录/注册、账号管理、租户、审计日志、角色权限")] }),
      new TableRow({ children: [createCell("AI引擎"), createCell("15+"), createCell("智能体管理、AI对话、嵌入、多模型路由、图像理解")] }),
      new TableRow({ children: [createCell("知识库"), createCell("18+"), createCell("知识条目、文档上传、数据源、数据提取、OCR")] }),
      new TableRow({ children: [createCell("外贸业务"), createCell("20+"), createCell("贸易统计、客户/订单/产品/供应商管理、3D看板数据")] }),
      new TableRow({ children: [createCell("企业管理"), createCell("25+"), createCell("组织架构、员工、考勤、招聘、资产、尽调报告")] }),
      new TableRow({ children: [createCell("协作工作流"), createCell("20+"), createCell("会话管理、工作流编排、任务管理、通知")] }),
      new TableRow({ children: [createCell("营销发布"), createCell("18+"), createCell("小红书运营、邮件智能、飞书、RPA自动化")] }),
      new TableRow({ children: [createCell("AI音乐"), createCell("5+"), createCell("歌曲生成、音乐分析、风格克隆")] }),
      new TableRow({ children: [createCell("合计", { bold: true }), createCell("150+", { bold: true }), createCell("")] }),
    ],
  })
);

children.push(heading2("4.2 主要接口分类"));

children.push(heading3("4.2.1 认证与权限"));
children.push(bullet("POST /api/auth — 用户认证登录"));
children.push(bullet("POST /api/accounts — 账号管理"));
children.push(bullet("GET /api/tenants — 租户管理"));
children.push(bullet("GET /api/audit-logs — 审计日志查询"));
children.push(bullet("GET /api/subscriptions — 订阅管理"));

children.push(heading3("4.2.2 AI引擎"));
children.push(bullet("POST /api/ai/chat — AI对话接口"));
children.push(bullet("POST /api/ai/completion — 文本补全"));
children.push(bullet("POST /api/ai/embeddings — 文本嵌入"));
children.push(bullet("POST /api/ai/search — AI搜索"));
children.push(bullet("POST /api/ai/image-understand — 图像理解"));
children.push(bullet("GET /api/ai-hub/models — 模型列表"));
children.push(bullet("GET /api/ai-hub/usage — 使用统计"));
children.push(bullet("GET /api/ai-hub/cost — 成本统计"));
children.push(bullet("POST /api/router/route — 语义路由"));
children.push(bullet("POST /api/proxy/llm — LLM代理"));

children.push(heading3("4.2.3 智能体"));
children.push(bullet("GET /api/agents — 智能体列表"));
children.push(bullet("POST /api/agents — 创建智能体"));
children.push(bullet("GET /api/agents/[id] — 智能体详情"));
children.push(bullet("POST /api/agent/chat — 与Agent对话"));
children.push(bullet("POST /api/agent/chat-with-tools — Agent工具调用对话"));
children.push(bullet("POST /api/agents/generate — 生成Agent"));
children.push(bullet("POST /api/agents/[id]/execute-apis — 执行API调用"));
children.push(bullet("GET /api/agents/[id]/api-configs — Agent API配置"));
children.push(bullet("GET /api/skills — 技能列表"));

children.push(heading3("4.2.4 知识库"));
children.push(bullet("GET /api/knowledge-bases — 知识库列表"));
children.push(bullet("POST /api/knowledge-bases — 创建知识库"));
children.push(bullet("POST /api/knowledge/upload — 文档上传"));
children.push(bullet("POST /api/knowledge/ocr — OCR识别"));
children.push(bullet("POST /api/knowledge-bases/[id]/search — 知识检索"));
children.push(bullet("GET /api/data-sources — 数据源管理"));
children.push(bullet("POST /api/extract — 数据提取"));
children.push(bullet("GET /api/extract/stats — 提取统计"));

children.push(heading3("4.2.5 外贸业务"));
children.push(bullet("GET /api/trade/customers — 客户列表"));
children.push(bullet("POST /api/trade/customers — 创建客户"));
children.push(bullet("GET /api/trade/products — 产品列表"));
children.push(bullet("POST /api/trade/products — 创建产品"));
children.push(bullet("GET /api/trade/orders — 订单列表"));
children.push(bullet("POST /api/trade/orders — 创建订单"));
children.push(bullet("GET /api/trade/suppliers — 供应商列表"));
children.push(bullet("GET /api/trade/dashboard-data — 看板数据"));
children.push(bullet("GET /api/trade-data/stats — 贸易统计"));
children.push(bullet("GET /api/trade-data/sales — 销售数据"));
children.push(bullet("GET /api/trade-data/regions — 区域数据"));
children.push(bullet("GET /api/trade-data/insights — 市场洞察"));

children.push(heading3("4.2.6 企业管理"));
children.push(bullet("GET /api/enterprise/departments — 部门管理"));
children.push(bullet("GET /api/enterprise/employees — 员工管理"));
children.push(bullet("GET /api/enterprise/attendance — 考勤管理"));
children.push(bullet("GET /api/enterprise/jobs — 职位管理"));
children.push(bullet("GET /api/enterprise/assets — 资产管理"));
children.push(bullet("POST /api/enterprise/due-diligence — 尽职调查"));
children.push(bullet("GET /api/due-diligence/reports — 尽调报告"));

children.push(heading3("4.2.7 工作流与任务"));
children.push(bullet("GET /api/workflows — 工作流列表"));
children.push(bullet("POST /api/workflows — 创建工作流"));
children.push(bullet("POST /api/workflows/[id]/execute — 执行工作流"));
children.push(bullet("GET /api/tasks — 任务列表"));
children.push(bullet("POST /api/tasks — 创建任务"));
children.push(bullet("POST /api/tasks/[id]/start — 启动任务"));
children.push(bullet("POST /api/tasks/[id]/complete — 完成任务"));
children.push(bullet("POST /api/tasks/analyze — 任务分析"));
children.push(bullet("GET /api/scheduler — 调度器管理"));
children.push(bullet("GET /api/notifications — 通知管理"));

children.push(heading3("4.2.8 营销发布"));
children.push(bullet("GET /api/xiaohongshu/comments — 小红书评论"));
children.push(bullet("POST /api/xiaohongshu/auto-reply — 自动回复"));
children.push(bullet("POST /api/emails/generate-replies — 邮件回复生成"));
children.push(bullet("POST /api/emails/analyze-intent — 邮件意图分析"));
children.push(bullet("POST /api/crawler — 爬虫任务"));
children.push(bullet("POST /api/crawler/batch — 批量爬取"));
children.push(bullet("POST /api/rpa/browser — RPA浏览器自动化"));
children.push(bullet("POST /api/publish/content — 内容发布"));

children.push(heading3("4.2.9 AI音乐生成"));
children.push(bullet("POST /api/music/generate — 生成歌曲"));
children.push(bullet("POST /api/music/analyze — 音乐风格分析"));
children.push(bullet("POST /api/music/voice-clone — 声音克隆"));
children.push(bullet("GET /api/music/presets — 获取风格预设"));

children.push(heading2("4.3 API设计规范"));
children.push(bullet("统一响应格式：{ success: boolean, data: any, message: string }"));
children.push(bullet("认证方式：Bearer Token (JWT)"));
children.push(bullet("限流策略：基于IP和用户的双重限流"));
children.push(bullet("版本管理：URL路径版本控制（预留/api/v1路径）"));
children.push(bullet("错误处理：标准化错误码和错误信息"));
children.push(bullet("请求验证：Zod Schema验证输入参数"));

children.push(new PageBreak());

// ====== 五、数据库设计 ======
children.push(heading1("五、数据库设计"));

children.push(heading2("5.1 数据库选型"));
children.push(para("ZAEP采用SQLite作为主数据库，配合better-sqlite3驱动和Drizzle ORM。选择SQLite的原因："));
children.push(bullet("部署简单：单文件数据库，无需单独的数据库服务"));
children.push(bullet("性能优异：better-sqlite3是同步API，性能远超异步驱动"));
children.push(bullet("零运维：无需DBA维护，自动备份即可"));
children.push(bullet("可扩展：支持 PostgreSQL 迁移，生产环境可无缝升级"));
children.push(bullet("事务支持：完整的ACID事务保证数据一致性"));

children.push(heading2("5.2 核心数据表"));

children.push(heading3("5.2.1 用户与认证"));
children.push(
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [createHeaderCell("表名", 25), createHeaderCell("说明", 45), createHeaderCell("关键字段", 30)],
      }),
      new TableRow({ children: [createCell("users"), createCell("用户表"), createCell("id, name, email, password, role")] }),
      new TableRow({ children: [createCell("accounts"), createCell("第三方账号绑定"), createCell("userId, provider, access_token")] }),
      new TableRow({ children: [createCell("sessions"), createCell("会话表"), createCell("sessionToken, userId, expires")] }),
      new TableRow({ children: [createCell("verification_tokens"), createCell("验证令牌"), createCell("identifier, token, expires")] }),
      new TableRow({ children: [createCell("login_sessions"), createCell("登录会话"), createCell("sessionId, userId, ip, userAgent")] }),
    ],
  })
);

children.push(heading3("5.2.2 智能体与会话"));
children.push(
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [createHeaderCell("表名", 25), createHeaderCell("说明", 45), createHeaderCell("关键字段", 30)],
      }),
      new TableRow({ children: [createCell("agents"), createCell("智能体表"), createCell("id, name, role, systemPrompt, tools")] }),
      new TableRow({ children: [createCell("conversations"), createCell("会话表"), createCell("id, title, agentId, userId")] }),
      new TableRow({ children: [createCell("conversation_sessions"), createCell("会话会话"), createCell("id, conversationId, createdAt")] }),
      new TableRow({ children: [createCell("conversation_boxes"), createCell("对话箱"), createCell("id, name, type, participants")] }),
      new TableRow({ children: [createCell("messages"), createCell("消息表"), createCell("id, conversationId, role, content")] }),
      new TableRow({ children: [createCell("tasks"), createCell("任务表"), createCell("id, title, status, agentId, priority")] }),
      new TableRow({ children: [createCell("task_deliverables"), createCell("任务交付物"), createCell("id, taskId, type, content")] }),
    ],
  })
);

children.push(heading3("5.2.3 知识库"));
children.push(
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [createHeaderCell("表名", 25), createHeaderCell("说明", 45), createHeaderCell("关键字段", 30)],
      }),
      new TableRow({ children: [createCell("knowledge_bases"), createCell("知识库"), createCell("id, name, description, ownerId")] }),
      new TableRow({ children: [createCell("documents"), createCell("文档表"), createCell("id, kbId, title, content, fileUrl")] }),
      new TableRow({ children: [createCell("document_chunks"), createCell("文档分块"), createCell("id, docId, chunkIndex, embedding")] }),
      new TableRow({ children: [createCell("data_sources"), createCell("数据源"), createCell("id, name, type, config")] }),
      new TableRow({ children: [createCell("document_categories"), createCell("文档分类"), createCell("id, name, parentId")] }),
    ],
  })
);

children.push(heading3("5.2.4 外贸业务"));
children.push(
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [createHeaderCell("表名", 25), createHeaderCell("说明", 45), createHeaderCell("关键字段", 30)],
      }),
      new TableRow({ children: [createCell("customers"), createCell("客户表"), createCell("id, name, country, contact, email")] }),
      new TableRow({ children: [createCell("products"), createCell("产品表"), createCell("id, name, sku, price, category")] }),
      new TableRow({ children: [createCell("orders"), createCell("订单表"), createCell("id, orderNo, customerId, total, status")] }),
      new TableRow({ children: [createCell("order_items"), createCell("订单明细"), createCell("id, orderId, productId, quantity, price")] }),
      new TableRow({ children: [createCell("suppliers"), createCell("供应商表"), createCell("id, name, country, contact, rating")] }),
      new TableRow({ children: [createCell("seed_status"), createCell("种子数据状态"), createCell("id, seedName, completed, createdAt")] }),
    ],
  })
);

children.push(heading3("5.2.5 企业管理"));
children.push(
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [createHeaderCell("表名", 25), createHeaderCell("说明", 45), createHeaderCell("关键字段", 30)],
      }),
      new TableRow({ children: [createCell("departments"), createCell("部门表"), createCell("id, name, parentId, managerId")] }),
      new TableRow({ children: [createCell("employees"), createCell("员工表"), createCell("id, name, deptId, position, hireDate")] }),
      new TableRow({ children: [createCell("attendance_records"), createCell("考勤记录"), createCell("id, employeeId, date, checkIn, checkOut")] }),
      new TableRow({ children: [createCell("job_positions"), createCell("职位表"), createCell("id, title, deptId, description")] }),
      new TableRow({ children: [createCell("job_applications"), createCell("应聘记录"), createCell("id, positionId, name, email, resume")] }),
      new TableRow({ children: [createCell("assets"), createCell("资产表"), createCell("id, name, category, status, ownerId")] }),
      new TableRow({ children: [createCell("diligence_reports"), createCell("尽调报告"), createCell("id, enterpriseName, reportData, status")] }),
    ],
  })
);

children.push(heading3("5.2.6 工作流与监控"));
children.push(
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [createHeaderCell("表名", 25), createHeaderCell("说明", 45), createHeaderCell("关键字段", 30)],
      }),
      new TableRow({ children: [createCell("workflows"), createCell("工作流定义"), createCell("id, name, nodes, edges, version")] }),
      new TableRow({ children: [createCell("workflow_executions"), createCell("工作流执行"), createCell("id, workflowId, status, startedAt")] }),
      new TableRow({ children: [createCell("ai_model_call_logs"), createCell("AI调用日志"), createCell("id, model, tokens, cost, timestamp")] }),
      new TableRow({ children: [createCell("audit_logs"), createCell("审计日志"), createCell("id, userId, action, target, ip")] }),
      new TableRow({ children: [createCell("notifications"), createCell("通知表"), createCell("id, userId, title, content, read")] }),
      new TableRow({ children: [createCell("api_execution_logs"), createCell("API执行日志"), createCell("id, agentId, apiName, status")] }),
      new TableRow({ children: [createCell("scheduler_tasks"), createCell("定时任务"), createCell("id, name, cron, lastRun")] }),
    ],
  })
);

children.push(heading2("5.3 数据安全"));
children.push(bullet("密码加密：bcryptjs加盐哈希存储"));
children.push(bullet("敏感数据：AES加密存储敏感字段"));
children.push(bullet("数据备份：自动定时备份SQLite数据库文件"));
children.push(bullet("事务保证：关键操作使用数据库事务确保一致性"));
children.push(bullet("SQL注入防护：Drizzle ORM参数化查询，杜绝SQL注入"));

children.push(new PageBreak());

// ====== 六、安全机制 ======
children.push(heading1("六、安全机制"));

children.push(heading2("6.1 认证与授权"));
children.push(heading3("认证机制"));
children.push(bullet("JWT令牌认证：使用jose库实现，支持Access Token + Refresh Token"));
children.push(bullet("多因素认证：预留TOTP等MFA接口"));
children.push(bullet("会话管理：登录会话追踪，支持强制下线"));
children.push(bullet("密码策略：最小长度、复杂度要求、定期更换提醒"));
children.push(bullet("第三方登录：支持Google、GitHub等OAuth登录（NextAuth）"));

children.push(heading3("授权机制"));
children.push(bullet("RBAC权限模型：角色-权限-用户三级授权"));
children.push(bullet("预置角色：超级管理员、管理员、普通用户、访客"));
children.push(bullet("细粒度权限：菜单权限、按钮权限、数据权限"));
children.push(bullet("租户隔离：多租户架构，数据严格隔离"));

children.push(heading2("6.2 数据安全"));
children.push(bullet("传输加密：全站HTTPS/TLS加密"));
children.push(bullet("存储加密：敏感数据AES-256加密存储"));
children.push(bullet("密码安全：bcryptjs加盐哈希，成本因子10+"));
children.push(bullet("数据脱敏：接口返回敏感字段自动脱敏"));
children.push(bullet("备份策略：每日自动备份，异地容灾"));
children.push(bullet("数据销毁：支持数据彻底删除和不可恢复销毁"));

children.push(heading2("6.3 应用安全"));
children.push(bullet("XSS防护：输入过滤 + 输出转义 + CSP内容安全策略"));
children.push(bullet("CSRF防护：SameSite Cookie + CSRF Token"));
children.push(bullet("SQL注入：Drizzle ORM参数化查询"));
children.push(bullet("文件上传：类型校验、大小限制、病毒扫描接口"));
children.push(bullet("接口限流：基于IP和用户的速率限制（令牌桶算法）"));
children.push(bullet("请求验证：Zod Schema严格验证所有输入参数"));
children.push(bullet("错误处理：统一错误处理，不暴露堆栈信息"));
children.push(bullet("安全头：设置X-Content-Type-Options、X-Frame-Options等安全头"));

children.push(heading2("6.4 审计与合规"));
children.push(bullet("操作审计：所有关键操作记录审计日志（谁、什么时间、做了什么）"));
children.push(bullet("数据访问日志：敏感数据访问记录"));
children.push(bullet("登录日志：登录时间、IP、设备信息记录"));
children.push(bullet("AI调用日志：所有AI模型调用详细记录，Token消耗统计"));
children.push(bullet("日志留存：审计日志至少保留180天"));
children.push(bullet("合规支持：支持等保三级、GDPR、个人信息保护法等合规要求"));

children.push(heading2("6.5 AI安全"));
children.push(bullet("内容安全：输入输出内容安全检测，过滤违规内容"));
children.push(bullet("PII检测：个人身份信息识别和保护"));
children.push(bullet("Prompt注入防护：检测和防御Prompt注入攻击"));
children.push(bullet("数据隔离：用户数据严格隔离，不用于模型训练"));
children.push(bullet("版权检测：AI生成内容的版权风险检测"));
children.push(bullet("滥用防护：异常调用检测和自动限流封禁"));

children.push(new PageBreak());

// ====== 七、测试体系 ======
children.push(heading1("七、测试体系"));

children.push(heading2("7.1 测试架构"));
children.push(para("ZAEP建立了完善的测试体系，覆盖单元测试、集成测试、E2E测试和性能测试四个层级。"));
children.push(
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [createHeaderCell("测试层级", 20), createHeaderCell("工具", 25), createHeaderCell("覆盖范围", 35), createHeaderCell("执行频率", 20)],
      }),
      new TableRow({ children: [createCell("单元测试"), createCell("Vitest"), createCell("工具函数、业务逻辑、组件单元"), createCell("每次提交")] }),
      new TableRow({ children: [createCell("集成测试"), createCell("Vitest + Supertest"), createCell("API接口、数据库操作、服务集成"), createCell("每日构建")] }),
      new TableRow({ children: [createCell("E2E测试"), createCell("Playwright"), createCell("核心业务流程、用户场景"), createCell("版本发布前")] }),
      new TableRow({ children: [createCell("性能测试"), createCell("k6"), createCell("API性能、并发压力、负载测试"), createCell("版本发布前")] }),
      new TableRow({ children: [createCell("安全测试"), createCell("自定义脚本"), createCell("SQL注入、XSS、权限绕过"), createCell("每月")] }),
    ],
  })
);

children.push(heading2("7.2 单元测试"));
children.push(bullet("测试框架：Vitest 2.x，兼容Jest API"));
children.push(bullet("断言库：Vitest内置断言 + @testing-library/jest-dom"));
children.push(bullet("组件测试：@testing-library/react 14.x"));
children.push(bullet("测试环境：jsdom模拟浏览器环境"));
children.push(bullet("Mock支持：完整的Mock和Spy能力"));
children.push(bullet("覆盖统计：内置覆盖率报告，目标80%+"));

children.push(heading2("7.3 E2E测试"));
children.push(bullet("测试框架：Playwright 1.60"));
children.push(bullet("浏览器支持：Chromium、Firefox、WebKit"));
children.push(bullet("测试范围：登录认证、核心业务流程、数据CRUD"));
children.push(bullet("页面模型：Page Object模式，封装页面操作"));
children.push(bullet("截图对比：视觉回归测试支持"));
children.push(bullet("Trace Viewer：完整的测试追踪和回放"));

children.push(heading2("7.4 性能测试"));
children.push(bullet("测试工具：k6负载测试工具"));
children.push(bullet("测试场景：并发用户、峰值流量、稳定性测试"));
children.push(bullet("关键指标：响应时间、吞吐量、错误率、资源使用率"));
children.push(bullet("性能基线：建立性能基线，每次版本对比"));

children.push(heading2("7.5 测试脚本"));
children.push(
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [createHeaderCell("命令", 40), createHeaderCell("说明", 60)],
      }),
      new TableRow({ children: [createCell("pnpm test"), createCell("运行单元测试")] }),
      new TableRow({ children: [createCell("pnpm test:watch"), createCell("监听模式运行单元测试")] }),
      new TableRow({ children: [createCell("pnpm test:coverage"), createCell("运行单元测试并生成覆盖率报告")] }),
      new TableRow({ children: [createCell("pnpm test:e2e"), createCell("运行E2E测试")] }),
      new TableRow({ children: [createCell("pnpm test:all"), createCell("运行所有测试（单元 + E2E）")] }),
      new TableRow({ children: [createCell("pnpm lint"), createCell("代码规范检查")] }),
      new TableRow({ children: [createCell("pnpm ts-check"), createCell("TypeScript类型检查")] }),
      new TableRow({ children: [createCell("pnpm validate:env"), createCell("环境变量验证")] }),
    ],
  })
);

children.push(new PageBreak());

// ====== 八、部署方案 ======
children.push(heading1("八、部署方案"));

children.push(heading2("8.1 部署方式"));
children.push(para("ZAEP支持多种部署方式，适应不同规模企业的需求："));

children.push(heading3("方式一：Docker部署（推荐）"));
children.push(bullet("一键部署：docker-compose up -d"));
children.push(bullet("包含组件：Next.js应用 + SQLite数据库 + Nginx反向代理"));
children.push(bullet("适用场景：中小企业快速部署、测试环境"));
children.push(bullet("配置文件：docker-compose.yml、Dockerfile、.env.docker"));

children.push(heading3("方式二：Vercel部署"));
children.push(bullet("Serverless部署：零运维、自动扩缩容"));
children.push(bullet("持续部署：Git Push自动部署"));
children.push(bullet("适用场景：初创企业、SaaS服务"));
children.push(bullet("配置文件：vercel.json"));

children.push(heading3("方式三：手动部署"));
children.push(bullet("传统部署：PM2进程管理 + Nginx反向代理"));
children.push(bullet("灵活可控：完全控制服务器环境"));
children.push(bullet("适用场景：大型企业私有化部署、定制化需求"));
children.push(bullet("管理工具：ecosystem.config.js（PM2配置）"));

children.push(heading2("8.2 系统要求"));
children.push(
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [createHeaderCell("配置项", 30), createHeaderCell("最低要求", 35), createHeaderCell("推荐配置", 35)],
      }),
      new TableRow({ children: [createCell("CPU"), createCell("2核"), createCell("4核及以上")] }),
      new TableRow({ children: [createCell("内存"), createCell("4GB"), createCell("8GB及以上")] }),
      new TableRow({ children: [createCell("硬盘"), createCell("20GB可用空间"), createCell("50GB SSD及以上")] }),
      new TableRow({ children: [createCell("操作系统"), createCell("Linux / macOS / Windows"), createCell("Linux (Ubuntu 20.04+)")] }),
      new TableRow({ children: [createCell("Node.js"), createCell("24+"), createCell("最新LTS版本")] }),
      new TableRow({ children: [createCell("浏览器支持"), createCell("Chrome 90+ / Firefox 88+ / Safari 14+"), createCell("最新版本浏览器")] }),
    ],
  })
);

children.push(heading2("8.3 高可用架构"));
children.push(para("对于大规模企业部署，推荐以下高可用架构："));
children.push(bullet("负载均衡：Nginx / ALB 多实例负载均衡"));
children.push(bullet("应用集群：多节点Next.js应用集群，无状态设计"));
children.push(bullet("数据库：SQLite可迁移至PostgreSQL主从集群"));
children.push(bullet("缓存层：Redis缓存热点数据和会话"));
children.push(bullet("对象存储：S3兼容存储存放文件和文档"));
children.push(bullet("CDN加速：静态资源CDN分发"));
children.push(bullet("监控告警：Prometheus + Grafana全链路监控"));

children.push(heading2("8.4 备份与恢复"));
children.push(bullet("数据库备份：每日自动备份SQLite文件，保留30天"));
children.push(bullet("文件备份：用户上传文件定期备份到对象存储"));
children.push(bullet("异地容灾：支持跨区域备份和灾难恢复"));
children.push(bullet("备份验证：定期进行备份恢复演练"));
children.push(bullet("备份脚本：scripts/backup.sh 一键备份"));

children.push(new PageBreak());

// ====== 九、性能与监控 ======
children.push(heading1("九、性能与监控"));

children.push(heading2("9.1 性能优化"));
children.push(heading3("前端性能"));
children.push(bullet("代码分割：Next.js自动路由级代码分割"));
children.push(bullet("图片优化：next/image自动优化，支持WebP格式"));
children.push(bullet("字体优化：next/font自动优化字体加载"));
children.push(bullet("预加载：关键资源preload，提升首屏速度"));
children.push(bullet("懒加载：组件和图片懒加载"));
children.push(bullet("CSS优化：Tailwind CSS 4 零运行时，CSS按需生成"));

children.push(heading3("后端性能"));
children.push(bullet("数据库优化：索引优化、查询优化、连接池"));
children.push(bullet("缓存策略：多级缓存（内存缓存 + 语义缓存）"));
children.push(bullet("异步处理：耗时任务异步队列处理"));
children.push(bullet("流式响应：SSE流式输出，减少首字节时间"));
children.push(bullet("better-sqlite3：同步API，性能优于异步驱动"));

children.push(heading2("9.2 监控体系"));
children.push(heading3("应用监控"));
children.push(bullet("Sentry集成：前端和后端错误自动捕获和上报"));
children.push(bullet("错误追踪：完整的错误堆栈和用户上下文"));
children.push(bullet("性能监控：页面加载时间、API响应时间"));
children.push(bullet("用户会话：回放用户操作路径，定位问题"));
children.push(bullet("告警通知：错误率超阈值自动告警"));

children.push(heading3("业务监控"));
children.push(bullet("AI使用监控：模型调用次数、Token消耗、费用统计"));
children.push(bullet("用户活跃度：DAU、MAU、在线用户数"));
children.push(bullet("功能使用率：各模块功能使用频率统计"));
children.push(bullet("业务指标：订单量、客户数、收入等核心指标"));

children.push(heading3("系统监控"));
children.push(bullet("服务器监控：CPU、内存、磁盘、网络"));
children.push(bullet("应用监控：进程状态、内存占用、响应时间"));
children.push(bullet("数据库监控：连接数、慢查询、事务数"));
children.push(bullet("API监控：接口调用量、错误率、平均响应时间"));

children.push(heading2("9.3 遥测系统"));
children.push(bullet("数据采集：自动采集用户行为和性能数据"));
children.push(bullet("数据分析：机器学习分析使用模式，优化产品"));
children.push(bullet("隐私保护：数据匿名化处理，保护用户隐私"));
children.push(bullet("可关闭性：用户可随时关闭遥测数据收集"));

children.push(new PageBreak());

// ====== 十、合规与知识产权 ======
children.push(heading1("十、合规与知识产权"));

children.push(heading2("10.1 软件许可"));
children.push(para("ZAEP采用双重授权（Dual License）模式："));

children.push(heading3("开源版本 — AGPL-3.0"));
children.push(bullet("适用场景：个人学习、研究、非商业用途"));
children.push(bullet("主要条款：修改或衍生作品必须以AGPL-3.0开源"));
children.push(bullet("Network条款：通过网络提供服务也需要开源"));
children.push(bullet("许可证文件：LICENSE"));

children.push(heading3("商业授权"));
children.push(bullet("适用场景：商业用途、闭源项目、SaaS服务"));
children.push(bullet("主要权益：闭源使用、无需开源修改、SaaS服务"));
children.push(bullet("技术支持：专业技术支持和咨询服务"));
children.push(bullet("定制开发：可定制功能开发服务"));
children.push(bullet("许可证文件：COMMERCIAL-LICENSE.md"));
children.push(bullet("联系方式：deyizeavran@gmail.com"));

children.push(heading2("10.2 第三方依赖合规"));
children.push(para("项目使用的主要开源库及其许可证："));
children.push(
  new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [createHeaderCell("依赖库", 35), createHeaderCell("许可证", 25), createHeaderCell("用途", 40)],
      }),
      new TableRow({ children: [createCell("Next.js"), createCell("MIT"), createCell("全栈Web框架")] }),
      new TableRow({ children: [createCell("React"), createCell("MIT"), createCell("UI框架")] }),
      new TableRow({ children: [createCell("TypeScript"), createCell("Apache-2.0"), createCell("类型系统")] }),
      new TableRow({ children: [createCell("Tailwind CSS"), createCell("MIT"), createCell("CSS框架")] }),
      new TableRow({ children: [createCell("Drizzle ORM"), createCell("Apache-2.0"), createCell("数据库ORM")] }),
      new TableRow({ children: [createCell("better-sqlite3"), createCell("MIT"), createCell("SQLite驱动")] }),
      new TableRow({ children: [createCell("NextAuth.js"), createCell("ISC"), createCell("认证库")] }),
      new TableRow({ children: [createCell("jose"), createCell("MIT"), createCell("JWT库")] }),
      new TableRow({ children: [createCell("Three.js"), createCell("MIT"), createCell("3D可视化")] }),
      new TableRow({ children: [createCell("Recharts"), createCell("MIT"), createCell("图表库")] }),
      new TableRow({ children: [createCell("Zod"), createCell("MIT"), createCell("数据验证")] }),
      new TableRow({ children: [createCell("Zustand"), createCell("MIT"), createCell("状态管理")] }),
      new TableRow({ children: [createCell("React Hook Form"), createCell("MIT"), createCell("表单处理")] }),
      new TableRow({ children: [createCell("Sentry"), createCell("MIT"), createCell("错误监控")] }),
      new TableRow({ children: [createCell("bcryptjs"), createCell("MIT"), createCell("密码加密")] }),
      new TableRow({ children: [createCell("Vitest"), createCell("MIT"), createCell("测试框架")] }),
      new TableRow({ children: [createCell("Playwright"), createCell("Apache-2.0"), createCell("E2E测试")] }),
    ],
  })
);

children.push(heading2("10.3 数据合规"));
children.push(bullet("个人信息保护：符合《个人信息保护法》要求"));
children.push(bullet("数据最小化：只收集必要的用户数据"));
children.push(bullet("用户权利：支持数据查询、更正、删除、导出"));
children.push(bullet("隐私政策：完整的隐私政策文档"));
children.push(bullet("用户同意：明确的用户同意机制"));
children.push(bullet("跨境传输：数据本地化存储，不擅自跨境传输"));

children.push(heading2("10.4 知识产权声明"));
children.push(bullet("本软件的所有权利归版权所有人所有"));
children.push(bullet("开源版本受AGPL-3.0许可证约束"));
children.push(bullet("商业版本受商业许可协议约束"));
children.push(bullet("第三方依赖版权归各自权利人所有"));
children.push(bullet("AI生成内容的版权由用户自行承担风险"));
children.push(bullet("内置音乐生成功能的版权检测仅供参考"));

children.push(heading2("10.5 免责声明"));
children.push(para('本软件按"现状"提供，不提供任何明示或暗示的担保，包括但不限于对适销性、特定用途适用性和非侵权性的担保。在任何情况下，作者或版权持有人均不对因使用本软件或与本软件相关的其他行为引起的任何索赔、损害或其他责任承担责任。'));

children.push(new Paragraph({ spacing: { before: 600 } }));
children.push(
  new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "— 文档结束 —", size: 22, color: "A0AEC0" })],
    spacing: { before: 200, after: 200 },
  })
);
children.push(
  new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "智元企业AI中台（ZAEP）项目组", size: 20, color: "A0AEC0" })],
  })
);
children.push(
  new Paragraph({
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: new Date().toISOString().split("T")[0], size: 20, color: "A0AEC0" })],
  })
);

// ====== 生成文档 ======
const doc = new Document({
  creator: "ZAEP Project Team",
  title: "智元企业AI中台（ZAEP）项目总结与技术评估报告",
  description: "用于第三方检测认证的项目总结文档",
  styles: {
    default: {
      document: {
        run: {
          font: "Microsoft YaHei",
        },
      },
    },
  },
  numbering: {
    config: [
      {
        reference: "default",
        levels: [
          { level: 0, format: "bullet", text: "•", alignment: AlignmentType.LEFT },
          { level: 1, format: "bullet", text: "◦", alignment: AlignmentType.LEFT },
        ],
      },
    ],
  },
  sections: [
    {
      properties: {
        page: {
          margin: {
            top: 1440,
            right: 1440,
            bottom: 1440,
            left: 1440,
          },
        },
      },
      children,
    },
  ],
});

const buffer = await Packer.toBuffer(doc);
const outputPath = path.resolve(process.cwd(), "..", "ZAEP项目总结报告_第三方检测.docx");
fs.writeFileSync(outputPath, buffer);

console.log(`✅ 文档生成成功：${outputPath}`);
console.log(`📄 文件大小：${(buffer.length / 1024).toFixed(2)} KB`);
