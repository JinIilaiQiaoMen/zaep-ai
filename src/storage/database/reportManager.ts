export type ReportFrequency = 'daily' | 'weekly' | 'monthly';

export interface Report {
  id: string;
  name: string;
  type: 'business_plan' | 'sales_analysis' | 'customer_analysis' | 'inventory_report';
  status: 'generated' | 'generating' | 'failed';
  generatedAt: string;
  data: ReportData;
  filePath?: string;
}

export interface ReportData {
  title?: string;
  summary?: Record<string, any>;
  tables?: Array<{
    name: string;
    headers: string[];
    data: any[][];
  }>;
  charts?: Array<{
    name: string;
    description: string;
    data: any[];
  }>;
  businessPlan?: BusinessPlanData;
}

export interface BusinessPlanData {
  timeframe: 'quarterly' | 'yearly';
  executiveSummary: string;
  keyObjectives: string[];
  actionPlan: ActionItem[];
  riskAnalysis: RiskItem[];
  resourceRequirements: ResourceItem;
  expectedOutcomes: OutcomeItem;
}

export interface ActionItem {
  id: string;
  title: string;
  description: string;
  priority: 'high' | 'medium' | 'low';
  responsible: string;
  deadline: string;
}

export interface RiskItem {
  id: string;
  risk: string;
  probability: 'high' | 'medium' | 'low';
  impact: 'high' | 'medium' | 'low';
  mitigation: string;
}

export interface ResourceItem {
  budget: string;
  personnel: string[];
  technology: string[];
}

export interface OutcomeItem {
  revenueTarget: string;
  customerGrowth: string;
  marketShare: string;
  efficiencyImprovement: string;
}

export interface ReportSettings {
  frequency: ReportFrequency;
  lastGeneratedAt: string;
  nextScheduledAt: string;
}

class ReportManager {
  private reports: Report[] = [];
  private settings: ReportSettings = {
    frequency: 'weekly',
    lastGeneratedAt: '',
    nextScheduledAt: this.calculateNextScheduledDate('weekly')
  };

