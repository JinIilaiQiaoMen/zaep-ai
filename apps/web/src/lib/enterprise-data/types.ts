export type DataSource =
  | "aiqicha"
  | "amap"
  | "web_search"
  | "ai_inferred"
  | "unknown";

export interface VerifiedDataField<T = string> {
  value: T;
  source: DataSource;
  verified: boolean;
  verifiedAt?: string;
  confidence: number;
  raw?: any;
}

export interface EnterpriseBaseInfo {
  name: string;
  creditCode?: VerifiedDataField;
  legalPerson?: VerifiedDataField;
  registeredCapital?: VerifiedDataField;
  paidCapital?: VerifiedDataField;
  establishedDate?: VerifiedDataField;
  address?: VerifiedDataField;
  businessScope?: VerifiedDataField;
  status?: VerifiedDataField;
  companyType?: VerifiedDataField;
  phone?: VerifiedDataField;
  industry?: VerifiedDataField;
  region?: VerifiedDataField;
  website?: VerifiedDataField;
  email?: VerifiedDataField;
  staffCount?: VerifiedDataField;
}

export interface EnterpriseSearchResult {
  name: string;
  matchScore: number;
  source: DataSource;
  rawData?: any;
}

export interface DataSourceAdapter {
  readonly name: DataSource;
  readonly displayName: string;

  searchCompany(keyword: string, options?: SearchOptions): Promise<EnterpriseSearchResult[]>;
  getCompanyDetail(companyName: string, options?: SearchOptions): Promise<Partial<EnterpriseBaseInfo> | null>;
  isAvailable(): Promise<boolean>;
}

export interface SearchOptions {
  region?: string;
  limit?: number;
  industry?: string;
}

export interface VerificationResult {
  field: string;
  value: string;
  sources: DataSource[];
  confidence: number;
  verified: boolean;
  mismatch?: {
    source: DataSource;
    expected: string;
    actual: string;
  }[];
}

export type VerificationStatus = "full" | "partial" | "none";

export interface WebBusinessInfo {
  businessIntro?: VerifiedDataField;
  coreProducts?: VerifiedDataField;
  typicalClients?: VerifiedDataField;
  officialWebsiteIntro?: VerifiedDataField;
  extraInfo?: VerifiedDataField;
}
