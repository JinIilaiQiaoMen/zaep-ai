import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import fs from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data");
const DOC_VERSIONS_FILE = path.join(DATA_DIR, "document-versions.json");

interface DocumentVersion {
  id: string;
  documentId: string;
  version: number;
  content?: string;
  filePath?: string;
  changeSummary?: string;
  createdBy?: string;
  createdAt: string;
}

interface DocVersionsData {
  versions: DocumentVersion[];
}

function ensureDataFile(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DOC_VERSIONS_FILE)) {
    fs.writeFileSync(DOC_VERSIONS_FILE, JSON.stringify({ versions: [] }, null, 2), "utf-8");
  }
}

function readVersions(): DocVersionsData {
  ensureDataFile();
  try {
    return JSON.parse(fs.readFileSync(DOC_VERSIONS_FILE, "utf-8"));
  } catch {
    return { versions: [] };
  }
}

function writeVersions(data: DocVersionsData): void {
  ensureDataFile();
  fs.writeFileSync(DOC_VERSIONS_FILE, JSON.stringify(data, null, 2), "utf-8");
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const documentId = searchParams.get("documentId");

    if (!documentId) {
      throw AppError.validation("缺少 documentId 参数");
    }

    const data = readVersions();
    const versions = data.versions
      .filter(v => v.documentId === documentId)
      .sort((a, b) => b.version - a.version);

    return successResponse({ versions, total: versions.length }, "获取文档版本成功");
  } catch (error) {
    return errorResponse(error, "获取文档版本失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { documentId, content, filePath, changeSummary, createdBy } = body;

    if (!documentId) {
      throw AppError.validation("缺少 documentId");
    }

    const data = readVersions();
    const existingVersions = data.versions.filter(v => v.documentId === documentId);
    const nextVersion = existingVersions.length > 0
      ? Math.max(...existingVersions.map(v => v.version)) + 1
      : 1;

    const newVersion: DocumentVersion = {
      id: `dv_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      documentId,
      version: nextVersion,
      content,
      filePath,
      changeSummary: changeSummary || `版本 ${nextVersion}`,
      createdBy,
      createdAt: new Date().toISOString(),
    };

    data.versions.push(newVersion);
    writeVersions(data);

    return successResponse(newVersion, "创建文档版本成功", 201);
  } catch (error) {
    return errorResponse(error, "创建文档版本失败");
  }
}
