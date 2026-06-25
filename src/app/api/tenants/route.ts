import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { checkTenantQuota, checkFeatureAccess } from "@/lib/tenant";
import fs from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data");
const ORGS_FILE = path.join(DATA_DIR, "organizations.json");
const USERS_FILE = path.join(DATA_DIR, "users.json");

interface Organization {
  id: string;
  name: string;
  slug: string;
  plan: string;
  maxUsers: number;
  maxAgents: number;
  features: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  organizationId?: string;
  isActive: boolean;
}

function readOrgs(): Organization[] {
  if (!fs.existsSync(ORGS_FILE)) return [];
  try { return JSON.parse(fs.readFileSync(ORGS_FILE, "utf-8")).organizations || []; }
  catch { return []; }
}

function writeOrgs(orgs: Organization[]): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(ORGS_FILE, JSON.stringify({ organizations: orgs }, null, 2), "utf-8");
}

function readUsers(): User[] {
  if (!fs.existsSync(USERS_FILE)) return [];
  try { return JSON.parse(fs.readFileSync(USERS_FILE, "utf-8")).users || []; }
  catch { return []; }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const orgId = searchParams.get("id");
    const orgs = readOrgs();

    if (orgId) {
      const org = orgs.find(o => o.id === orgId);
      if (!org) throw AppError.notFound("组织不存在");

      const users = readUsers();
      const orgUsers = users.filter(u => u.organizationId === orgId);
      const orgAgents: any[] = [];

      const quota = checkTenantQuota(org, orgUsers.length, orgAgents.length);

      return successResponse({
        organization: org,
        stats: {
          userCount: orgUsers.length,
          agentCount: orgAgents.length,
          quota,
          features: {
            knowledge: checkFeatureAccess(org, "knowledge"),
            marketing: checkFeatureAccess(org, "marketing"),
            enterprise: checkFeatureAccess(org, "enterprise"),
          },
        },
        users: orgUsers.map(u => ({ id: u.id, name: u.name, email: u.email, role: u.role })),
      }, "获取租户详情成功");
    }

    const users = readUsers();
    const orgsWithStats = orgs.map(org => {
      const orgUsers = users.filter(u => u.organizationId === org.id);
      return {
        ...org,
        userCount: orgUsers.length,
      };
    });

    return successResponse({ organizations: orgsWithStats }, "获取租户列表成功");
  } catch (error) {
    return errorResponse(error, "获取租户信息失败");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, name, plan, maxUsers, maxAgents, features, isActive } = body;

    if (!id) throw AppError.validation("缺少组织ID");

    const orgs = readOrgs();
    const orgIndex = orgs.findIndex(o => o.id === id);
    if (orgIndex === -1) throw AppError.notFound("组织不存在");

    if (name !== undefined) orgs[orgIndex].name = name;
    if (plan !== undefined) orgs[orgIndex].plan = plan;
    if (maxUsers !== undefined) orgs[orgIndex].maxUsers = maxUsers;
    if (maxAgents !== undefined) orgs[orgIndex].maxAgents = maxAgents;
    if (features !== undefined) orgs[orgIndex].features = features;
    if (isActive !== undefined) orgs[orgIndex].isActive = isActive;
    orgs[orgIndex].updatedAt = new Date().toISOString();

    writeOrgs(orgs);

    const userId = request.headers.get("x-user-id") || undefined;
    logAudit({
      userId,
      action: "update_tenant",
      resource: "organizations",
      resourceId: id,
      details: { name, plan, maxUsers, maxAgents, isActive },
    });

    return successResponse(orgs[orgIndex], "更新租户成功");
  } catch (error) {
    return errorResponse(error, "更新租户失败");
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const orgId = searchParams.get("id");

    if (!orgId) throw AppError.validation("缺少组织ID");

    const orgs = readOrgs();
    const orgIndex = orgs.findIndex(o => o.id === orgId);
    if (orgIndex === -1) throw AppError.notFound("组织不存在");

    orgs[orgIndex].isActive = false;
    orgs[orgIndex].updatedAt = new Date().toISOString();
    writeOrgs(orgs);

    const userId = request.headers.get("x-user-id") || undefined;
    logAudit({
      userId,
      action: "deactivate_tenant",
      resource: "organizations",
      resourceId: orgId,
    });

    return successResponse(null, "租户已停用");
  } catch (error) {
    return errorResponse(error, "停用租户失败");
  }
}
