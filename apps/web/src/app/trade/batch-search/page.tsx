"use client";

import { useRouter } from "next/navigation";
import { MainLayout } from "@/components/layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import {
  Search,
  Building2,
  Globe,
  RefreshCw,
  AlertTriangle,
  MapPin,
  Briefcase,
  Download,
  FileSpreadsheet,
} from "lucide-react";
import { useState, useCallback, useRef } from "react";
import * as XLSX from "xlsx";

interface BusinessResult {
  name: string;
  address: string;
  type: string;
  phone: string;
  rating: number;
  employees: string;
  location?: string;
  id?: string;
  adname?: string;
  cityname?: string;
  fullType?: string;
}

const STORAGE_KEY = "batch-search-condition";

export default function BatchSearchPage() {
  const router = useRouter();
  const [batchSearchRegion, setBatchSearchRegion] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved).region || "";
    } catch {}
    return "";
  });
  const [batchSearchBusiness, setBatchSearchBusiness] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved).business || "";
    } catch {}
    return "";
  });
  const [batchResults, setBatchResults] = useState<BusinessResult[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = localStorage.getItem("batch-search-results");
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState("");
  const [progressPercent, setProgressPercent] = useState(0);
  const [analysisError, setAnalysisError] = useState("");
  const [totalCount, setTotalCount] = useState(0);
  const searchRegionRef = useRef("");
  const searchBusinessRef = useRef("");

  const saveCondition = useCallback((region: string, business: string) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ region, business }));
    } catch {}
  }, []);

  const handleRegionChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setBatchSearchRegion(val);
    saveCondition(val, batchSearchBusiness);
  }, [batchSearchBusiness, saveCondition]);

  const handleBusinessChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setBatchSearchBusiness(val);
    saveCondition(batchSearchRegion, val);
  }, [batchSearchRegion, saveCondition]);

  const handleBatchSearch = useCallback(async () => {
    if (!batchSearchRegion || !batchSearchBusiness || isAnalyzing) return;

    searchRegionRef.current = batchSearchRegion;
    searchBusinessRef.current = batchSearchBusiness;

    setIsAnalyzing(true);
    setAnalysisProgress("正在连接地图数据服务...");
    setProgressPercent(0);
    setBatchResults([]);
    setAnalysisError("");
    setTotalCount(0);

    try {
      const response = await fetch("/api/due-diligence/batch-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ region: batchSearchRegion, businessType: batchSearchBusiness }),
      });

      if (!response.ok) throw new Error("请求失败");

      const reader = response.body?.getReader();
      if (!reader) throw new Error("无法读取响应");

      const decoder = new TextDecoder();
      let completed = false;

      while (!completed) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");

        let streamError: string | null = null;

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6);
            if (data === "[DONE]") {
              completed = true;
              continue;
            }
            try {
              const parsed = JSON.parse(data);
              
              if (parsed.type === "progress") {
                setAnalysisProgress(parsed.content);
                setProgressPercent(parsed.percent || 0);
              } else if (parsed.type === "complete") {
                if (parsed.businesses) {
                  setBatchResults(parsed.businesses);
                  try {
                    localStorage.setItem("batch-search-results", JSON.stringify(parsed.businesses));
                  } catch {}
                }
                if (parsed.totalCount !== undefined) {
                  setTotalCount(parsed.totalCount);
                }
                setAnalysisProgress("搜索完成！");
                setProgressPercent(100);
                completed = true;
              } else if (parsed.type === "error") {
                streamError = parsed.message || "搜索失败";
                completed = true;
              }
            } catch {
            }
          }
        }

        if (streamError) {
          throw new Error(streamError);
        }
      }
    } catch (error) {
      setAnalysisError(error instanceof Error ? error.message : "搜索失败");
    } finally {
      setIsAnalyzing(false);
    }
  }, [batchSearchRegion, batchSearchBusiness, isAnalyzing]);

  const syncToCustomers = useCallback(() => {
    if (batchResults.length === 0) return;
    
    try {
      localStorage.setItem('batchImportCustomers', JSON.stringify(batchResults));
    } catch (e) {
      console.error("保存导入数据失败", e);
      return;
    }
    
    router.push('/trade/customers?import=true');
  }, [batchResults, router]);

  const exportToExcel = useCallback(() => {
    if (batchResults.length === 0) return;

    const exportData = batchResults.map((biz, idx) => ({
      '序号': idx + 1,
      '商家名称': biz.name,
      '详细地址': biz.address || '',
      '联系电话': biz.phone || '',
      '行业分类': biz.type || '',
      '评分': biz.rating || 0,
      '规模估算': biz.employees || '',
      '所在区域': biz.adname || '',
      '城市': biz.cityname || '',
      '经纬度': biz.location || '',
      '完整分类': biz.fullType || '',
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, '企业名录');

    worksheet['!cols'] = [
      { wch: 6 },
      { wch: 30 },
      { wch: 40 },
      { wch: 18 },
      { wch: 20 },
      { wch: 8 },
      { wch: 12 },
      { wch: 12 },
      { wch: 10 },
      { wch: 20 },
      { wch: 30 },
    ];

    const region = searchRegionRef.current || '区域';
    const business = searchBusinessRef.current || '企业';
    const fileName = `${region}_${business}_企业名录.xlsx`;

    XLSX.writeFile(workbook, fileName);
  }, [batchResults]);

  return (
    <MainLayout title="区域批量搜索">
      <div className="space-y-6">
        {/* 搜索区域 */}
        <Card className="bg-gradient-to-r from-blue-50 via-blue-50/50 to-transparent border-blue-200">
          <CardContent className="p-6">
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                <Globe className="h-6 w-6 text-blue-600" />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold mb-1">区域批量客户搜索</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  输入区域名称和业务类型，自动查找该区域内的所有相关商家，生成结构化表格并同步到客户看板
                </p>
                <div className="flex gap-3 flex-wrap items-end">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs text-muted-foreground flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      区域
                    </label>
                    <Input
                      id="region-input"
                      placeholder="例如：龙华大浪"
                      className="w-48"
                      value={batchSearchRegion}
                      onChange={handleRegionChange}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs text-muted-foreground flex items-center gap-1">
                      <Briefcase className="h-3 w-3" />
                      业务类型
                    </label>
                    <Input
                      id="business-input"
                      placeholder="例如：汽修店"
                      className="w-48"
                      value={batchSearchBusiness}
                      onChange={handleBusinessChange}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleBatchSearch();
                      }}
                    />
                  </div>
                  <Button 
                    className="gap-2 bg-blue-600 hover:bg-blue-700"
                    onClick={handleBatchSearch}
                    disabled={isAnalyzing || !batchSearchRegion.trim() || !batchSearchBusiness.trim()}
                  >
                    {isAnalyzing ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        搜索中
                      </>
                    ) : (
                      <>
                        <Search className="h-4 w-4" />
                        开始批量搜索
                      </>
                    )}
                  </Button>
                  <Button
                    variant="outline"
                    className="gap-2"
                    onClick={exportToExcel}
                    disabled={batchResults.length === 0}
                  >
                    <FileSpreadsheet className="h-4 w-4" />
                    导出 Excel
                  </Button>
                  <Button
                    variant="outline"
                    className="gap-2"
                    onClick={syncToCustomers}
                    disabled={batchResults.length === 0}
                  >
                    <Building2 className="h-4 w-4" />
                    同步到客户看板 ({batchResults.length})
                  </Button>
                </div>
                {isAnalyzing && (
                  <div className="mt-4">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-sm text-blue-600">{analysisProgress}</p>
                      <p className="text-sm text-blue-600 font-medium">{progressPercent}%</p>
                    </div>
                    <Progress value={progressPercent} className="h-2" />
                  </div>
                )}
                {analysisError && (
                  <p className="text-sm text-red-500 mt-3 flex items-center gap-1">
                    <AlertTriangle className="h-4 w-4" />
                    {analysisError}
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* 搜索结果 */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>搜索结果</CardTitle>
                <CardDescription>
                  {batchResults.length > 0 
                    ? `区域内匹配 ${batchResults.length} 家，全市共 ${totalCount || '-'} 条结果` 
                    : "输入区域和业务类型开始搜索"}
                </CardDescription>
              </div>
              {batchResults.length > 0 && (
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={exportToExcel}
                  >
                    <Download className="h-4 w-4" />
                    导出
                  </Button>
                  <Badge variant="outline">{batchResults.length} 家</Badge>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {batchResults.length > 0 ? (
              <ScrollArea className="h-[calc(100vh-22rem)]">
                <div className="rounded-md border overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50">
                      <tr className="border-b">
                        <th className="px-4 py-3 text-left font-medium">序号</th>
                        <th className="px-4 py-3 text-left font-medium">商家名称</th>
                        <th className="px-4 py-3 text-left font-medium">地址</th>
                        <th className="px-4 py-3 text-left font-medium">电话</th>
                        <th className="px-4 py-3 text-left font-medium">评分</th>
                        <th className="px-4 py-3 text-left font-medium">规模</th>
                      </tr>
                    </thead>
                    <tbody>
                      {batchResults.map((biz, idx) => (
                        <tr key={idx} className="border-b hover:bg-muted/30 transition-colors">
                          <td className="px-4 py-3 text-muted-foreground">{idx + 1}</td>
                          <td className="px-4 py-3 font-medium">{biz.name}</td>
                          <td className="px-4 py-3 text-muted-foreground">{biz.address}</td>
                          <td className="px-4 py-3">{biz.phone || "-"}</td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center gap-1">
                              {biz.rating}
                              <span className="text-amber-500">⭐</span>
                            </span>
                          </td>
                          <td className="px-4 py-3">{biz.employees || "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </ScrollArea>
            ) : (
              <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                <Globe className="h-16 w-16 mb-4 opacity-20" />
                <p className="text-lg">暂无搜索结果</p>
                <p className="text-sm mt-1">输入区域和业务类型，开始批量搜索客户</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </MainLayout>
  );
}
