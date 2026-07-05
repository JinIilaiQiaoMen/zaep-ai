import type { DataSourceAdapter, DataSource, EnterpriseSearchResult, EnterpriseBaseInfo, SearchOptions } from "../types";

export abstract class BaseAdapter implements DataSourceAdapter {
  abstract readonly name: DataSource;
  abstract readonly displayName: string;

  abstract searchCompany(keyword: string, options?: SearchOptions): Promise<EnterpriseSearchResult[]>;
  abstract getCompanyDetail(companyName: string, options?: SearchOptions): Promise<Partial<EnterpriseBaseInfo> | null>;
  abstract isAvailable(): Promise<boolean>;

  protected makeField(value: string | undefined, confidence: number = 70) {
    if (!value) return undefined;
    return {
      value,
      source: this.name,
      verified: confidence >= 80,
      verifiedAt: new Date().toISOString(),
      confidence,
    };
  }

  protected normalizeCompanyName(name: string): string {
    return name
      .replace(/\s+/g, "")
      .replace(/（/g, "(")
      .replace(/）/g, ")")
      .trim();
  }

  protected calculateMatchScore(name1: string, name2: string): number {
    const n1 = this.normalizeCompanyName(name1);
    const n2 = this.normalizeCompanyName(name2);

    if (n1 === n2) return 100;
    if (n1.includes(n2) || n2.includes(n1)) return 85;

    let matches = 0;
    const shorter = n1.length <= n2.length ? n1 : n2;
    const longer = n1.length > n2.length ? n1 : n2;

    for (let i = 0; i < shorter.length; i++) {
      if (longer.includes(shorter[i])) matches++;
    }

    return Math.round((matches / longer.length) * 60);
  }
}
