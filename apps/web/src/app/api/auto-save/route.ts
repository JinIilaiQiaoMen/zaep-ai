/**
 * 自动保存 API（Drizzle + PostgreSQL auto_saves 表）
 *
 * 历史实现在请求路径执行 CREATE TABLE，并用 better-sqlite3 的 prepare/run 同步读写；
 * 现已改为 0001 版本化迁移建表 + 异步 Drizzle 参数化读写（请求路径不执行任何 DDL）。
 */

import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { autoSaves } from "@/storage/database/shared/persistence-schema";

type AutoSaveRow = typeof autoSaves.$inferSelect;

function hashData(data: unknown): string {
  return createHash("sha256").update(JSON.stringify(data)).digest("hex");
}

function userFilter(userId: string | null) {
  return userId ? eq(autoSaves.userId, userId) : isNull(autoSaves.userId);
}

async function findLatest(key: string, userId: string | null): Promise<AutoSaveRow | undefined> {
  const conditions = userId
    ? and(eq(autoSaves.moduleKey, key), eq(autoSaves.userId, userId))
    : eq(autoSaves.moduleKey, key);
  const rows = await db.select().from(autoSaves).where(conditions).orderBy(desc(autoSaves.updatedAt)).limit(1);
  return rows[0];
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const key = searchParams.get("key");
    const userId = searchParams.get("userId");

    if (!key) {
      return NextResponse.json({ error: "缺少key参数" }, { status: 400 });
    }

    const record = await findLatest(key, userId);
    if (!record) {
      return NextResponse.json({ exists: false, data: null });
    }

    const expiresAt = record.expiresAt ? new Date(record.expiresAt) : null;
    if (expiresAt && expiresAt < new Date()) {
      await db.delete(autoSaves).where(eq(autoSaves.id, record.id));
      return NextResponse.json({ exists: false, data: null, expired: true });
    }

    return NextResponse.json({
      exists: true,
      data: record.data,
      timestamp: record.updatedAt ? new Date(record.updatedAt).getTime() : Date.now(),
      version: record.version,
      hash: record.dataHash,
    });
  } catch (error) {
    console.error("[AutoSave] GET error:", error);
    return NextResponse.json({ error: "获取自动保存数据失败" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { key, data, userId, version = "1.0", expiresInMs } = body;

    if (!key || data === undefined || data === null) {
      return NextResponse.json({ error: "缺少key或data参数" }, { status: 400 });
    }

    const dataHash = hashData(data);
    const now = new Date();
    const expiresAt = expiresInMs ? new Date(Date.now() + expiresInMs) : null;
    const existing = await findLatest(key, userId ?? null);

    if (existing) {
      await db
        .update(autoSaves)
        .set({ data, dataHash, version, updatedAt: now, expiresAt })
        .where(eq(autoSaves.id, existing.id));
    } else {
      await db.insert(autoSaves).values({
        id: "autosave_" + key + "_" + Date.now(),
        userId: userId || null,
        moduleKey: key,
        data,
        dataHash,
        version,
        createdAt: now,
        updatedAt: now,
        expiresAt,
      });
    }

    return NextResponse.json({ success: true, timestamp: Date.now(), hash: dataHash });
  } catch (error) {
    console.error("[AutoSave] POST error:", error);
    return NextResponse.json({ error: "保存自动保存数据失败" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const key = searchParams.get("key");
    const userId = searchParams.get("userId");

    if (!key) {
      return NextResponse.json({ error: "缺少key参数" }, { status: 400 });
    }

    await db.delete(autoSaves).where(and(eq(autoSaves.moduleKey, key), userFilter(userId)));
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[AutoSave] DELETE error:", error);
    return NextResponse.json({ error: "删除自动保存数据失败" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await parseBody(request);
    const { key, data, userId, version = "1.0" } = body;

    if (!key) {
      return NextResponse.json({ error: "缺少key参数" }, { status: 400 });
    }

    const existing = await findLatest(key, userId ?? null);
    if (!existing) {
      return NextResponse.json({ error: "没有找到可更新的自动保存数据" }, { status: 404 });
    }

    const dataHash = hashData(data);
    if (existing.dataHash === dataHash) {
      return NextResponse.json({ success: true, unchanged: true, message: "数据未变化，无需更新" });
    }

    await db
      .update(autoSaves)
      .set({ data, dataHash, version, updatedAt: new Date() })
      .where(eq(autoSaves.id, existing.id));

    return NextResponse.json({ success: true, timestamp: Date.now(), hash: dataHash });
  } catch (error) {
    console.error("[AutoSave] PATCH error:", error);
    return NextResponse.json({ error: "更新自动保存数据失败" }, { status: 500 });
  }
}
