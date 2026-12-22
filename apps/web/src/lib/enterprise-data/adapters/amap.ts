import { BaseAdapter } from "./base";
import type { EnterpriseSearchResult, EnterpriseBaseInfo, SearchOptions, DataSource } from "../types";
import { getEnabledConfigByName, hydrateDataSourceStore } from "@/lib/datasource-store";

interface AmapPOI {
  name: string;
  address: string;
  tel?: string;
  location?: string;
  pname?: string;
  cityname?: string;
  adname?: string;
  type?: string;
}

interface AmapSearchResponse {
  status: string;
  pois?: AmapPOI[];
}

export class AmapAdapter extends BaseAdapter {
  readonly name: DataSource = "amap";
  readonly displayName = "高德地图";

  // 构造函数传入的配置（最高优先级）
  private _apiKey?: string;
  private baseUrl = "https://restapi.amap.com/v3";

  constructor(apiKey?: string) {
    super();
    this._apiKey = apiKey;
  }

  // 动态获取配置：构造函数参数 > 中台配置 > 环境变量
  private get apiKey(): string {
    if (this._apiKey) return this._apiKey;
    const storeConfig = getEnabledConfigByName("amap");
    if (storeConfig?.config?.apiKey) return storeConfig.config.apiKey;
    return process.env.AMAP_KEY || process.env.NEXT_PUBLIC_AMAP_KEY || "";
  }

  async isAvailable(): Promise<boolean> {
    // 数据源配置权威存储在 PostgreSQL app_state_records：先水合缓存再同步读取
    await hydrateDataSourceStore();
    return !!this.apiKey;
  }

  async searchCompany(keyword: string, options?: SearchOptions): Promise<EnterpriseSearchResult[]> {
    await hydrateDataSourceStore();
    if (!this.apiKey) return [];

    try {
      let url = `${this.baseUrl}/place/text?key=${this.apiKey}&keywords=${encodeURIComponent(keyword)}&output=json&offset=${options?.limit || 20}`;

      if (options?.region) {
        url += `&city=${encodeURIComponent(options.region)}`;
      }

      const response = await fetch(url, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });

      const data = (await response.json()) as AmapSearchResponse;

      if (data.status !== "1" || !data.pois || data.pois.length === 0) {
        return [];
      }

      return data.pois.map((poi) => ({
        name: poi.name,
        matchScore: this.calculateMatchScore(keyword, poi.name),
        source: "amap" as DataSource,
        rawData: poi,
      }));
    } catch (error) {
      console.error("[AmapAdapter] 搜索失败:", error);
      return [];
    }
  }

  async getCompanyDetail(companyName: string, options?: SearchOptions): Promise<Partial<EnterpriseBaseInfo> | null> {
    await hydrateDataSourceStore();
    if (!this.apiKey) return null;

    try {
      const results = await this.searchCompany(companyName, options);
      if (results.length === 0) return null;

      const bestMatch = results[0];
      const poi = bestMatch.rawData as AmapPOI;

      return {
        name: poi.name,
        address: this.makeField(poi.address || "", 80),
        phone: this.makeField(poi.tel || "", 70),
        region: this.makeField(
          [poi.pname, poi.cityname, poi.adname].filter(Boolean).join(""),
          80
        ),
      };
    } catch (error) {
      console.error("[AmapAdapter] 获取详情失败:", error);
      return null;
    }
  }
}
