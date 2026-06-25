"use client";

import { useState, useEffect } from "react";
import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Search, Building2, MapPin, Calendar, Shield, AlertTriangle, CheckCircle, FileText } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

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

export interface IntellectualProperty {
  type: 'patent' | 'trademark' | 'copyright';
  name: string;
  number: string;
  applicationDate: string;
  status: string;
}

export interface CompanyDetail {
  basicInfo: CompanyBasicInfo;
  shareholders: Shareholder[];
  changeRecords: ChangeRecord[];
  annualReports: AnnualReport[];
  abnormalRecords: AbnormalRecord[];
  lawsuitRecords: LawsuitRecord[];
  intellectualProperties: IntellectualProperty[];
  creditRating?: string;
  riskLevel: 'low' | 'medium' | 'high';
  riskFactors: string[];
  riskAnalysis?: {
    riskLevel: 'low' | 'medium' | 'high';
    riskFactors: string[];
    recommendations: string[];
  };
}

export default function CompanySearchPage() {
  const [keyword, setKeyword] = useState("");
  const [companies, setCompanies] = useState<CompanyDetail[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [selectedCompany, setSelectedCompany] = useState<CompanyDetail | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [dueDiligenceReport, setDueDiligenceReport] = useState("");
  const [generatingReport, setGeneratingReport] = useState(false);

  const searchCompanies = async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/enterprise/search?keyword=${encodeURIComponent(keyword)}&page=1&pageSize=20`);
      const result = await response.json();
      if (result.success) {
        setCompanies(result.data);
        setTotal(result.total);
      }
    } catch (error) {
      console.error("搜索失败:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    searchCompanies();
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    searchCompanies();
  };

  const viewCompanyDetail = async (company: CompanyDetail) => {
    try {
      const response = await fetch(`/api/enterprise/detail?creditCode=${encodeURIComponent(company.basicInfo.unifiedSocialCreditCode)}`);
      const result = await response.json();
      if (result.success) {
        setSelectedCompany(result.data);
        setShowDetail(true);
      }
    } catch (error) {
      console.error("获取企业详情失败:", error);
    }
  };

  const generateReport = async () => {
    if (!selectedCompany) return;
    setGeneratingReport(true);
    try {
      const response = await fetch(`/api/enterprise/due-diligence?creditCode=${encodeURIComponent(selectedCompany.basicInfo.unifiedSocialCreditCode)}`);
      const result = await response.json();
      if (result.success) {
        setDueDiligenceReport(result.data);
      }
    } catch (error) {
      console.error("生成报告失败:", error);
    } finally {
      setGeneratingReport(false);
    }
  };

  const getRiskLevelBadge = (level: string) => {
    switch (level) {
      case 'low':
        return <Badge className="bg-green-100 text-green-700">低风险</Badge>;
      case 'medium':
        return <Badge className="bg-yellow-100 text-yellow-700">中风险</Badge>;
      case 'high':
        return <Badge className="bg-red-100 text-red-700">高风险</Badge>;
      default:
        return <Badge variant="secondary">{level}</Badge>;
    }
  };

  const getStatusBadge = (status: string) => {
    if (status === '存续') {
      return <Badge className="bg-green-100 text-green-700">{status}</Badge>;
    }
    return <Badge variant="secondary">{status}</Badge>;
  };

  const getPropertyTypeLabel = (type: string) => {
    switch (type) {
      case 'patent': return '专利';
      case 'trademark': return '商标';
      case 'copyright': return '著作权';
      default: return type;
    }
  };

  return (
    <MainLayout>
      <div className="p-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Building2 className="h-7 w-7" />
              企业查询
            </h1>
            <p className="text-muted-foreground mt-1">
              基于权威数据源的企业信息查询与尽职调查
            </p>
          </div>
        </div>

        <Card>
          <CardContent className="p-4">
            <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="搜索企业名称、统一社会信用代码、法定代表人..."
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  className="pl-10"
                />
              </div>
              <Button type="submit" disabled={loading}>
                {loading ? "搜索中..." : "搜索"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>企业列表</CardTitle>
            <CardDescription>共找到 {total} 家企业</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>企业名称</TableHead>
                  <TableHead>法定代表人</TableHead>
                  <TableHead>注册资本</TableHead>
                  <TableHead>成立日期</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>风险等级</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {companies.map((company) => (
                  <TableRow key={company.basicInfo.unifiedSocialCreditCode}>
                    <TableCell className="font-medium">{company.basicInfo.name}</TableCell>
                    <TableCell>{company.basicInfo.legalRepresentative}</TableCell>
                    <TableCell>{company.basicInfo.registeredCapital}</TableCell>
                    <TableCell>{company.basicInfo.establishmentDate}</TableCell>
                    <TableCell>{getStatusBadge(company.basicInfo.status)}</TableCell>
                    <TableCell>{getRiskLevelBadge(company.riskLevel)}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="sm" onClick={() => viewCompanyDetail(company)}>
                        查看详情
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Dialog open={showDetail} onOpenChange={setShowDetail}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5" />
              {selectedCompany?.basicInfo.name}
            </DialogTitle>
            <DialogDescription>
              统一社会信用代码: {selectedCompany?.basicInfo.unifiedSocialCreditCode}
            </DialogDescription>
          </DialogHeader>

          {selectedCompany && (
            <div className="space-y-6">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Shield className="h-4 w-4" />
                    基本信息
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    <div>
                      <p className="text-sm text-muted-foreground">法定代表人</p>
                      <p className="font-medium">{selectedCompany.basicInfo.legalRepresentative}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">注册资本</p>
                      <p className="font-medium">{selectedCompany.basicInfo.registeredCapital}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">成立日期</p>
                      <p className="font-medium">{selectedCompany.basicInfo.establishmentDate}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">企业类型</p>
                      <p className="font-medium">{selectedCompany.basicInfo.companyType}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">所属行业</p>
                      <p className="font-medium">{selectedCompany.basicInfo.industry}</p>
                    </div>
                    <div>
                      <p className="text-sm text-muted-foreground">经营状态</p>
                      <p className="font-medium">{getStatusBadge(selectedCompany.basicInfo.status)}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground mb-1">注册地址</p>
                    <p className="font-medium flex items-center gap-1">
                      <MapPin className="h-4 w-4" />
                      {selectedCompany.basicInfo.address}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground mb-1">经营范围</p>
                    <p className="text-sm">{selectedCompany.basicInfo.scope}</p>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <CheckCircle className="h-4 w-4" />
                    股东信息
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>股东名称</TableHead>
                        <TableHead>类型</TableHead>
                        <TableHead>出资额</TableHead>
                        <TableHead>持股比例</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedCompany.shareholders.map((shareholder, idx) => (
                        <TableRow key={idx}>
                          <TableCell>{shareholder.name}</TableCell>
                          <TableCell>{shareholder.type === 'natural' ? '自然人' : '企业'}</TableCell>
                          <TableCell>{shareholder.investmentAmount}</TableCell>
                          <TableCell>{shareholder.sharePercentage}%</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              {selectedCompany.changeRecords.length > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Calendar className="h-4 w-4" />
                      变更记录
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>变更日期</TableHead>
                          <TableHead>变更项目</TableHead>
                          <TableHead>变更前</TableHead>
                          <TableHead>变更后</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedCompany.changeRecords.map((record, idx) => (
                          <TableRow key={idx}>
                            <TableCell>{record.changeDate}</TableCell>
                            <TableCell>{record.changeItem}</TableCell>
                            <TableCell className="max-w-[200px] truncate">{record.beforeChange}</TableCell>
                            <TableCell className="max-w-[200px] truncate">{record.afterChange}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              )}

              {selectedCompany.annualReports.length > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">年度报告</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>年份</TableHead>
                          <TableHead>营业收入</TableHead>
                          <TableHead>净利润</TableHead>
                          <TableHead>总资产</TableHead>
                          <TableHead>总负债</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedCompany.annualReports.map((report) => (
                          <TableRow key={report.year}>
                            <TableCell>{report.year}</TableCell>
                            <TableCell>{report.operatingRevenue}万</TableCell>
                            <TableCell>{report.netProfit}万</TableCell>
                            <TableCell>{report.totalAssets}万</TableCell>
                            <TableCell>{report.totalLiabilities}万</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              )}

              {selectedCompany.abnormalRecords.length > 0 && (
                <Card className="border-red-200">
                  <CardHeader className="pb-2 bg-red-50">
                    <CardTitle className="text-lg flex items-center gap-2 text-red-700">
                      <AlertTriangle className="h-4 w-4" />
                      异常记录
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {selectedCompany.abnormalRecords.map((record, idx) => (
                      <div key={idx} className="p-3 bg-red-50 rounded-lg">
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-medium text-red-700">{record.title}</span>
                          <span className="text-sm text-red-600">{record.date}</span>
                        </div>
                        <p className="text-sm text-red-600">{record.content}</p>
                        <p className="text-xs text-red-500 mt-1">{record.authority}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              {selectedCompany.lawsuitRecords.length > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">诉讼记录</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>案件编号</TableHead>
                          <TableHead>案件名称</TableHead>
                          <TableHead>法院</TableHead>
                          <TableHead>状态</TableHead>
                          <TableHead>金额</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedCompany.lawsuitRecords.map((record, idx) => (
                          <TableRow key={idx}>
                            <TableCell>{record.caseNumber}</TableCell>
                            <TableCell className="max-w-[200px] truncate">{record.caseName}</TableCell>
                            <TableCell>{record.court}</TableCell>
                            <TableCell>{record.status}</TableCell>
                            <TableCell>{record.amount || '-'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              )}

              {selectedCompany.intellectualProperties.length > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">知识产权</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>类型</TableHead>
                          <TableHead>名称</TableHead>
                          <TableHead>编号</TableHead>
                          <TableHead>申请日期</TableHead>
                          <TableHead>状态</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedCompany.intellectualProperties.map((prop, idx) => (
                          <TableRow key={idx}>
                            <TableCell>{getPropertyTypeLabel(prop.type)}</TableCell>
                            <TableCell>{prop.name}</TableCell>
                            <TableCell>{prop.number}</TableCell>
                            <TableCell>{prop.applicationDate}</TableCell>
                            <TableCell>{prop.status}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              )}

              {selectedCompany.riskAnalysis && (
                <Card className={`border-${selectedCompany.riskAnalysis.riskLevel === 'high' ? 'red' : selectedCompany.riskAnalysis.riskLevel === 'medium' ? 'yellow' : 'green'}-200`}>
                  <CardHeader className={`pb-2 bg-${selectedCompany.riskAnalysis.riskLevel === 'high' ? 'red' : selectedCompany.riskAnalysis.riskLevel === 'medium' ? 'yellow' : 'green'}-50`}>
                    <CardTitle className={`text-lg flex items-center gap-2 text-${selectedCompany.riskAnalysis.riskLevel === 'high' ? 'red' : selectedCompany.riskAnalysis.riskLevel === 'medium' ? 'yellow' : 'green'}-700`}>
                      <AlertTriangle className="h-4 w-4" />
                      风险评估
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="mb-4">
                      <span className="text-sm text-muted-foreground">风险等级：</span>
                      {getRiskLevelBadge(selectedCompany.riskAnalysis.riskLevel)}
                    </div>
                    {selectedCompany.riskAnalysis.riskFactors.length > 0 && (
                      <div className="mb-4">
                        <p className="text-sm font-medium mb-2">风险因素：</p>
                        <ul className="space-y-1">
                          {selectedCompany.riskAnalysis.riskFactors.map((factor, idx) => (
                            <li key={idx} className="text-sm text-muted-foreground flex items-center gap-2">
                              <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
                              {factor}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {selectedCompany.riskAnalysis.recommendations.length > 0 && (
                      <div>
                        <p className="text-sm font-medium mb-2">建议：</p>
                        <ul className="space-y-1">
                          {selectedCompany.riskAnalysis.recommendations.map((rec, idx) => (
                            <li key={idx} className="text-sm text-green-600 flex items-center gap-2">
                              <CheckCircle className="h-3 w-3" />
                              {rec}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              <div className="flex justify-end">
                <Button 
                  onClick={generateReport} 
                  disabled={generatingReport}
                  className="flex items-center gap-2"
                >
                  {generatingReport ? (
                    <>生成中...</>
                  ) : (
                    <>
                      <FileText className="h-4 w-4" />
                      生成尽职调查报告
                    </>
                  )}
                </Button>
              </div>

              {dueDiligenceReport && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-lg">尽职调查报告</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <pre className="whitespace-pre-wrap text-sm font-mono bg-gray-50 p-4 rounded-lg max-h-[400px] overflow-y-auto">
                      {dueDiligenceReport}
                    </pre>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}
