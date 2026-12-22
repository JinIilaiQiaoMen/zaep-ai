import { BaseAdapter } from "./base";
import type { EnterpriseSearchResult, EnterpriseBaseInfo, SearchOptions, DataSource } from "../types";
import { getEnabledConfigByName, hydrateDataSourceStore } from "@/lib/datasource-store";

export class AiqichaAdapter extends BaseAdapter {
  readonly name: DataSource = "aiqicha";
  readonly displayName = "爱企查";

  private _apiKey?: string;
  private _apiBase?: string;

  constructor(apiKey?: string, apiBase?: string) {
    super();
    this._apiKey = apiKey;
    this._apiBase = apiBase;
  }

  private get apiKey(): string {
    if (this._apiKey) return this._apiKey;
    const storeConfig = getEnabledConfigByName("aiqicha");
    if (storeConfig?.config?.apiKey) return storeConfig.config.apiKey;
    return process.env.AIQICHA_API_KEY || "";
  }

  private get apiBase(): string {
    if (this._apiBase) return this._apiBase;
    const storeConfig = getEnabledConfigByName("aiqicha");
    if (storeConfig?.config?.apiBase) return storeConfig.config.apiBase;
    return process.env.AIQICHA_API_BASE || "";
  }

  async isAvailable(): Promise<boolean> {
    await hydrateDataSourceStore();
    if (!!this.apiKey && !!this.apiBase) return true;
    try {
      const response = await fetch("https://aiqicha.baidu.com", {
        method: "HEAD",
        signal: AbortSignal.timeout(5000),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async searchCompany(keyword: string, options?: SearchOptions): Promise<EnterpriseSearchResult[]> {
    await hydrateDataSourceStore();
    if (this.apiKey && this.apiBase) {
      return this.apiSearchCompany(keyword, options);
    }
    return this.webSearchCompany(keyword, options);
  }

  async getCompanyDetail(companyName: string, options?: SearchOptions): Promise<Partial<EnterpriseBaseInfo> | null> {
    await hydrateDataSourceStore();
    if (this.apiKey && this.apiBase) {
      return this.apiGetCompanyDetail(companyName, options);
    }
    return this.webGetCompanyDetail(companyName, options);
  }

  private async apiSearchCompany(keyword: string, options?: SearchOptions): Promise<EnterpriseSearchResult[]> {
    try {
      const url = `${this.apiBase}/company/search`;
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          keyword,
          limit: options?.limit || 20,
          region: options?.region,
        }),
      });

      if (!response.ok) {
        console.error("[AiqichaAdapter] API 调用失败:", response.status);
        return [];
      }

      const data = await response.json();
      return (data.list || []).map((item: any) => ({
        name: item.name,
        matchScore: this.calculateMatchScore(keyword, item.name),
        source: "aiqicha" as DataSource,
        rawData: item,
      }));
    } catch (error) {
      console.error("[AiqichaAdapter] API 搜索失败:", error);
      return [];
    }
  }

  private async apiGetCompanyDetail(companyName: string, options?: SearchOptions): Promise<Partial<EnterpriseBaseInfo> | null> {
    try {
      const url = `${this.apiBase}/company/detail`;
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({ name: companyName }),
      });

      if (!response.ok) {
        console.error("[AiqichaAdapter] API 获取详情失败:", response.status);
        return null;
      }

      const data = await response.json();
      if (!data) return null;

