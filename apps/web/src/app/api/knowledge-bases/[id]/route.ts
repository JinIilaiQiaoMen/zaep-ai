import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { knowledgeBaseManager } from "@/storage/database";

/** 从路径 /api/knowledge-bases/:id 提取 id */
function getIdFromPath(request: NextRequest): string | null {
  const seg = request.nextUrl.pathname.split("/").filter(Boolean).pop();
  return seg || null;
}

// PATCH: 更新知识库信息（包括内容和修改人）
// 兼容两种调用契约：路径 :id 或 body.id（body.id 优先）
export async function PATCH(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { name, description, type, agentId, isActive, modifiedBy } = body;
    const id = body.id || getIdFromPath(request);

    if (!id) {
      return NextResponse.json(
        { error: "缺少知识库ID" },
        { status: 400 }
      );
    }

    // 验证必填字段
    if (!modifiedBy) {
      return NextResponse.json(
        { error: "缺少修改人信息" },
        { status: 400 }
      );
    }

    // 更新知识库
    const updatedKb = await knowledgeBaseManager.updateKnowledgeBase(id, {
      name,
      description,
      type,
      agentId,
      isActive,
      modifiedBy,
    });

    if (!updatedKb) {
      return NextResponse.json(
        { error: "知识库不存在" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: updatedKb,
    });
  } catch (error) {
    console.error("更新知识库失败:", error);
    return NextResponse.json(
      { error: "更新知识库失败", details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}

// DELETE: 删除知识库（路径 :id）
// 与 /api/knowledge/bases?id= 行为一致，消除"页面上删不掉"的双实现分裂
export async function DELETE(request: NextRequest) {
  try {
    const id = getIdFromPath(request);
    if (!id) {
      return NextResponse.json({ error: "缺少知识库ID" }, { status: 400 });
    }

    const existing = await knowledgeBaseManager.getKnowledgeBaseById(id);
    if (!existing) {
      return NextResponse.json({ error: "知识库不存在" }, { status: 404 });
    }

    await knowledgeBaseManager.deleteKnowledgeBase(id);
    return NextResponse.json({ success: true, message: "知识库删除成功" });
  } catch (error) {
    console.error("删除知识库失败:", error);
    return NextResponse.json(
      { error: "删除知识库失败", details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}