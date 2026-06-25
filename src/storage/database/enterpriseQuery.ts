export interface CompanyBasicInfo {
  name: string;
  unifiedSocialCreditCode: string;
  registrationNumber: string;
  legalRepresentative: string;
  registeredCapital: string;
  establishmentDate: string;
  businessTerm: string;
  companyType: string;
  industry: string;
  status: string;
  address: string;
  scope: string;
}

export interface Shareholder {
  name: string;
  type: 'natural' | 'enterprise';
  investmentAmount: string;
  sharePercentage: number;
  investmentDate?: string;
}

export interface ChangeRecord {
  changeDate: string;
  changeItem: string;
  beforeChange: string;
  afterChange: string;
}

export interface AnnualReport {
  year: string;
  reportDate: string;
  operatingRevenue: string;
  netProfit: string;
  totalAssets: string;
  totalLiabilities: string;
  paidInCapital: string;
  numberofEmployees: string;
}

export interface AbnormalRecord {
  type: 'business异常' | 'annual异常' | 'tax异常' | 'punishment';
  title: string;
  date: string;
  authority: string;
  content: string;
}

export interface LawsuitRecord {
  caseNumber: string;
  caseName: string;
  court: string;
  caseType: string;
  filingDate: string;
  status: string;
  amount?: string;
}

export interface ExecutionRecord {
  caseNumber: string;
  executor: string;
  subject: string;
  amount: string;
  court: string;
  filingDate: string;
  status: string;
}

export interface IntellectualProperty {
  type: 'patent' | 'trademark' | 'copyright';
  name: string;
  number: string;
  applicationDate: string;
  status: string;
  classification?: string;
}

export interface BidInfo {
  projectName: string;
  bidNumber: string;
  bidAmount: string;
  bidDate: string;
  tenderer: string;
  status: string;
}

export interface CompanyDetail {
  basicInfo: CompanyBasicInfo;
  shareholders: Shareholder[];
  changeRecords: ChangeRecord[];
  annualReports: AnnualReport[];
  abnormalRecords: AbnormalRecord[];
  lawsuitRecords: LawsuitRecord[];
  executionRecords: ExecutionRecord[];
  intellectualProperties: IntellectualProperty[];
  bidInfos: BidInfo[];
  creditRating?: string;
  riskLevel: 'low' | 'medium' | 'high';
  riskFactors: string[];
}

const generateId = () => Math.random().toString(36).substr(2, 9);

