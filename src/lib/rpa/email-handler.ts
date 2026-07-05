/**
 * 邮件智能处理场景
 *
 * 自动分类邮件、生成回复模板、提取日程信息
 */

// ==================== 类型定义 ====================

/**
 * 邮件优先级
 */
export type EmailPriority = 'urgent' | 'high' | 'normal' | 'low';

/**
 * 邮件分类
 */
export type EmailCategory =
  | 'work-task'      // 工作任务
  | 'meeting-invite' // 会议邀请
  | 'notification'   // 通知公告
  | 'approval'       // 审批请求
  | 'report'         // 报告汇报
  | 'customer'       // 客户邮件
  | 'personal'       // 个人邮件
  | 'spam'           // 垃圾邮件
  | 'newsletter'     // 新闻订阅
  | 'other';         // 其他

/**
 * 邮件信息
 */
export interface EmailInfo {
  /** 邮件 ID */
  id: string;
  /** 发件人 */
  sender: string;
  /** 发件人邮箱 */
  senderEmail: string;
  /** 收件人 */
  recipients: string[];
  /** 主题 */
  subject: string;
  /** 正文 */
  body: string;
  /** 发送时间 */
  sentAt: string;
  /** 是否已读 */
  isRead: boolean;
  /** 附件列表 */
  attachments?: string[];
  /** 是否需要回复 */
  requiresReply?: boolean;
}

/**
 * 邮件分类结果
 */
export interface EmailClassification {
  /** 邮件 ID */
  emailId: string;
  /** 分类 */
  category: EmailCategory;
  /** 优先级 */
  priority: EmailPriority;
  /** 分类依据 */
  rationale: string;
  /** 关键词 */
  keywords: string[];
  /** 建议处理方式 */
  suggestedAction: string;
  /** 建议回复时间 */
  suggestedReplyTime?: string;
}

/**
 * 自动回复模板
 */
export interface AutoReplyTemplate {
  /** 模板 ID */
  id: string;
  /** 模板名称 */
  name: string;
  /** 适用分类 */
  applicableCategories: EmailCategory[];
  /** 适用关键词 */
  applicableKeywords?: string[];
  /** 回复模板内容 */
  template: string;
  /** 是否需要自定义变量 */
  variables?: string[];
  /** 模板描述 */
  description?: string;
}

/**
 * 日程提取结果
 */
export interface ScheduleExtraction {
  /** 邮件 ID */
  emailId: string;
  /** 事件标题 */
  title: string;
  /** 开始时间 */
  startTime: string;
  /** 结束时间 */
  endTime?: string;
  /** 地点 */
  location?: string;
  /** 参与者 */
  participants?: string[];
  /** 描述 */
  description?: string;
  /** 提取置信度 */
  confidence: number;
  /** 是否为线上会议 */
  isOnline?: boolean;
  /** 会议链接 */
  meetingLink?: string;
}

// ==================== 预置回复模板 ====================

const AUTO_REPLY_TEMPLATES: AutoReplyTemplate[] = [
  {
    id: 'acknowledge-task',
    name: '确认收到任务',
    applicableCategories: ['work-task'],
    template: `您好，

已收到您的工作安排/任务分配邮件。我会尽快处理并按时完成。

如有疑问，会及时与您沟通。

此致`,
    description: '确认收到工作任务邮件的回复',
  },
  {
    id: 'accept-meeting',
    name: '接受会议邀请',
    applicableCategories: ['meeting-invite'],
    template: `您好，

感谢邀请，我会准时参加会议。

{{additionalNotes}}

此致`,
    variables: ['additionalNotes'],
    description: '接受会议邀请的回复',
  },
  {
    id: 'decline-meeting',
    name: '婉拒会议邀请',
    applicableCategories: ['meeting-invite'],
    template: `您好，

感谢邀请，但由于{{reason}}，我无法参加此次会议。

请问是否有会议纪要或录音可以后续查看？

此致`,
    variables: ['reason'],
    description: '婉拒会议邀请的回复',
  },
  {
    id: 'approval-approved',
    name: '审批同意',
    applicableCategories: ['approval'],
    template: `您好，

关于您提交的审批申请，经审核后同意批准。

{{approvalNote}}

此致`,
    variables: ['approvalNote'],
    description: '审批同意的回复',
  },
  {
    id: 'approval-pending',
    name: '审批待定',
    applicableCategories: ['approval'],
    template: `您好，

关于您提交的审批申请，我需要进一步了解以下信息：

{{questions}}

请补充后重新提交。

此致`,
    variables: ['questions'],
    description: '审批待定需补充信息的回复',
  },
  {
    id: 'customer-acknowledge',
    name: '客户邮件确认',
    applicableCategories: ['customer'],
    template: `尊敬的{{customerName}}，

感谢您的来信。我们已收到您的反馈/咨询，会在{{replyTime}}内给您回复。

如有紧急需求，请拨打客服热线。

此致`,
    variables: ['customerName', 'replyTime'],
    description: '客户邮件确认回复',
  },
  {
    id: 'general-acknowledge',
    name: '一般确认回复',
    applicableCategories: ['notification', 'report', 'other'],
    template: `您好，

已收到您的邮件，感谢通知。

此致`,
    description: '一般确认回复',
  },
];

