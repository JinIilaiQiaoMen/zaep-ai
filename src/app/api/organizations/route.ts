import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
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

interface OrgsData {
  organizations: Organization[];
}

function ensureDataFile(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(ORGS_FILE)) fs.writeFileSync(ORGS_FILE, JSON.stringify({ organizations: [] }, null, 2), "utf-8");
}

function readOrgs(): OrgsData {
  ensureDataFile();
  try { return JSON.parse(fs.readFileSync(ORGS_FILE, "utf-8")); }
  catch { return { organizations: [] }; }
}

function writeOrgs(data: OrgsData): void {
  ensureDataFile();
  fs.writeFileSync(ORGS_FILE, JSON.stringify(data, null, 2), "utf-8");
}

export async function GET() {
  try {
    const data = readOrgs();
    return successResponse({ organizations: data.organizations }, "获取组织列表成功");
  } catch (error) {
    return errorResponse(error, "获取组织列表失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, plan } = body;

    if (!name) throw AppError.validation("缺少组织名称");

    const data = readOrgs();
    const slug = name.toLowerCase().replace(/[^\w\s-]/g, "").replace(/[\s_]+/g, "-").replace(/^-+|-+$/g, "").substring(0, 128);

    if (data.organizations.find(o => o.slug === slug)) throw AppError.duplicate("组织标识已存在");

    const newOrg: Organization = {
      id: `org_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      name,
      slug,
      plan: plan || "free",
      maxUsers: plan === "enterprise" ? 100 : plan === "pro" ? 50 : 10,
      maxAgents: plan === "enterprise" ? 50 : plan === "pro" ? 20 : 5,
      features: plan === "enterprise" ? ["*"] : plan === "pro" ? ["knowledge", "marketing", "enterprise"] : ["knowledge"],
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    data.organizations.push(newOrg);
    writeOrgs(data);

    return successResponse(newOrg, "创建组织成功", 201);
  } catch (error) {
    return errorResponse(error, "创建组织失败");
  }
}