const companyDatabase: CompanyDetail[] = [
  {
    basicInfo: {
      name: '上海创新科技有限公司',
      unifiedSocialCreditCode: '91310000MA1FL6X7XX',
      registrationNumber: '310000000000001',
      legalRepresentative: '张伟',
      registeredCapital: '5000万人民币',
      establishmentDate: '2018-06-15',
      businessTerm: '2018-06-15 至 2038-06-14',
      companyType: '有限责任公司(自然人投资或控股)',
      industry: '软件和信息技术服务业',
      status: '存续',
      address: '上海市浦东新区张江高科技园区科苑路88号',
      scope: '从事计算机科技、信息科技领域内的技术开发、技术咨询、技术服务、技术转让；计算机软件及辅助设备的销售；商务信息咨询；企业管理咨询。【依法须经批准的项目，经相关部门批准后方可开展经营活动】'
    },
    shareholders: [
      { name: '张伟', type: 'natural', investmentAmount: '2500万人民币', sharePercentage: 50 },
      { name: '李明', type: 'natural', investmentAmount: '1500万人民币', sharePercentage: 30 },
      { name: '王芳', type: 'natural', investmentAmount: '1000万人民币', sharePercentage: 20 }
    ],
    changeRecords: [
      { changeDate: '2024-03-20', changeItem: '注册资本', beforeChange: '3000万人民币', afterChange: '5000万人民币' },
      { changeDate: '2023-11-15', changeItem: '经营范围', beforeChange: '从事计算机科技领域内的技术开发', afterChange: '从事计算机科技、信息科技领域内的技术开发、技术咨询、技术服务、技术转让' },
      { changeDate: '2022-06-10', changeItem: '股东变更', beforeChange: '张伟 60%, 李明 40%', afterChange: '张伟 50%, 李明 30%, 王芳 20%' }
    ],
    annualReports: [
      { year: '2023', reportDate: '2024-04-15', operatingRevenue: '12500万', netProfit: '1850万', totalAssets: '8900万', totalLiabilities: '3200万', paidInCapital: '5000万', numberofEmployees: '156' },
      { year: '2022', reportDate: '2023-04-18', operatingRevenue: '9800万', netProfit: '1320万', totalAssets: '6500万', totalLiabilities: '2100万', paidInCapital: '3000万', numberofEmployees: '112' },
      { year: '2021', reportDate: '2022-04-20', operatingRevenue: '7200万', netProfit: '980万', totalAssets: '4800万', totalLiabilities: '1500万', paidInCapital: '3000万', numberofEmployees: '85' }
    ],
    abnormalRecords: [],
    lawsuitRecords: [
      { caseNumber: '(2023)沪0115民初12345号', caseName: '上海创新科技有限公司与北京某科技有限公司买卖合同纠纷', court: '上海市浦东新区人民法院', caseType: '民事', filingDate: '2023-08-15', status: '已结案', amount: '58万' }
    ],
    executionRecords: [],
    intellectualProperties: [
      { type: 'patent', name: '一种智能数据分析方法及系统', number: 'ZL202210123456.7', applicationDate: '2022-03-15', status: '授权', classification: 'G06F17/30' },
      { type: 'trademark', name: '创科智能', number: '第12345678号', applicationDate: '2021-06-10', status: '注册' },
      { type: 'copyright', name: '创科管理系统V3.0', number: '2023SR1234567', applicationDate: '2023-05-20', status: '登记' }
    ],
    bidInfos: [
      { projectName: '某市政务大数据平台建设项目', bidNumber: 'ZC2023-001', bidAmount: '1200万', bidDate: '2023-10-20', tenderer: '某市政务服务管理局', status: '中标' },
      { projectName: '某区智慧城市管理系统', bidNumber: 'CG2023-056', bidAmount: '850万', bidDate: '2023-08-15', tenderer: '某区城市管理委员会', status: '中标' }
    ],
    creditRating: 'AAA',
    riskLevel: 'low',
    riskFactors: []
  },
  {
    basicInfo: {
      name: '北京未来科技有限公司',
      unifiedSocialCreditCode: '91110108MA01234567',
      registrationNumber: '110108000000002',
      legalRepresentative: '刘强',
      registeredCapital: '8000万人民币',
      establishmentDate: '2015-03-20',
      businessTerm: '2015-03-20 至 2045-03-19',
      companyType: '有限责任公司(法人独资)',
      industry: '互联网和相关服务',
      status: '存续',
      address: '北京市海淀区中关村科技园知春路甲48号',
      scope: '技术开发、技术推广、技术转让、技术咨询、技术服务；销售自行开发后的产品；计算机系统服务；基础软件服务；应用软件服务；软件开发；软件咨询；产品设计；模型设计；包装装潢设计；教育咨询（中介服务除外）；经济贸易咨询；文化咨询；体育咨询；公共关系服务；会议服务；工艺美术设计；电脑动画设计；企业策划、设计；设计、制作、代理、发布广告；市场调查；企业管理；企业管理咨询；组织文化艺术交流活动（不含营业性演出）；文艺创作；承办展览展示活动；影视策划；翻译服务。【依法须经批准的项目，经相关部门批准后方可开展经营活动】'
    },
    shareholders: [
      { name: '未来集团有限公司', type: 'enterprise', investmentAmount: '8000万人民币', sharePercentage: 100 }
    ],
    changeRecords: [
      { changeDate: '2024-01-10', changeItem: '法定代表人', beforeChange: '陈静', afterChange: '刘强' },
      { changeDate: '2023-05-25', changeItem: '注册资本', beforeChange: '5000万人民币', afterChange: '8000万人民币' }
    ],
    annualReports: [
      { year: '2023', reportDate: '2024-05-10', operatingRevenue: '25800万', netProfit: '4200万', totalAssets: '18500万', totalLiabilities: '6800万', paidInCapital: '8000万', numberofEmployees: '286' },
      { year: '2022', reportDate: '2023-05-15', operatingRevenue: '18600万', netProfit: '3100万', totalAssets: '12200万', totalLiabilities: '4500万', paidInCapital: '5000万', numberofEmployees: '205' }
    ],
    abnormalRecords: [
      { type: 'annual异常', title: '未按规定公示年度报告', date: '2021-06-15', authority: '北京市海淀区市场监督管理局', content: '因未在规定期限内公示2020年度报告，被列入经营异常名录' }
    ],
    lawsuitRecords: [
      { caseNumber: '(2023)京0108民初9876号', caseName: '北京未来科技有限公司与深圳某公司技术合同纠纷', court: '北京市海淀区人民法院', caseType: '民事', filingDate: '2023-06-20', status: '审理中', amount: '120万' }
    ],
    executionRecords: [],
    intellectualProperties: [
      { type: 'patent', name: '基于人工智能的智能推荐方法', number: 'ZL202310123456.7', applicationDate: '2023-02-10', status: '实审', classification: 'G06N3/08' },
      { type: 'trademark', name: '未来智选', number: '第23456789号', applicationDate: '2022-08-15', status: '注册' },
      { type: 'copyright', name: '未来商城平台V5.0', number: '2023SR2345678', applicationDate: '2023-08-10', status: '登记' }
    ],
    bidInfos: [
      { projectName: '某省数字政府建设项目', bidNumber: 'SZ2024-001', bidAmount: '5600万', bidDate: '2024-01-15', tenderer: '某省政务服务数据管理局', status: '中标' }
    ],
    creditRating: 'AA+',
    riskLevel: 'medium',
    riskFactors: ['曾被列入经营异常名录']
  },
  {
    basicInfo: {
      name: '深圳智造科技有限公司',
      unifiedSocialCreditCode: '91440300MA56789012',
      registrationNumber: '440300000000003',
      legalRepresentative: '陈志强',
      registeredCapital: '12000万人民币',
      establishmentDate: '2016-08-10',
      businessTerm: '2016-08-10 至 长期',
      companyType: '有限责任公司(中外合资)',
      industry: '制造业',
      status: '存续',
      address: '深圳市南山区科技园南区深圳湾生态园10栋',
      scope: '研发、生产、销售：智能硬件产品、电子产品、通讯设备、计算机软硬件；国内贸易；货物及技术进出口。（以上不含法律、行政法规、国务院决定禁止及规定需前置审批项目）'
    },
    shareholders: [
      { name: '香港智造投资有限公司', type: 'enterprise', investmentAmount: '6000万人民币', sharePercentage: 50 },
      { name: '深圳市科创投资集团', type: 'enterprise', investmentAmount: '3600万人民币', sharePercentage: 30 },
      { name: '陈志强', type: 'natural', investmentAmount: '2400万人民币', sharePercentage: 20 }
    ],
    changeRecords: [
      { changeDate: '2024-02-28', changeItem: '经营范围', beforeChange: '研发、生产、销售：智能硬件产品', afterChange: '研发、生产、销售：智能硬件产品、电子产品、通讯设备、计算机软硬件' },
      { changeDate: '2023-09-15', changeItem: '注册资本', beforeChange: '8000万人民币', afterChange: '12000万人民币' }
    ],
    annualReports: [
      { year: '2023', reportDate: '2024-04-25', operatingRevenue: '45600万', netProfit: '6800万', totalAssets: '32000万', totalLiabilities: '12500万', paidInCapital: '12000万', numberofEmployees: '420' },
      { year: '2022', reportDate: '2023-04-30', operatingRevenue: '35200万', netProfit: '5200万', totalAssets: '24500万', totalLiabilities: '9800万', paidInCapital: '8000万', numberofEmployees: '350' }
    ],
    abnormalRecords: [],
    lawsuitRecords: [],
    executionRecords: [],
    intellectualProperties: [
      { type: 'patent', name: '智能穿戴设备及控制方法', number: 'ZL202220123456.7', applicationDate: '2022-04-15', status: '授权', classification: 'A61B5/00' },
      { type: 'patent', name: '一种高效电池管理系统', number: 'ZL202310123456.8', applicationDate: '2023-01-20', status: '授权', classification: 'H02J7/00' },
      { type: 'trademark', name: '智创未来', number: '第34567890号', applicationDate: '2021-10-20', status: '注册' }
    ],
    bidInfos: [
      { projectName: '某市政府智慧安防项目', bidNumber: 'FA2023-025', bidAmount: '2800万', bidDate: '2023-12-10', tenderer: '某市公安局', status: '中标' }
    ],
    creditRating: 'AAA',
    riskLevel: 'low',
    riskFactors: []
  },
  {
    basicInfo: {
      name: '杭州电商科技有限公司',
      unifiedSocialCreditCode: '91330100MA78901234',
      registrationNumber: '330100000000004',
      legalRepresentative: '周芳',
      registeredCapital: '3000万人民币',
      establishmentDate: '2019-01-25',
      businessTerm: '2019-01-25 至 2039-01-24',
      companyType: '有限责任公司(自然人投资或控股)',
      industry: '批发和零售业',
      status: '存续',
      address: '杭州市余杭区仓前街道梦想小镇创业大街88号',
      scope: '技术开发、技术服务、技术咨询、成果转让：计算机软硬件、电子商务技术；网上销售：日用百货、服装服饰、鞋帽、化妆品、电子产品、家居用品；货物进出口（法律、行政法规禁止经营的项目除外，法律、行政法规限制经营的项目取得许可证后方可经营）；商务信息咨询（除中介）；企业管理咨询；市场营销策划。'
    },
    shareholders: [
      { name: '周芳', type: 'natural', investmentAmount: '1500万人民币', sharePercentage: 50 },
      { name: '吴涛', type: 'natural', investmentAmount: '900万人民币', sharePercentage: 30 },
      { name: '郑丽', type: 'natural', investmentAmount: '600万人民币', sharePercentage: 20 }
    ],
    changeRecords: [],
    annualReports: [
      { year: '2023', reportDate: '2024-05-05', operatingRevenue: '8900万', netProfit: '780万', totalAssets: '4500万', totalLiabilities: '1800万', paidInCapital: '3000万', numberofEmployees: '68' },
      { year: '2022', reportDate: '2023-05-10', operatingRevenue: '6500万', netProfit: '520万', totalAssets: '3200万', totalLiabilities: '1200万', paidInCapital: '3000万', numberofEmployees: '45' }
    ],
    abnormalRecords: [],
    lawsuitRecords: [
      { caseNumber: '(2023)浙0108民初5678号', caseName: '杭州电商科技有限公司与浙江某物流公司运输合同纠纷', court: '杭州市余杭区人民法院', caseType: '民事', filingDate: '2023-09-10', status: '已结案', amount: '15万' }
    ],
    executionRecords: [],
    intellectualProperties: [
      { type: 'copyright', name: '电商管理系统V2.0', number: '2022SR1234567', applicationDate: '2022-06-15', status: '登记' },
      { type: 'trademark', name: '淘优选', number: '第45678901号', applicationDate: '2020-05-10', status: '注册' }
    ],
    bidInfos: [],
    creditRating: 'AA',
    riskLevel: 'low',
    riskFactors: []
  },
  {
    basicInfo: {
      name: '广州物流集团有限公司',
      unifiedSocialCreditCode: '91440100MA12345678',
      registrationNumber: '440100000000005',
      legalRepresentative: '林建国',
      registeredCapital: '20000万人民币',
      establishmentDate: '2010-05-18',
      businessTerm: '2010-05-18 至 长期',
      companyType: '有限责任公司(国有控股)',
      industry: '交通运输、仓储和邮政业',
      status: '存续',
      address: '广州市白云区太和镇物流大道888号',
      scope: '道路货物运输；仓储服务（不含危险化学品）；装卸搬运；货运代理；物流信息咨询；供应链管理；货物检验代理服务；货物报关代理服务；国际货运代理；货物进出口（专营专控商品除外）；技术进出口。'
    },
    shareholders: [
      { name: '广州市交通投资集团有限公司', type: 'enterprise', investmentAmount: '12000万人民币', sharePercentage: 60 },
      { name: '广州发展集团股份有限公司', type: 'enterprise', investmentAmount: '8000万人民币', sharePercentage: 40 }
    ],
    changeRecords: [
      { changeDate: '2024-04-15', changeItem: '经营范围', beforeChange: '道路货物运输；仓储服务', afterChange: '道路货物运输；仓储服务；装卸搬运；货运代理；物流信息咨询；供应链管理；货物检验代理服务；货物报关代理服务；国际货运代理；货物进出口；技术进出口' }
    ],
    annualReports: [
      { year: '2023', reportDate: '2024-04-30', operatingRevenue: '58900万', netProfit: '5600万', totalAssets: '45000万', totalLiabilities: '18000万', paidInCapital: '20000万', numberofEmployees: '850' },
      { year: '2022', reportDate: '2023-04-25', operatingRevenue: '52300万', netProfit: '4800万', totalAssets: '38000万', totalLiabilities: '15000万', paidInCapital: '20000万', numberofEmployees: '780' }
    ],
    abnormalRecords: [],
    lawsuitRecords: [],
    executionRecords: [],
    intellectualProperties: [
      { type: 'patent', name: '智能仓储管理系统及方法', number: 'ZL202210123456.9', applicationDate: '2022-05-20', status: '授权', classification: 'G06Q10/08' },
      { type: 'trademark', name: '广物通', number: '第56789012号', applicationDate: '2021-03-15', status: '注册' }
    ],
    bidInfos: [
      { projectName: '某机场货运物流中心项目', bidNumber: 'JD2024-012', bidAmount: '3200万', bidDate: '2024-02-20', tenderer: '某机场股份有限公司', status: '中标' }
    ],
    creditRating: 'AAA',
    riskLevel: 'low',
    riskFactors: []
  }
];