// ==================== 分类关键词映射 ====================

const CATEGORY_KEYWORDS: Record<EmailCategory, { zh: string[]; en: string[] }> = {
  'work-task': {
    zh: ['任务', '安排', '工作', '执行', '完成', '截止', '需求', '指派', '部署', '目标', 'OKR'],
    en: ['task', 'assignment', 'work', 'deadline', 'deliverable', 'action', 'execute', 'deploy'],
  },
  'meeting-invite': {
    zh: ['会议', '邀请', '讨论', '参会', '线上会议', '线下', '面谈', '沟通', '周会', '月会'],
    en: ['meeting', 'invite', 'discussion', 'conference', 'call', 'sync', 'catch up', 'weekly', 'monthly'],
  },
  'notification': {
    zh: ['通知', '公告', '提醒', '告知', '发布', '变更', '更新', '维护', '停机', '升级'],
    en: ['notice', 'announcement', 'reminder', 'notification', 'update', 'maintenance', 'upgrade'],
  },
  'approval': {
    zh: ['审批', '申请', '批准', '审核', '许可', '同意', '签核', '流程', '报销', '采购'],
    en: ['approval', 'approve', 'request', 'review', 'permit', 'sign', 'expense', 'purchase'],
  },
  'report': {
    zh: ['报告', '汇报', '总结', '分析', '数据', '月报', '周报', '年报', '季度'],
    en: ['report', 'summary', 'analysis', 'data', 'monthly', 'weekly', 'annual', 'quarterly'],
  },
  'customer': {
    zh: ['客户', '投诉', '反馈', '咨询', '售后', '服务', '问题', '订单', '退款'],
    en: ['customer', 'complaint', 'feedback', 'inquiry', 'support', 'issue', 'order', 'refund'],
  },
  'personal': {
    zh: ['问候', '祝福', '节日', '生日', '聚餐', '活动', '邀请参加'],
    en: ['greeting', 'happy', 'birthday', 'dinner', 'event', 'invitation'],
  },
  'spam': {
    zh: ['优惠', '折扣', '免费', '促销', '广告', '中奖', '限时', '领取'],
    en: ['offer', 'discount', 'free', 'promo', 'ad', 'win', 'claim', 'limited'],
  },
  'newsletter': {
    zh: ['周刊', '日报', '推送', '订阅', '资讯', '快讯', '精选'],
    en: ['newsletter', 'digest', 'weekly', 'daily', 'subscribe', 'news'],
  },
  'other': {
    zh: [],
    en: [],
  },
};

const PRIORITY_KEYWORDS: Record<EmailPriority, { zh: string[]; en: string[] }> = {
  urgent: {
    zh: ['紧急', '立即', '马上', '十万火急', '特急', 'ASAP', '务必', '截止今天'],
    en: ['urgent', 'immediately', 'ASAP', 'critical', 'emergency', 'deadline today'],
  },
  high: {
    zh: ['重要', '尽快', '优先', '关注', '需要回复', '高优'],
    en: ['important', 'priority', 'high', 'attention', 'reply needed', 'urgent'],
  },
  normal: {
    zh: [],
    en: [],
  },
  low: {
    zh: ['仅供参考', 'FYI', '参考', '闲聊', '分享', '推荐'],
    en: ['FYI', 'for reference', 'sharing', 'recommendation', 'casual'],
  },
};

// ==================== 邮件智能处理 ====================

/**
 * 获取邮件处理器实例
 */
