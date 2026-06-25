import { createLogger } from "@/lib/logger";

const logger = createLogger('tenant');

export interface TenantContext {
  organizationId: string;
  organizationName: string;
  plan: string;
  maxUsers: number;
  maxAgents: number;
  features: string[];
}

interface Organization {
  id: string;
  name: string;
  slug: string;
  plan: string;
  maxUsers: number;
  maxAgents: number;
  features: string[];
  isActive: boolean;
}

interface TenantFilterOptions {
  organizationId: string;
  resourceType: string;
  action: "read" | "write" | "delete";
}

export function createTenantFilter(organizationId: string | undefined): Record<string, any> {
  if (!organizationId) {
    return {};
  }
  return { organizationId };
}

export function applyTenantScope<T extends Record<string, any>>(
  data: T[],
  organizationId: string | undefined,
  options?: { includeShared?: boolean }
): T[] {
  if (!organizationId) {
    return data;
  }

  return data.filter(item => {
    if (item.organizationId === organizationId) return true;
    if (options?.includeShared && !item.organizationId) return true;
    return false;
  });
}

export function checkTenantQuota(
  organization: Organization,
  currentUsers: number,
  currentAgents: number
): { allowed: boolean; reason?: string } {
  if (currentUsers >= organization.maxUsers) {
    return { allowed: false, reason: `用户数已达上限 (${organization.maxUsers})` };
  }

  if (currentAgents >= organization.maxAgents) {
    return { allowed: false, reason: `智能体数已达上限 (${organization.maxAgents})` };
  }

  return { allowed: true };
}

export function checkFeatureAccess(
  organization: Organization,
  feature: string
): boolean {
  if (organization.features.includes("*")) return true;
  return organization.features.includes(feature);
}

export function validateTenantAccess(
  userOrganizationId: string | undefined,
  resourceOrganizationId: string | undefined,
  userRole: string
): boolean {
  if (userRole === "super_admin") return true;
  if (!resourceOrganizationId) return true;
  if (!userOrganizationId) return false;
  return userOrganizationId === resourceOrganizationId;
}