export class EnterpriseQueryService {
  async searchCompanies(keyword: string, page: number = 1, pageSize: number = 10): Promise<{ companies: CompanyDetail[]; total: number }> {
    const lowerKeyword = keyword.toLowerCase();
    const filtered = companyDatabase.filter(c => 
      c.basicInfo.name.toLowerCase().includes(lowerKeyword) ||
      c.basicInfo.unifiedSocialCreditCode.includes(keyword) ||
      c.basicInfo.legalRepresentative.toLowerCase().includes(lowerKeyword) ||
      c.basicInfo.address.toLowerCase().includes(lowerKeyword)
    );
    
    const total = filtered.length;
    const start = (page - 1) * pageSize;
    const companies = filtered.slice(start, start + pageSize);
    
    return { companies, total };
  }

  async getCompanyByCreditCode(creditCode: string): Promise<CompanyDetail | undefined> {
    return companyDatabase.find(c => c.basicInfo.unifiedSocialCreditCode === creditCode);
  }

  async getCompanyByName(name: string): Promise<CompanyDetail | undefined> {
    return companyDatabase.find(c => c.basicInfo.name === name);
  }

  async getCompanyById(index: number): Promise<CompanyDetail | undefined> {
    return companyDatabase[index];
  }

  async getAllCompanies(): Promise<CompanyDetail[]> {
    return companyDatabase;
  }

