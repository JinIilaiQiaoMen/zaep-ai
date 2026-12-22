import { parseBody } from "@/lib/api-utils";
import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db-client";
import * as schema from "@/storage/database/shared/schema";

/**
 * 文档版本（/api/knowledge/versions）
 *
 * 迁移后版本数据写 PostgreSQL document_versions 表，不再写
 * data/document-versions.json；数据库失败必须返回 5xx。
 */

interface DocumentVersionView {
  id: string;
  documentId: string;
  version: number;
  content?: string;
  filePath?: string;
  changeSummary?: string;
  createdBy?: string;
  createdAt: string;
}

function toView(row: schema.DocumentVersion): DocumentVersionView {
  return {
    id: row.id,
    documentId: row.documentId,
    version: row.version,
    content: row.content ?? undefined,
    filePath: row.filePath ?? undefined,
    changeSummary: row.changeSummary ?? undefined,
    createdBy: row.createdBy ?? undefined,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const documentId = searchParams.get("documentId");

    if (!documentId) {
      throw AppError.validation("缺少 documentId 参数");
    }

    const db = await getDb(schema);
    const rows = await db
      .select()
      .from(schema.documentVersions)
      .where(eq(schema.documentVersions.documentId, documentId))
      .orderBy(desc(schema.documentVersions.version));

    const versions = rows.map(toView);
    return successResponse({ versions, total: versions.length }, "获取文档版本成功");
  } catch (error) {
    return errorResponse(error, "获取文档版本失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { documentId, content, filePath, changeSummary, createdBy } = body;

    if (!documentId) {
      throw AppError.validation("缺少 documentId");
    }

    const db = await getDb(schema);
    const existing = await db
      .select({ version: schema.documentVersions.version })
      .from(schema.documentVersions)
      .where(eq(schema.documentVersions.documentId, String(documentId)));

    const nextVersion =
      existing.length > 0
        ? Math.max(...existing.map((row) => row.version)) + 1
        : 1;

    const validated = schema.insertDocumentVersionSchema.parse({
      documentId: String(documentId),
      version: nextVersion,
      content: content !== undefined ? String(content) : undefined,
      filePath: filePath !== undefined ? String(filePath) : undefined,
      changeSummary: changeSummary ? String(changeSummary) : "版本 " + String(nextVersion),
      createdBy: createdBy ? String(createdBy) : undefined,
    });

    const [created] = await db
      .insert(schema.documentVersions)
      .values(validated)
      .returning();

    return successResponse(toView(created), "创建文档版本成功", 201);
  } catch (error) {
    return errorResponse(error, "创建文档版本失败");
  }
}