  private generateId(): string {
    return `RPT-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
  }

  private calculateNextScheduledDate(frequency: ReportFrequency): string {
    const now = new Date();
    let nextDate = new Date(now);
    
    switch (frequency) {
      case 'daily':
        nextDate.setDate(nextDate.getDate() + 1);
        nextDate.setHours(8, 0, 0, 0);
        break;
      case 'weekly':
        nextDate.setDate(nextDate.getDate() + (7 - nextDate.getDay() + 1) % 7 || 7);
        nextDate.setHours(8, 0, 0, 0);
        break;
      case 'monthly':
        nextDate.setMonth(nextDate.getMonth() + 1);
        nextDate.setDate(1);
        nextDate.setHours(8, 0, 0, 0);
        break;
    }
    
    return nextDate.toISOString();
  }

  async generateBusinessPlan(timeframe: 'quarterly' | 'yearly'): Promise<ReportData> {
    const quarterLabels = ['Q1', 'Q2', 'Q3', 'Q4'];
    const currentQuarter = quarterLabels[Math.floor(new Date().getMonth() / 3)];
    const currentYear = new Date().getFullYear();

    return {
      title: timeframe === 'quarterly' 
        ? `${currentYear}年${currentQuarter}业务规划报告`
        : `${currentYear}年度业务规划报告`,
      summary: {
        "报告类型": timeframe === 'quarterly' ? '季度业务规划' : '年度业务规划',
        "生成时间": new Date().toLocaleString('zh-CN'),
        "规划周期": timeframe === 'quarterly' ? '3个月' : '12个月',
        "目标营收增长率": timeframe === 'quarterly' ? '15%' : '60%',
        "目标客户增长": timeframe === 'quarterly' ? '20家' : '80家'
      },
      tables: [
        {
          name: "核心指标目标",
          headers: ["指标", "当前值", "目标值", "增长率"],
          data: [
            ["总营收", "¥1,250万", timeframe === 'quarterly' ? "¥1,438万" : "¥2,000万", timeframe === 'quarterly' ? "15%" : "60%"],
            ["订单数量", "856单", timeframe === 'quarterly' ? "984单" : "1,370单", timeframe === 'quarterly' ? "15%" : "60%"],
            ["客户数量", "128家", timeframe === 'quarterly' ? "147家" : "205家", timeframe === 'quarterly' ? "15%" : "60%"],
            ["平均订单金额", "¥14,600", "¥15,500", "6%"]
          ]
        },
        {
          name: "区域销售目标",
          headers: ["区域", "当前营收", "目标营收", "增长"],
          data: [
            ["华东区域", "¥420万", "¥483万", "15%"],
            ["华南区域", "¥380万", "¥437万", "15%"],
            ["华北区域", "¥280万", "¥322万", "15%"],
            ["西部区域", "¥170万", "¥196万", "15%"]
          ]
        }
      ],
      businessPlan: {
        timeframe,
        executiveSummary: `基于当前业务数据分析，${timeframe === 'quarterly' ? '本季度' : '本年度'}业务规划重点聚焦于营收增长、客户拓展和运营效率提升。通过优化产品结构、拓展新市场渠道、提升客户服务质量等措施，实现${timeframe === 'quarterly' ? '15%' : '60%'}的营收增长目标。`,
        keyObjectives: [
          "实现营收增长目标",
          "拓展核心客户群体",
          "优化产品销售结构",
          "提升运营效率"
        ],
        actionPlan: [
          {
            id: 'AP-001',
            title: '新产品线推广',
            description: '推出针对高端客户的定制化产品方案，提升产品附加值',
            priority: 'high',
            responsible: '销售部门',
            deadline: timeframe === 'quarterly' ? `${currentYear}-${String((Math.floor(new Date().getMonth() / 3) + 1) * 3).padStart(2, '0')}-01` : `${currentYear}-12-31`
          },
          {
            id: 'AP-002',
            title: '新市场开拓',
            description: '重点拓展东南亚和中东市场，建立本地化销售网络',
            priority: 'high',
            responsible: '国际业务部',
            deadline: timeframe === 'quarterly' ? `${currentYear}-${String((Math.floor(new Date().getMonth() / 3) + 1) * 3).padStart(2, '0')}-15` : `${currentYear}-06-30`
          },
          {
            id: 'AP-003',
            title: '客户服务升级',
            description: '建立客户服务响应机制，提升客户满意度和忠诚度',
            priority: 'medium',
            responsible: '客服部门',
            deadline: timeframe === 'quarterly' ? `${currentYear}-${String((Math.floor(new Date().getMonth() / 3) + 1) * 3).padStart(2, '0')}-20` : `${currentYear}-09-30`
          },
          {
            id: 'AP-004',
            title: '供应链优化',
            description: '优化供应链流程，降低成本，提高交付效率',
            priority: 'medium',
            responsible: '运营部门',
            deadline: timeframe === 'quarterly' ? `${currentYear}-${String((Math.floor(new Date().getMonth() / 3) + 1) * 3).padStart(2, '0')}-25` : `${currentYear}-12-31`
          }
        ],
        riskAnalysis: [
          {
            id: 'RK-001',
            risk: '国际贸易政策变化影响出口业务',
            probability: 'medium',
            impact: 'high',
            mitigation: '密切关注政策变化，提前制定应对方案，多元化市场布局'
          },
          {
            id: 'RK-002',
            risk: '原材料价格波动影响成本',
            probability: 'high',
            impact: 'medium',
            mitigation: '建立原材料价格预警机制，与供应商签订长期合作协议'
          },
          {
            id: 'RK-003',
            risk: '汇率波动影响利润',
            probability: 'high',
            impact: 'medium',
            mitigation: '采用外汇套期保值策略，降低汇率风险'
          }
        ],
        resourceRequirements: {
          budget: timeframe === 'quarterly' ? '¥500万' : '¥2,000万',
          personnel: ['销售经理 2名', '市场专员 3名', '客服代表 5名', '供应链专员 2名'],
          technology: ['CRM系统升级', '数据分析平台', '自动化办公系统']
        },
        expectedOutcomes: {
          revenueTarget: timeframe === 'quarterly' ? '¥1,438万' : '¥2,000万',
          customerGrowth: timeframe === 'quarterly' ? '+20家' : '+80家',
          marketShare: timeframe === 'quarterly' ? '提升2%' : '提升8%',
          efficiencyImprovement: timeframe === 'quarterly' ? '10%' : '30%'
        }
      }
    };
  }

  async generateSalesReport(): Promise<ReportData> {
    return {
      title: '销售数据分析报告',
      summary: {
        "报告类型": '销售分析',
        "生成时间": new Date().toLocaleString('zh-CN'),
        "分析周期": '本月',
        "数据来源": '业务数据库'
      },
      tables: [
        {
          name: "销售概览",
          headers: ["指标", "数值", "同比", "环比"],
          data: [
            ["总销售额", "¥1,250万", "+12.5%", "+8.3%"],
            ["订单数量", "856单", "+15.2%", "+6.8%"],
            ["客户数量", "128家", "+8.5%", "+3.2%"],
            ["平均客单价", "¥14,600", "+5.3%", "+2.1%"]
          ]
        },
        {
          name: "产品销售排行",
          headers: ["排名", "产品名称", "销售额", "占比", "同比增长"],
          data: [
            ["1", "智能终端设备", "¥380万", "30.4%", "+18.2%"],
            ["2", "工业控制系统", "¥320万", "25.6%", "+12.5%"],
            ["3", "传感器组件", "¥260万", "20.8%", "+8.3%"],
            ["4", "通信模块", "¥180万", "14.4%", "+5.6%"],
            ["5", "其他配件", "¥110万", "8.8%", "+3.2%"]
          ]
        },
        {
          name: "区域销售分布",
          headers: ["区域", "销售额", "占比", "同比"],
          data: [
            ["华东", "¥420万", "33.6%", "+15.2%"],
            ["华南", "¥380万", "30.4%", "+12.8%"],
            ["华北", "¥280万", "22.4%", "+8.5%"],
            ["西部", "¥170万", "13.6%", "+5.2%"]
          ]
        }
      ]
    };
  }

  async generateCustomerReport(): Promise<ReportData> {
    return {
      title: '客户分析报告',
      summary: {
        "报告类型": '客户分析',
        "生成时间": new Date().toLocaleString('zh-CN'),
        "分析周期": '本月',
        "活跃客户数": '128家'
      },
      tables: [
        {
          name: "客户类型分布",
          headers: ["类型", "数量", "占比", "贡献营收"],
          data: [
            ["大型企业", "28家", "21.9%", "¥680万"],
            ["中型企业", "45家", "35.2%", "¥380万"],
            ["小型企业", "55家", "42.9%", "¥190万"]
          ]
        },
        {
          name: "客户行业分布",
          headers: ["行业", "客户数", "销售额", "占比"],
          data: [
            ["制造业", "45家", "¥480万", "38.4%"],
            ["科技", "32家", "¥320万", "25.6%"],
            ["贸易", "28家", "¥260万", "20.8%"],
            ["其他", "23家", "¥190万", "15.2%"]
          ]
        },
        {
          name: "客户忠诚度分析",
          headers: ["等级", "标准", "客户数", "复购率"],
          data: [
            ["VIP", "年采购>¥100万", "15家", "98%"],
            ["核心", "年采购¥50-100万", "35家", "92%"],
            ["普通", "年采购¥10-50万", "52家", "78%"],
            ["新客户", "年采购<¥10万", "26家", "65%"]
          ]
        }
      ]
    };
  }

  async generateReport(type: Report['type']): Promise<Report> {
    let reportData: ReportData;
    
    switch (type) {
      case 'business_plan':
        reportData = await this.generateBusinessPlan('quarterly');
        break;
      case 'sales_analysis':
        reportData = await this.generateSalesReport();
        break;
      case 'customer_analysis':
        reportData = await this.generateCustomerReport();
        break;
      case 'inventory_report':
        reportData = {
          title: '库存报告',
          summary: {
            "报告类型": '库存分析',
            "生成时间": new Date().toLocaleString('zh-CN'),
            "总库存价值": "¥850万"
          },
          tables: [
            {
              name: "库存状态",
              headers: ["产品", "库存数量", "价值", "周转天数", "状态"],
              data: [
                ["智能终端设备", "256台", "¥180万", "35天", "正常"],
                ["工业控制系统", "128套", "¥240万", "45天", "预警"],
                ["传感器组件", "512个", "¥128万", "28天", "正常"],
                ["通信模块", "384个", "¥96万", "22天", "正常"]
              ]
            }
          ]
        };
        break;
      default:
        reportData = await this.generateSalesReport();
    }

    const report: Report = {
      id: this.generateId(),
      name: reportData.title || `${type}_report`,
      type,
      status: 'generated',
      generatedAt: new Date().toISOString(),
      data: reportData
    };

    this.reports.unshift(report);
    
    if (this.reports.length > 50) {
      this.reports = this.reports.slice(0, 50);
    }

    return report;
  }

  async getReports(page: number = 1, pageSize: number = 10): Promise<{ reports: Report[]; total: number }> {
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    return {
      reports: this.reports.slice(start, end),
      total: this.reports.length
    };
  }

  async getReportById(id: string): Promise<Report | undefined> {
    return this.reports.find(r => r.id === id);
  }

  async deleteReport(id: string): Promise<boolean> {
    const index = this.reports.findIndex(r => r.id === id);
    if (index !== -1) {
      this.reports.splice(index, 1);
      return true;
    }
    return false;
  }

  async updateSettings(settings: Partial<ReportSettings>): Promise<ReportSettings> {
    if (settings.frequency !== undefined) {
      this.settings.frequency = settings.frequency;
      this.settings.nextScheduledAt = this.calculateNextScheduledDate(settings.frequency);
    }
    if (settings.lastGeneratedAt !== undefined) {
      this.settings.lastGeneratedAt = settings.lastGeneratedAt;
    }
    return this.settings;
  }

  async getSettings(): Promise<ReportSettings> {
    return this.settings;
  }

  async generateScheduledReport(): Promise<Report | null> {
    const now = new Date();
    const nextScheduled = new Date(this.settings.nextScheduledAt);
    
    if (now >= nextScheduled) {
      const report = await this.generateReport('business_plan');
      this.settings.lastGeneratedAt = new Date().toISOString();
      this.settings.nextScheduledAt = this.calculateNextScheduledDate(this.settings.frequency);
      return report;
    }
    
    return null;
  }

  async getAllReportTypes(): Promise<Array<{ value: Report['type']; label: string }>> {
    return [
      { value: 'business_plan', label: '业务规划报告' },
      { value: 'sales_analysis', label: '销售分析报告' },
      { value: 'customer_analysis', label: '客户分析报告' },
      { value: 'inventory_report', label: '库存报告' }
    ];
  }
}

export const reportManager = new ReportManager();