  async getCompanyRiskAnalysis(creditCode: string): Promise<{
    riskLevel: 'low' | 'medium' | 'high';
    riskFactors: string[];
    recommendations: string[];
  }> {
    const company = await this.getCompanyByCreditCode(creditCode);
    if (!company) {
      return { riskLevel: 'medium', riskFactors: ['企业信息未找到'], recommendations: ['请核实企业信用代码是否正确'] };
    }

    const riskFactors: string[] = [];
    const recommendations: string[] = [];

    if (company.abnormalRecords.length > 0) {
      riskFactors.push(`存在${company.abnormalRecords.length}条异常记录`);
      recommendations.push('建议核实异常记录详情，评估对合作的影响');
    }

    if (company.lawsuitRecords.length > 0) {
      const pendingCases = company.lawsuitRecords.filter(l => l.status !== '已结案');
      if (pendingCases.length > 0) {
        riskFactors.push(`存在${pendingCases.length}件未结诉讼案件`);
        recommendations.push('建议关注未结诉讼进展，评估法律风险');
      }
    }

    if (company.executionRecords.length > 0) {
      riskFactors.push(`存在${company.executionRecords.length}条被执行记录`);
      recommendations.push('存在被执行风险，建议谨慎合作');
    }

    if (company.annualReports.length > 0) {
      const latestReport = company.annualReports[0];
      const profit = parseFloat(latestReport.netProfit);
      if (profit < 0) {
        riskFactors.push('最近一年净利润为负');
        recommendations.push('建议分析企业盈利能力');
      }
    }

    let riskLevel: 'low' | 'medium' | 'high' = 'low';
    if (riskFactors.length >= 2) {
      riskLevel = 'medium';
    }
    if (riskFactors.length >= 4 || company.executionRecords.length > 0) {
      riskLevel = 'high';
    }

    return { riskLevel, riskFactors, recommendations };
  }

