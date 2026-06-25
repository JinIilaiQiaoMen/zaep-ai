import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db-client";
import { createHash } from "crypto";

const AUTO_SAVE_TABLE = `
  CREATE TABLE IF NOT EXISTS auto_saves (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    module_key TEXT NOT NULL,
    data TEXT NOT NULL,
    data_hash TEXT NOT NULL,
    version TEXT DEFAULT '1.0',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    expires_at TEXT,
    synced INTEGER DEFAULT 0
  )
`;

interface AutoSaveRecord {
  id: string;
  user_id?: string;
  module_key: string;
  data: string;
  data_hash: string;
  version: string;
  created_at: string;
  updated_at: string;
  expires_at?: string;
  synced: number;
}

function initAutoSaveTable(db: any) {
  db.execute(AUTO_SAVE_TABLE);
}

function hashData(data: string): string {
  return createHash("sha256").update(data).digest("hex");
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const key = searchParams.get("key");
    const userId = searchParams.get("userId");

    if (!key) {
      return NextResponse.json({ error: "缺少key参数" }, { status: 400 });
    }

    const db = await getDb({});
    initAutoSaveTable(db);

    let sql = `SELECT * FROM auto_saves WHERE module_key = ?`;
    const params: any[] = [key];

    if (userId) {
      sql += ` AND user_id = ?`;
      params.push(userId);
    }

    sql += ` ORDER BY updated_at DESC LIMIT 1`;

    const stmt = db.prepare(sql);
    const results = stmt.all(...params) as AutoSaveRecord[];

    if (!results || results.length === 0) {
      return NextResponse.json({ exists: false, data: null });
    }

    const record = results[0];
    const expiresAt = record.expires_at ? new Date(record.expires_at) : null;

    if (expiresAt && expiresAt < new Date()) {
      const deleteStmt = db.prepare(`DELETE FROM auto_saves WHERE id = ?`);
      deleteStmt.run(record.id);
      return NextResponse.json({ exists: false, data: null, expired: true });
    }

    return NextResponse.json({
      exists: true,
      data: JSON.parse(record.data),
      timestamp: new Date(record.updated_at).getTime(),
      version: record.version,
      hash: record.data_hash,
    });
  } catch (error) {
    console.error("[AutoSave] GET error:", error);
    return NextResponse.json({ error: "获取自动保存数据失败" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { key, data, userId, version = "1.0", expiresInMs } = body;

    if (!key || !data) {
      return NextResponse.json({ error: "缺少key或data参数" }, { status: 400 });
    }

    const db = await getDb({});
    initAutoSaveTable(db);

    const id = `autosave_${key}_${Date.now()}`;
    const dataStr = JSON.stringify(data);
    const dataHash = hashData(dataStr);
    const now = new Date().toISOString();

    let expiresAt: string | null = null;
    if (expiresInMs) {
      const expiresDate = new Date(Date.now() + expiresInMs);
      expiresAt = expiresDate.toISOString();
    }

    const checkSql = userId
      ? `SELECT id FROM auto_saves WHERE module_key = ? AND user_id = ?`
      : `SELECT id FROM auto_saves WHERE module_key = ? AND user_id IS NULL`;
    const checkParams = userId ? [key, userId] : [key];
    const checkStmt = db.prepare(checkSql);
    const existingResults = checkStmt.all(...checkParams) as { id: string }[];

    if (existingResults && existingResults.length > 0) {
      const updateSql = userId
        ? `UPDATE auto_saves SET data = ?, data_hash = ?, version = ?, updated_at = ?, expires_at = ? WHERE module_key = ? AND user_id = ?`
        : `UPDATE auto_saves SET data = ?, data_hash = ?, version = ?, updated_at = ?, expires_at = ? WHERE module_key = ? AND user_id IS NULL`;
      const updateParams = userId
        ? [dataStr, dataHash, version, now, expiresAt, key, userId]
        : [dataStr, dataHash, version, now, expiresAt, key];
      const updateStmt = db.prepare(updateSql);
      updateStmt.run(...updateParams);
    } else {
      const insertStmt = db.prepare(
        `INSERT INTO auto_saves (id, user_id, module_key, data, data_hash, version, created_at, updated_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      insertStmt.run(id, userId || null, key, dataStr, dataHash, version, now, now, expiresAt);
    }

    return NextResponse.json({
      success: true,
      timestamp: Date.now(),
      hash: dataHash,
    });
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

    const db = await getDb({});

    const sql = userId
      ? `DELETE FROM auto_saves WHERE module_key = ? AND user_id = ?`
      : `DELETE FROM auto_saves WHERE module_key = ? AND user_id IS NULL`;
    const params = userId ? [key, userId] : [key];
    const stmt = db.prepare(sql);
    stmt.run(...params);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[AutoSave] DELETE error:", error);
    return NextResponse.json({ error: "删除自动保存数据失败" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { key, data, userId, version = "1.0" } = body;

    if (!key) {
      return NextResponse.json({ error: "缺少key参数" }, { status: 400 });
    }

    const db = await getDb({});
    initAutoSaveTable(db);

    const checkSql = userId
      ? `SELECT data_hash FROM auto_saves WHERE module_key = ? AND user_id = ?`
      : `SELECT data_hash FROM auto_saves WHERE module_key = ? AND user_id IS NULL`;
    const checkParams = userId ? [key, userId] : [key];
    const checkStmt = db.prepare(checkSql);
    const existingResults = checkStmt.all(...checkParams) as AutoSaveRecord[];

    if (!existingResults || existingResults.length === 0) {
      return NextResponse.json({ error: "没有找到可更新的自动保存数据" }, { status: 404 });
    }

    const existingRecord = existingResults[0];
    const dataStr = JSON.stringify(data);
    const dataHash = hashData(dataStr);

    if (existingRecord.data_hash === dataHash) {
      return NextResponse.json({
        success: true,
        unchanged: true,
        message: "数据未变化，无需更新"
      });
    }

    const now = new Date().toISOString();

    const updateSql = userId
      ? `UPDATE auto_saves SET data = ?, data_hash = ?, version = ?, updated_at = ? WHERE module_key = ? AND user_id = ?`
      : `UPDATE auto_saves SET data = ?, data_hash = ?, version = ?, updated_at = ? WHERE module_key = ? AND user_id IS NULL`;
    const updateParams = userId
      ? [dataStr, dataHash, version, now, key, userId]
      : [dataStr, dataHash, version, now, key];
    const updateStmt = db.prepare(updateSql);
    updateStmt.run(...updateParams);

    return NextResponse.json({
      success: true,
      timestamp: Date.now(),
      hash: dataHash,
    });
  } catch (error) {
    console.error("[AutoSave] PATCH error:", error);
    return NextResponse.json({ error: "更新自动保存数据失败" }, { status: 500 });
  }
}