      return this.buildDetailFromApiData(data);
    } catch (error) {
      console.error("[AiqichaAdapter] API 获取详情失败:", error);
      return null;
    }
  }

  private async webSearchCompany(keyword: string, options?: SearchOptions): Promise<EnterpriseSearchResult[]> {
    try {
      const searchUrl = `https://aiqicha.baidu.com/s?q=${encodeURIComponent(keyword)}&t=0`;
      const response = await fetch(searchUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          "Accept": "text/html,application/xhtml+xml",
          "Referer": "https://aiqicha.baidu.com/",
        },
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        console.warn("[AiqichaAdapter] 网页搜索失败:", response.status);
        return this.mockSearch(keyword, options);
      }

      const html = await response.text();
      const results = this.parseSearchHtml(html, keyword);
      
      if (results.length > 0) {
        console.log(`[AiqichaAdapter] 网页搜索成功，获取 ${results.length} 条结果`);
        return results;
      }
      
      return this.mockSearch(keyword, options);
    } catch (error) {
      console.warn("[AiqichaAdapter] 网页搜索异常，使用 mock 模式:", error);
      return this.mockSearch(keyword, options);
    }
  }

  private async webGetCompanyDetail(companyName: string, options?: SearchOptions): Promise<Partial<EnterpriseBaseInfo> | null> {
    try {
      const searchResults = await this.webSearchCompany(companyName, { limit: 1 });
      if (searchResults.length === 0) {
        return this.mockGetDetail(companyName, options);
      }

      const bestMatch = searchResults[0];
      const detailUrl = bestMatch.rawData?.detailUrl;
      
      if (!detailUrl) {
        console.warn("[AiqichaAdapter] 未找到公司详情页链接");
        return this.mockGetDetail(companyName, options);
      }

      const response = await fetch(detailUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          "Accept": "text/html,application/xhtml+xml",
          "Referer": "https://aiqicha.baidu.com/",
        },
        signal: AbortSignal.timeout(15000),
      });

      if (!response.ok) {
        console.warn("[AiqichaAdapter] 获取详情页失败:", response.status);
        return this.mockGetDetail(companyName, options);
      }

      const html = await response.text();
      const detail = this.parseDetailHtml(html, companyName);
      
      if (detail) {
        console.log(`[AiqichaAdapter] 网页抓取成功，公司: ${companyName}`);
        return detail;
      }
      
      return this.mockGetDetail(companyName, options);
    } catch (error) {
      console.warn("[AiqichaAdapter] 网页抓取异常，使用 mock 模式:", error);
      return this.mockGetDetail(companyName, options);
    }
  }

  private parseSearchHtml(html: string, keyword: string): EnterpriseSearchResult[] {
    const results: EnterpriseSearchResult[] = [];
    const regex = /<a[^>]+href="\/company_detail_(\d+)"[^>]*>([^<]+)<\/a>/gi;
    let match;

    while ((match = regex.exec(html)) !== null) {
      const companyId = match[1];
      const companyName = match[2]?.trim();
      
      if (companyName && companyId) {
        results.push({
          name: companyName,
          matchScore: this.calculateMatchScore(keyword, companyName),
          source: "aiqicha" as DataSource,
          rawData: {
            companyId,
            detailUrl: `https://aiqicha.baidu.com/company_detail_${companyId}`,
          },
        });
      }
    }

    const scriptRegex = /window\.__INITIAL_STATE__\s*=\s*({[^}]+})/;
    const scriptMatch = html.match(scriptRegex);
    if (scriptMatch) {
      try {
        const state = JSON.parse(scriptMatch[1]);
        const searchData = state?.searchData?.result?.list;
        if (Array.isArray(searchData)) {
          searchData.forEach((item: any) => {
            if (item.name && item.entId) {
              const existing = results.find(r => r.name === item.name);
              if (!existing) {
                results.push({
                  name: item.name,
                  matchScore: this.calculateMatchScore(keyword, item.name),
                  source: "aiqicha" as DataSource,
                  rawData: {
                    companyId: item.entId,
                    detailUrl: `https://aiqicha.baidu.com/company_detail_${item.entId}`,
                    raw: item,
                  },
                });
              }
            }
          });
        }
      } catch {
        // ignore parse errors
      }
    }

    return results.slice(0, 10);
  }

  private parseDetailHtml(html: string, companyName: string): Partial<EnterpriseBaseInfo> | null {
    const data: Partial<EnterpriseBaseInfo> = { name: companyName };

    const scriptRegex = /window\.__INITIAL_STATE__\s*=\s*({.*?});/s;
    const scriptMatch = html.match(scriptRegex);
    
    if (scriptMatch) {
      try {
        const state = JSON.parse(scriptMatch[1]);
        const companyData = state?.companyDetail?.baseInfo || state?.baseInfo;
        
        if (companyData) {
          return this.buildDetailFromApiData(companyData);
        }
      } catch {
        // ignore parse errors
      }
    }

    const metaRegex = /<meta\s+name="([^"]+)"\s+content="([^"]+)"/gi;
    let metaMatch;
    while ((metaMatch = metaRegex.exec(html)) !== null) {
      const name = metaMatch[1];
      const content = metaMatch[2];
      
      if (name.includes("description") || name.includes("keywords")) {
        const info = content;
        const legalPersonMatch = info.match(/法人[\uff1a:]?\s*([^\s,，]+)/);
        const capitalMatch = info.match(/注册资本[\uff1a:]?\s*([^\s,，]+)/);
        const establishedMatch = info.match(/成立时间[\uff1a:]?\s*([^\s,，]+)/);
        
        if (legalPersonMatch) data.legalPerson = this.makeField(legalPersonMatch[1], 70);
        if (capitalMatch) data.registeredCapital = this.makeField(capitalMatch[1], 70);
        if (establishedMatch) data.establishedDate = this.makeField(establishedMatch[1], 70);
      }
    }

    const textInfoRegex = /<span[^>]*class="([^"]*label[^"]*)"[^>]*>([^<]+)<\/span>\s*<span[^>]*class="([^"]*value[^"]*)"[^>]*>([^<]+)<\/span>/gi;
    let textMatch;
    while ((textMatch = textInfoRegex.exec(html)) !== null) {
      const label = textMatch[2]?.trim();
      const value = textMatch[4]?.trim();
      
      if (!label || !value) continue;

      if (label.includes("统一社会信用代码")) {
        data.creditCode = this.makeField(value, 80);
      } else if (label.includes("法定代表人")) {
        data.legalPerson = this.makeField(value, 80);
      } else if (label.includes("注册资本")) {
        data.registeredCapital = this.makeField(value, 80);
      } else if (label.includes("成立日期")) {
        data.establishedDate = this.makeField(value, 80);
      } else if (label.includes("经营状态")) {
        data.status = this.makeField(value, 80);
      } else if (label.includes("公司类型")) {
        data.companyType = this.makeField(value, 75);
      } else if (label.includes("所属行业")) {
        data.industry = this.makeField(value, 75);
      } else if (label.includes("注册地址")) {
        data.address = this.makeField(value, 75);
      } else if (label.includes("经营范围")) {
        data.businessScope = this.makeField(value, 70);
      } else if (label.includes("联系电话")) {
        data.phone = this.makeField(value, 60);
      } else if (label.includes("官网")) {
        data.website = this.makeField(value, 60);
      }
    }

    const addressMatch = html.match(/注册地址[\uff1a:]\s*<span[^>]*>([^<]+)<\/span>/);
    if (addressMatch && !data.address) {
      data.address = this.makeField(addressMatch[1]?.trim(), 70);
    }

    const scopeMatch = html.match(/经营范围[\uff1a:]\s*<span[^>]*>([^<]+)<\/span>/);
    if (scopeMatch && !data.businessScope) {
      data.businessScope = this.makeField(scopeMatch[1]?.trim(), 65);
    }

    if (data.legalPerson || data.registeredCapital || data.creditCode) {
      return data;
    }

    return null;
  }

  private buildDetailFromApiData(data: any): Partial<EnterpriseBaseInfo> {
    return {
      name: data.name || data.entName || "",
      creditCode: this.makeField(data.creditCode || data.unifiedSocialCreditCode || "", 90),
      legalPerson: this.makeField(data.legalPerson || data.legalName || "", 90),
      registeredCapital: this.makeField(data.registeredCapital || data.regCapital || "", 85),
      establishedDate: this.makeField(data.establishedDate || data.estiblishTime || "", 85),
      address: this.makeField(data.address || data.regAddr || "", 80),
      businessScope: this.makeField(data.businessScope || data.scope || "", 75),
      status: this.makeField(data.status || data.entStatus || "", 85),
      companyType: this.makeField(data.companyType || data.entType || "", 75),
      phone: this.makeField(data.phone || data.tel || "", 60),
      industry: this.makeField(data.industry || data.industryCode || "", 75),
      region: this.makeField(data.region || data.province || "", 75),
      website: this.makeField(data.website || "", 55),
      email: this.makeField(data.email || "", 55),
    };
  }

  private mockSearch(keyword: string, options?: SearchOptions): EnterpriseSearchResult[] {
    console.warn("[AiqichaAdapter] 未配置 API Key，使用 mock 模式");
    return [
      {
        name: `${keyword}有限公司`,
        matchScore: 80,
        source: "aiqicha" as DataSource,
        rawData: { mock: true },
      },
    ];
  }

  private mockGetDetail(companyName: string, options?: SearchOptions): Partial<EnterpriseBaseInfo> | null {
    console.warn("[AiqichaAdapter] 未配置 API Key，使用 mock 模式");
    return {
      name: companyName,
      creditCode: this.makeField("", 0),
      legalPerson: this.makeField("", 0),
      registeredCapital: this.makeField("", 0),
      establishedDate: this.makeField("", 0),
      status: this.makeField("未获取", 0),
    };
  }
}