export function getEmailHandler() {
  return {
    // ==================== 邮件分类 ====================

    /**
     * 自动分类邮件
     */
    classifyEmail(email: EmailInfo): EmailClassification {
      const categoryResult = this.detectCategory(email);
      const priorityResult = this.detectPriority(email);
      const suggestedAction = this.getSuggestedAction(categoryResult.category, priorityResult.priority);
      const suggestedReplyTime = this.getSuggestedReplyTime(priorityResult.priority, categoryResult.category);

      return {
        emailId: email.id,
        category: categoryResult.category,
        priority: priorityResult.priority,
        rationale: `${categoryResult.rationale}; ${priorityResult.rationale}`,
        keywords: [...categoryResult.keywords, ...priorityResult.keywords],
        suggestedAction,
        suggestedReplyTime,
      };
    },

    /**
     * 批量分类邮件
     */
    classifyEmails(emails: EmailInfo[]): EmailClassification[] {
      return emails.map(email => this.classifyEmail(email));
    },

    /**
     * 检测邮件分类
     */
    detectCategory(email: EmailInfo): { category: EmailCategory; rationale: string; keywords: string[] } {
      const combinedText = `${email.subject} ${email.body}`.toLowerCase();
      const matchedCategories: { category: EmailCategory; score: number; keywords: string[] }[] = [];

      for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
        const allKeywords = [...keywords.zh, ...keywords.en];
        const matchedKeywords = allKeywords.filter(kw => combinedText.includes(kw.toLowerCase()));

        if (matchedKeywords.length > 0) {
          matchedCategories.push({
            category: category as EmailCategory,
            score: matchedKeywords.length,
            keywords: matchedKeywords,
          });
        }
      }

      // 按匹配分数排序
      matchedCategories.sort((a, b) => b.score - a.score);

      if (matchedCategories.length > 0) {
        const best = matchedCategories[0];
        return {
          category: best.category,
          rationale: `匹配关键词 ${best.keywords.join('、')}`,
          keywords: best.keywords,
        };
      }

      // 基于发件人的默认分类
      const senderDomain = email.senderEmail.split('@')[1];
      if (senderDomain && ['marketing', 'promo', 'ads'].some(k => senderDomain.includes(k))) {
        return { category: 'spam', rationale: '发件人域名暗示营销邮件', keywords: [] };
      }

      // 基于邮件特征
      if (email.subject.toLowerCase().includes('re:') || email.subject.toLowerCase().includes('回复:')) {
        return { category: 'other', rationale: '回复邮件，需人工分类', keywords: [] };
      }

      if (email.requiresReply) {
        return { category: 'work-task', rationale: '标记需要回复', keywords: ['需要回复'] };
      }

      return { category: 'other', rationale: '无法自动分类', keywords: [] };
    },

    /**
     * 检测邮件优先级
     */
    detectPriority(email: EmailInfo): { priority: EmailPriority; rationale: string; keywords: string[] } {
      const combinedText = `${email.subject} ${email.body}`.toLowerCase();

      // 检查高优先级关键词
      for (const [priority, keywords] of Object.entries(PRIORITY_KEYWORDS)) {
        const allKeywords = [...keywords.zh, ...keywords.en];
        const matchedKeywords = allKeywords.filter(kw => combinedText.includes(kw.toLowerCase()));

        if (matchedKeywords.length > 0) {
          return {
            priority: priority as EmailPriority,
            rationale: `匹配优先级关键词 ${matchedKeywords.join('、')}`,
            keywords: matchedKeywords,
          };
        }
      }

      // 基于需要回复标记
      if (email.requiresReply) {
        return { priority: 'high', rationale: '标记需要回复', keywords: ['需要回复'] };
      }

      // 基于发件人
      const importantSenders = ['ceo', 'cto', 'cmo', 'cfo', 'coo', 'vp', 'director', 'manager'];
      if (importantSenders.some(s => email.senderEmail.toLowerCase().includes(s))) {
        return { priority: 'high', rationale: '来自管理层发件人', keywords: [] };
      }

      return { priority: 'normal', rationale: '无优先级标记', keywords: [] };
    },

    // ==================== 自动回复 ====================

    /**
     * 获取适合的回复模板
     */
    getReplyTemplate(classification: EmailClassification): AutoReplyTemplate | null {
      // 查找适用的模板
      const applicableTemplates = AUTO_REPLY_TEMPLATES.filter(template =>
        template.applicableCategories.includes(classification.category)
      );

      // 如果有关键词匹配的模板，优先选择
      if (classification.keywords.length > 0) {
        const keywordMatch = applicableTemplates.find(template =>
          template.applicableKeywords?.some(kw =>
            classification.keywords.includes(kw)
          )
        );
        if (keywordMatch) return keywordMatch;
      }

      // 返回第一个适用的模板
      return applicableTemplates.length > 0 ? applicableTemplates[0] : null;
    },

    /**
     * 生成自动回复内容
     */
    generateAutoReply(email: EmailInfo, classification: EmailClassification, customVariables?: Record<string, string>): string {
      const template = this.getReplyTemplate(classification);

      if (!template) {
        return `您好，

已收到您的邮件（主题：${email.subject}），会尽快处理。

此致`;
      }

      let content = template.template;

      // 替换变量
      if (template.variables) {
        for (const variable of template.variables) {
          const value = customVariables?.[variable] || this.getDefaultVariableValue(variable, email);
          content = content.replace(new RegExp(`\\{\\{${variable}\\}\\}`, 'g'), value);
        }
      }

      return content;
    },

    /**
     * 获取默认变量值
     */
    getDefaultVariableValue(variable: string, email: EmailInfo): string {
      switch (variable) {
        case 'customerName':
          return email.sender || email.senderEmail.split('@')[0];
        case 'replyTime':
          return '24小时';
        case 'reason':
          return '时间冲突';
        case 'additionalNotes':
          return '';
        case 'approvalNote':
          return '';
        case 'questions':
          return '1. 请补充具体需求描述\n2. 请提供相关数据支持';
        default:
          return '';
      }
    },

    /**
     * 获取所有回复模板
     */
    getAllTemplates(): AutoReplyTemplate[] {
      return [...AUTO_REPLY_TEMPLATES];
    },

    // ==================== 日程提取 ====================

    /**
     * 从邮件中提取日程信息
     */
    extractSchedule(email: EmailInfo): ScheduleExtraction | null {
      const combinedText = `${email.subject} ${email.body}`;

      // 检测会议关键词
      const meetingKeywords = ['会议', '讨论', '面谈', '沟通', 'meeting', 'discussion', 'call', 'sync'];
      const hasMeetingKeywords = meetingKeywords.some(kw =>
        combinedText.toLowerCase().includes(kw.toLowerCase())
      );

      if (!hasMeetingKeywords) {
        return null;
      }

      // 提取时间信息
      const timeInfo = this.extractTimeInfo(combinedText);

      // 提取地点信息
      const locationInfo = this.extractLocationInfo(combinedText);

      // 提取参与者
      const participants = this.extractParticipants(combinedText);

      // 提取会议链接
      const meetingLink = this.extractMeetingLink(combinedText);

      // 提取标题
      const title = this.extractMeetingTitle(email.subject, combinedText);

      return {
        emailId: email.id,
        title,
        startTime: timeInfo.startTime || email.sentAt,
        endTime: timeInfo.endTime ?? undefined,
        location: locationInfo ?? undefined,
        participants,
        description: email.body.substring(0, 200),
        confidence: timeInfo.confidence,
        isOnline: meetingLink ? true : locationInfo?.includes('线上') || locationInfo?.includes('在线'),
        meetingLink: meetingLink ?? undefined,
      };
    },

    /**
     * 从邮件列表中提取所有日程
     */
    extractSchedules(emails: EmailInfo[]): ScheduleExtraction[] {
      return emails
        .map(email => this.extractSchedule(email))
        .filter((result): result is ScheduleExtraction => result !== null && result.confidence > 0.3);
    },

    /**
     * 提取时间信息
     */
    extractTimeInfo(text: string): { startTime: string | null; endTime: string | null; confidence: number } {
      // 匹配中文日期时间格式
      const chineseDatePattern = /(\d{4})年(\d{1,2})月(\d{1,2})日[（\(]?[周星期][一二三四五六日天][）\)]?\s*(\d{1,2})?[点时:]?(\d{1,2})?[分]?/g;
      // 匹配数字日期格式
      const numericDatePattern = /(\d{4})[-/](\d{1,2})[-/](\d{1,2})\s*(\d{1,2})?[:(]?(\d{1,2})?[)]?/g;
      // 匹配英文日期格式
      const englishDatePattern = /(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s*(\w+ \d{1,2}),?\s*(\d{4})?\s*(\d{1,2})?[:(]?(\d{1,2})?[)]?/gi;

      let startTime: string | null = null;
      let endTime: string | null = null;
      let confidence = 0;

      // 中文格式匹配
      const chineseMatches = [...text.matchAll(chineseDatePattern)];
      if (chineseMatches.length > 0) {
        const m = chineseMatches[0];
        const year = m[1];
        const month = m[2].padStart(2, '0');
        const day = m[3].padStart(2, '0');
        const hour = (m[4] || '10').padStart(2, '0');
        const minute = (m[5] || '00').padStart(2, '0');
        startTime = `${year}-${month}-${day}T${hour}:${minute}:00`;
        confidence = 0.7;

        if (chineseMatches.length > 1) {
          const m2 = chineseMatches[1];
          const hour2 = (m2[4] || '').padStart(2, '0');
          const minute2 = (m2[5] || '').padStart(2, '0');
          if (hour2) {
            endTime = `${year}-${month}-${day}T${hour2}:${minute2}:00`;
          }
        }
      }

      // 数字格式匹配
      if (!startTime) {
        const numericMatches = [...text.matchAll(numericDatePattern)];
        if (numericMatches.length > 0) {
          const m = numericMatches[0];
          const year = m[1];
          const month = m[2].padStart(2, '0');
          const day = m[3].padStart(2, '0');
          const hour = (m[4] || '10').padStart(2, '0');
          const minute = (m[5] || '00').padStart(2, '0');
          startTime = `${year}-${month}-${day}T${hour}:${minute}:00`;
          confidence = 0.6;
        }
      }

      // 检查是否有"至"/"到"表示时间范围
      const rangePattern = /(\d{1,2})[点时](\d{1,2})?[分]?\s*(至|到|[-–—])\s*(\d{1,2})[点时](\d{1,2})?[分]?/;
      const rangeMatch = text.match(rangePattern);
      if (rangeMatch && startTime) {
        const endHour = rangeMatch[4].padStart(2, '0');
        const endMinute = (rangeMatch[5] || '00').padStart(2, '0');
        const datePart = startTime.substring(0, 10);
        endTime = `${datePart}T${endHour}:${endMinute}:00`;
        confidence = Math.min(confidence + 0.1, 1.0);
      }

      return { startTime, endTime, confidence };
    },

    /**
     * 提取地点信息
     */
    extractLocationInfo(text: string): string | null {
      // 匹配会议室
      const meetingRoomPattern = /会议室[：:]\s*([^\n,，。.]+)/;
      const roomMatch = text.match(meetingRoomPattern);
      if (roomMatch) return roomMatch[1].trim();

      // 匹配地点
      const locationPattern = /地点[：:]\s*([^\n,，。.]+)/;
      const locMatch = text.match(locationPattern);
      if (locMatch) return locMatch[1].trim();

      // 匹配线上标识
      const onlinePattern = /线上|在线|Zoom|腾讯会议|飞书会议|Teams|Google Meet|Webex/i;
      const onlineMatch = text.match(onlinePattern);
      if (onlineMatch) return `线上会议（${onlineMatch[0]}）`;

      return null;
    },

    /**
     * 提取参与者
     */
    extractParticipants(text: string): string[] {
      const participants: string[] = [];

      // 匹配参与者列表
      const participantPattern = /参与人[：:]\s*([^\n]+)/;
      const pMatch = text.match(participantPattern);
      if (pMatch) {
        const names = pMatch[1].split(/[,\s、;，]/).filter(n => n.trim().length > 1);
        participants.push(...names.map(n => n.trim()));
      }

      // 匹配 @ 人名
      const atPattern = /@([\u4e00-\u9fa5]{2,4})/g;
      const atMatches = [...text.matchAll(atPattern)];
      participants.push(...atMatches.map(m => m[1]));

      return [...new Set(participants)];
    },

    /**
     * 提取会议链接
     */
    extractMeetingLink(text: string): string | null {
      const linkPatterns = [
        /https?:\/\/zoom\.us\/[^\s]+/,
        /https?:\/\/meeting\.qq\.com\/[^\s]+/,
        /https?:\/\/vc\.feishu\.cn\/[^\s]+/,
        /https?:\/\/teams\.microsoft\.com\/[^\s]+/,
        /https?:\/\/meet\.google\.com\/[^\s]+/,
        /https?:\/\/webex\.com\/[^\s]+/,
      ];

      for (const pattern of linkPatterns) {
        const match = text.match(pattern);
        if (match) return match[0];
      }

      return null;
    },

    /**
     * 提取会议标题
     */
    extractMeetingTitle(subject: string, body: string): string {
      // 从主题中提取
      const cleanedSubject = subject
        .replace(/^[\[\(【](会议|讨论|沟通)[\]\)】][:：]\s*/i, '')
        .replace(/^Re:\s*/i, '')
        .trim();

      if (cleanedSubject.length > 0 && cleanedSubject.length < 100) {
        return cleanedSubject;
      }

      // 从正文中提取
      const titlePattern = /会议主题[：:]\s*([^\n]+)/;
      const titleMatch = body.match(titlePattern);
      if (titleMatch) return titleMatch[1].trim();

      return '未命名会议';
    },

    // ==================== 建议处理方式 ====================

    /**
     * 获取建议处理方式
     */
    getSuggestedAction(category: EmailCategory, priority: EmailPriority): string {
      const actionMap: Record<EmailCategory, Record<EmailPriority, string>> = {
        'work-task': {
          urgent: '立即处理并回复确认',
          high: '优先处理，当日回复',
          normal: '列入待办清单，2日内回复',
          low: '列入待办清单，按优先级处理',
        },
        'meeting-invite': {
          urgent: '立即确认是否参会',
          high: '尽快确认是否参会',
          normal: '当日确认是否参会',
          low: '有空则参加',
        },
        'notification': {
          urgent: '立即阅读',
          high: '当日阅读',
          normal: '有空时阅读',
          low: '可忽略',
        },
        'approval': {
          urgent: '立即审批',
          high: '当日审批',
          normal: '2日内审批',
          low: '有空时审批',
        },
        'report': {
          urgent: '立即阅读并反馈',
          high: '当日阅读',
          normal: '有空时阅读',
          low: '可归档',
        },
        'customer': {
          urgent: '立即回复并处理',
          high: '2小时内回复',
          normal: '当日回复',
          low: '有空时回复',
        },
        'personal': {
          urgent: '立即回复',
          high: '当日回复',
          normal: '有空时回复',
          low: '可忽略',
        },
        'spam': {
          urgent: '移至垃圾箱',
          high: '移至垃圾箱',
          normal: '移至垃圾箱',
          low: '移至垃圾箱',
        },
        'newsletter': {
          urgent: '有空时阅读',
          high: '有空时阅读',
          normal: '有空时阅读',
          low: '可归档或忽略',
        },
        'other': {
          urgent: '立即处理',
          high: '当日处理',
          normal: '有空时处理',
          low: '可忽略',
        },
      };

      return actionMap[category]?.[priority] || '有空时处理';
    },

    /**
     * 获取建议回复时间
     */
    getSuggestedReplyTime(priority: EmailPriority, category: EmailCategory): string {
      if (category === 'spam') return '不需要回复';

      const timeMap: Record<EmailPriority, string> = {
        urgent: '1小时内',
        high: '4小时内',
        normal: '24小时内',
        low: '有空时',
      };

      return timeMap[priority];
    },

    /**
     * 获取邮件处理摘要
     */
    getEmailDigest(classifications: EmailClassification[]): string {
      const lines: string[] = [];

      const urgentCount = classifications.filter(c => c.priority === 'urgent').length;
      const highCount = classifications.filter(c => c.priority === 'high').length;
      const needsReply = classifications.filter(c =>
        ['work-task', 'approval', 'customer'].includes(c.category) && c.priority !== 'low'
      ).length;

      lines.push(`📧 邓件摘要`);
      lines.push(`- 总邮件数：${classifications.length}`);
      lines.push(`- 紧急邮件：${urgentCount} 🚨`);
      lines.push(`- 高优先级：${highCount} ⚠️`);
      lines.push(`- 需回复邮件：${needsReply}`);

      // 分类统计
      const categoryCount: Record<string, number> = {};
      for (const c of classifications) {
        categoryCount[c.category] = (categoryCount[c.category] || 0) + 1;
      }

      lines.push(``);
      lines.push(`分类统计：`);
      for (const [category, count] of Object.entries(categoryCount).sort((a, b) => b[1] - a[1])) {
        lines.push(`- ${category}: ${count}`);
      }

      // 紧急邮件列表
      const urgentEmails = classifications.filter(c => c.priority === 'urgent');
      if (urgentEmails.length > 0) {
        lines.push(``);
        lines.push(`⚠️ 紧急邮件：`);
        for (const e of urgentEmails) {
          lines.push(`- ${e.emailId} (${e.category}): ${e.suggestedAction}`);
        }
      }

      return lines.join('\n');
    },
  };
}

export default {
  getEmailHandler,
};
