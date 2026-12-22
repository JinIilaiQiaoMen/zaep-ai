import { AmapAdapter } from "./adapters/amap";
import { AiqichaAdapter } from "./adapters/aiqicha";
import { mergeEnterpriseData, calculateVerificationStatus } from "./validator";
import type { DataSourceAdapter, EnterpriseBaseInfo, EnterpriseSearchResult, SearchOptions, VerificationStatus } from "./types";

export * from "./types";
export * from "./validator";
export { AmapAdapter, AiqichaAdapter };

export class EnterpriseDataService {
  private adapters: DataSourceAdapter[] = [];
  private static instance: EnterpriseDataService;

  private constructor() {
    this.adapters = [
      new AiqichaAdapter(),
      new AmapAdapter(),
    ];
  }

  static getInstance(): EnterpriseDataService {
    if (!EnterpriseDataService.instance) {
      EnterpriseDataService.instance = new EnterpriseDataService();
    }
    return EnterpriseDataService.instance;
  }

  addAdapter(adapter: DataSourceAdapter) {
    this.adapters.push(adapter);
  }

  getAdapters(): DataSourceAdapter[] {
    return this.adapters;
  }

  async getAvailableAdapters(): Promise<DataSourceAdapter[]> {
    const available: DataSourceAdapter[] = [];
    for (const adapter of this.adapters) {
      if (await adapter.isAvailable()) {
        available.push(adapter);
      }
    }
    return available;
  }

  async searchCompany(
    keyword: string,
    options?: SearchOptions
  ): Promise<EnterpriseSearchResult[]> {
    const available = await this.getAvailableAdapters();
    if (available.length === 0) {
      console.warn("[EnterpriseDataService] 没有可用的数据源适配器");
      return [];
    }

    const allResults: EnterpriseSearchResult[] = [];

    const promises = available.map(async (adapter) => {
      try {
        const results = await adapter.searchCompany(keyword, options);
        return results;
      } catch (error) {
        console.error(`[EnterpriseDataService] ${adapter.name} 搜索失败:`, error);
        return [];
      }
    });

    const resultsPerAdapter = await Promise.all(promises);
    for (const results of resultsPerAdapter) {
      allResults.push(...results);
    }

    const seen = new Set<string>();
    const uniqueResults: EnterpriseSearchResult[] = [];

    for (const result of allResults) {
      const key = result.name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        uniqueResults.push(result);
      }
    }

    uniqueResults.sort((a, b) => b.matchScore - a.matchScore);

    return uniqueResults;
  }

  async getCompanyData(
    companyName: string,
    options?: SearchOptions
  ): Promise<{
    data: Partial<EnterpriseBaseInfo>;
    verificationStatus: VerificationStatus;
    sources: string[];
  }> {
    const available = await this.getAvailableAdapters();
    if (available.length === 0) {
      console.warn("[EnterpriseDataService] 没有可用的数据源适配器");
      return {
        data: { name: companyName },
        verificationStatus: "none",
        sources: [],
      };
    }

    const allData: Partial<EnterpriseBaseInfo>[] = [];
    const sourceNames: string[] = [];

    const promises = available.map(async (adapter) => {
      try {
        const detail = await adapter.getCompanyDetail(companyName, options);
        if (detail) {
          allData.push(detail);
          sourceNames.push(adapter.displayName);
        }
        return detail;
      } catch (error) {
        console.error(`[EnterpriseDataService] ${adapter.name} 获取详情失败:`, error);
        return null;
      }
    });

    await Promise.all(promises);

    const mergedData = mergeEnterpriseData(allData);

    if (!mergedData.name) {
      mergedData.name = companyName;
    }

    const verificationStatus = calculateVerificationStatus(mergedData);

    return {
      data: mergedData,
      verificationStatus,
      sources: [...new Set(sourceNames)],
    };
  }
}

export const enterpriseDataService = EnterpriseDataService.getInstance();