  async generateDueDiligenceReport(creditCode: string): Promise<string> {
    const company = await this.getCompanyByCreditCode(creditCode);
    if (!company) return '企业信息未找到';

    const riskAnalysis = await this.getCompanyRiskAnalysis(creditCode);
    
    let report = `# 企业尽职调查报告\n\n`;
    report += `## 一、企业基本信息\n\n`;
    report += `**企业名称**：${company.basicInfo.name}\n`;
    report += `**统一社会信用代码**：${company.basicInfo.unifiedSocialCreditCode}\n`;
    report += `**法定代表人**：${company.basicInfo.legalRepresentative}\n`;
    report += `**注册资本**：${company.basicInfo.registeredCapital}\n`;
    report += `**成立日期**：${company.basicInfo.establishmentDate}\n`;
    report += `**企业类型**：${company.basicInfo.companyType}\n`;
    report += `**经营范围**：${company.basicInfo.scope}\n\n`;

    report += `## 二、股东信息\n\n`;
    company.shareholders.forEach(s => {
      report += `- ${s.name}（${s.type === 'natural' ? '自然人' : '企业'}）：持股${s.sharePercentage}%，出资${s.investmentAmount}\n`;
    });
    report += '\n';

    report += `## 三、财务状况（最近一年）\n\n`;
    if (company.annualReports.length > 0) {
      const latest = company.annualReports[0];
      report += `**营业收入**：${latest.operatingRevenue}万元\n`;
      report += `**净利润**：${latest.netProfit}万元\n`;
      report += `**总资产**：${latest.totalAssets}万元\n`;
      report += `**总负债**：${latest.totalLiabilities}万元\n`;
    }
    report += '\n';

    report += `## 四、风险评估\n\n`;
    report += `**风险等级**：${riskAnalysis.riskLevel === 'low' ? '低风险' : riskAnalysis.riskLevel === 'medium' ? '中风险' : '高风险'}\n\n`;
    report += `**风险因素**：\n`;
    riskAnalysis.riskFactors.forEach(f => report += `- ${f}\n`);
    report += '\n';
    report += `**建议**：\n`;
    riskAnalysis.recommendations.forEach(r => report += `- ${r}\n`);

    return report;
  }
}

export const enterpriseQueryService = new EnterpriseQueryService();
