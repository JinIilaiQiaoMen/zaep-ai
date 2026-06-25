import { NextRequest, NextResponse } from "next/server";
import { documentManager } from "@/storage/database";
import { parseFile, getFileType, isFileTypeSupported } from "@/utils/fileParser";
import { writeFile } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";

// 上传目录
const UPLOAD_DIR = path.join(process.cwd(), "tmp", "uploads");

// 文件大小限制：50MB
const MAX_FILE_SIZE = 50 * 1024 * 1024;

// 确保上传目录存在
async function ensureUploadDir() {
  try {
    await writeFile(path.join(UPLOAD_DIR, ".gitkeep"), "");
  } catch {
    // 目录已存在
  }
}

// 验证文件内容类型（魔数检查）
function validateFileContent(buffer: Buffer, expectedType: string): boolean {
  const magicNumbers: Record<string, number[]> = {
    pdf: [0x25, 0x50, 0x44, 0x46],
    docx: [0x50, 0x4B, 0x03, 0x04],
    xlsx: [0x50, 0x4B, 0x03, 0x04],
    pptx: [0x50, 0x4B, 0x03, 0x04],
    txt: [],
    md: [],
    csv: [],
    json: [],
  };
  const expected = magicNumbers[expectedType];
  if (!expected || expected.length === 0) return true;
  return expected.every((byte, i) => buffer[i] === byte);
}

// 清理文件名防止路径遍历
function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '');
}

// POST: 上传并解析文档
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const files = formData.getAll("files") as File[];
    const knowledgeBaseId = formData.get("knowledgeBaseId") as string | null;
    const uploadedBy = formData.get("uploadedBy") as string || "CEO";

    if (!files || files.length === 0) {
      return NextResponse.json(
        { error: "没有上传文件" },
        { status: 400 }
      );
    }

    // 确保上传目录存在
    await ensureUploadDir();

    const results = [];
    const errors = [];

    for (const file of files) {
      try {
        const fileName = sanitizeFileName(file.name);
        
        // 检查文件大小
        if (file.size > MAX_FILE_SIZE) {
          errors.push({
            fileName,
            error: `文件大小超过限制（最大 ${MAX_FILE_SIZE / 1024 / 1024}MB）`,
          });
          continue;
        }

        // 检查文件类型是否支持
        if (!isFileTypeSupported(fileName)) {
          errors.push({
            fileName,
            error: `不支持的文件类型。支持的类型: ${["pdf", "docx", "xlsx", "txt", "md", "csv", "json", "pptx"].join(", ")}`,
          });
          continue;
        }

        const fileType = getFileType(fileName)!;
        const fileId = randomUUID();
        const filePath = path.join(UPLOAD_DIR, `${fileId}-${fileName}`);

        // 保存文件
        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);
        
        // 验证文件内容类型
        if (!validateFileContent(buffer, fileType)) {
          errors.push({ fileName, error: "文件内容类型与扩展名不匹配" });
          continue;
        }
        
        await writeFile(filePath, buffer);

        // 解析文件内容
        let content = "";
        let status = "parsing";
        
        try {
          content = await parseFile(filePath, fileType);
          status = "analyzed";
        } catch (parseError) {
          console.error(`解析文件 ${fileName} 失败:`, parseError);
          status = "failed";
          content = `解析失败: ${parseError instanceof Error ? parseError.message : String(parseError)}`;
        }

        // 保存文档记录
        const document = await documentManager.createDocument({
          fileName,
          filePath,
          fileType,
          fileSize: file.size,
          content,
          status,
          knowledgeBaseId,
          uploadedBy,
          metadata: {
            originalName: fileName,
            parseTime: new Date().toISOString(),
          },
        });

        results.push({
          success: true,
          document,
        });

      } catch (error) {
        console.error(`处理文件 ${file.name} 失败:`, error);
        errors.push({
          fileName: file.name,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        uploaded: results.length,
        failed: errors.length,
        results,
        errors,
      },
    });
  } catch (error) {
    console.error("上传文档失败:", error);
    return NextResponse.json(
      { error: "上传文档失败", details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}

// GET: 获取文档列表
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const knowledgeBaseId = searchParams.get("knowledgeBaseId");
    const status = searchParams.get("status");

    let documents;
    if (knowledgeBaseId) {
      documents = await documentManager.getDocumentsByKnowledgeBaseId(knowledgeBaseId);
    } else if (status) {
      documents = await documentManager.getDocumentsByStatus(status);
    } else {
      documents = await documentManager.getAllDocuments();
    }

    return NextResponse.json({
      success: true,
      data: documents,
    });
  } catch (error) {
    console.error("获取文档列表失败:", error);
    return NextResponse.json(
      { error: "获取文档列表失败", details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}
