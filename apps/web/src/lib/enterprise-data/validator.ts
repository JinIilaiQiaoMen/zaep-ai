import type { EnterpriseBaseInfo, VerifiedDataField, VerificationResult, VerificationStatus, DataSource } from "./types";

export function mergeEnterpriseData(
  sources: Partial<EnterpriseBaseInfo>[]
): Partial<EnterpriseBaseInfo> {
  const result: Partial<EnterpriseBaseInfo> = {};
  const fieldNames = [
    "creditCode", "legalPerson", "registeredCapital", "establishedDate",
    "address", "businessScope", "status", "companyType", "phone",
    "industry", "region", "website", "email",
  ] as const;

  if (sources.length === 0) return result;

  result.name = sources[0].name || "";

  for (const field of fieldNames) {
    const values: VerifiedDataField[] = [];

    for (const source of sources) {
      const fieldValue = source[field];
      if (fieldValue && typeof fieldValue === "object" && "value" in fieldValue && fieldValue.value) {
        values.push(fieldValue as VerifiedDataField);
      }
    }

    if (values.length === 0) continue;

    values.sort((a, b) => b.confidence - a.confidence);
    const best = values[0];

    const allMatch = values.every((v) => v.value === best.value);

    (result as any)[field] = {
      value: best.value,
      source: best.source,
      verified: allMatch && best.confidence >= 80,
      verifiedAt: best.verifiedAt,
      confidence: allMatch ? best.confidence : Math.round(best.confidence * 0.7),
      raw: values,
    };
  }

  return result;
}

export function calculateVerificationStatus(
  data: Partial<EnterpriseBaseInfo>
): VerificationStatus {
  const fieldNames = [
    "creditCode", "legalPerson", "registeredCapital", "establishedDate",
    "address", "businessScope", "status", "companyType",
  ] as const;

  let verifiedCount = 0;
  let partialCount = 0;
  let totalCount = 0;

  for (const field of fieldNames) {
    const fieldValue = (data as any)[field];
    if (!fieldValue || !fieldValue.value) continue;

    totalCount++;
    if (fieldValue.verified && fieldValue.confidence >= 80) {
      verifiedCount++;
    } else if (fieldValue.confidence >= 50) {
      partialCount++;
    }
  }

  if (totalCount === 0) return "none";
  if (verifiedCount >= totalCount * 0.8) return "full";
  if (verifiedCount + partialCount >= totalCount * 0.5) return "partial";
  return "none";
}

export function getDataSourceDisplayName(source: DataSource): string {
  const names: Record<DataSource, string> = {
    aiqicha: "爱企查",
    amap: "高德地图",
    web_search: "网络搜索",
    ai_inferred: "AI 推断",
    unknown: "未知来源",
  };
  return names[source] || source;
}

export function getConfidenceLevel(confidence: number): "high" | "medium" | "low" {
  if (confidence >= 80) return "high";
  if (confidence >= 50) return "medium";
  return "low";
}

export function getConfidenceColor(confidence: number): string {
  if (confidence >= 80) return "text-green-600";
  if (confidence >= 50) return "text-yellow-600";
  return "text-red-600";
}

export function generateVerificationSummary(
  data: Partial<EnterpriseBaseInfo>
): VerificationResult[] {
  const results: VerificationResult[] = [];
  const fieldNames = [
    "creditCode", "legalPerson", "registeredCapital", "establishedDate",
    "address", "businessScope", "status", "companyType", "phone",
    "industry", "region",
  ] as const;

  for (const field of fieldNames) {
    const fieldValue = (data as any)[field];
    if (!fieldValue) continue;

    results.push({
      field,
      value: fieldValue.value,
      sources: fieldValue.raw ? fieldValue.raw.map((r: any) => r.source) : [fieldValue.source],
      confidence: fieldValue.confidence,
      verified: fieldValue.verified,
    });
  }

  return results;
}
