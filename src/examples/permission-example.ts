/**
 * 权限保护使用示例
 *
 * 展示如何在 API 路由中使用权限保护
 */

import { NextRequest, NextResponse } from "next/server";
import { withPermission, withRole, withAnyPermission } from "@/lib/auth-permissions";

/**
 * 示例 1：简单的角色保护
 */
export async function GET_adminOnly(request: NextRequest) {
  const handler = withRole("admin", "super_admin");
  const result = await handler(request);

  if (result.status !== 200) {
    return result;
  }

  return NextResponse.json({
    success: true,
    message: "管理员专属内容",
  });
}

/**
 * 示例 2：权限检查
 */
export async function GET_manageAgents(request: NextRequest) {
  const handler = withPermission({
    module: "agents",
    action: "manage",
  });
  const result = await handler(request);

  if (result.status !== 200) {
    return result;
  }

  return NextResponse.json({
    success: true,
    message: "可以管理智能体",
  });
}

/**
 * 示例 3：多个权限任一即可
 */
export async function GET_readOrManage(request: NextRequest) {
  const handler = withAnyPermission(
    { module: "agents", action: "read" },
    { module: "agents", action: "manage" }
  );
  const result = await handler(request);

  if (result.status !== 200) {
    return result;
  }

  return NextResponse.json({
    success: true,
    message: "可以查看或管理智能体",
  });
}

/**
 * 示例 4：在 POST 请求中使用
 */
export async function POST_createAgent(request: NextRequest) {
  const handler = withPermission({
    module: "agents",
    action: "create",
  });
  const result = await handler(request);

  if (result.status !== 200) {
    return result;
  }

  const body = await request.json();

  return NextResponse.json({
    success: true,
    agent: {
      id: crypto.randomUUID(),
      ...body,
    },
  });
}

/**
 * 示例 5：知识库权限
 */
export async function GET_knowledgeBase(request: NextRequest) {
  const handler = withPermission({
    module: "knowledge",
    action: "read",
  });
  const result = await handler(request);

  if (result.status !== 200) {
    return result;
  }

  return NextResponse.json({
    success: true,
    knowledgeBases: [],
  });
}
