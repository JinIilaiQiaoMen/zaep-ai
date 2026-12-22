import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/db-client";
import { chatSessions } from "./shared/schema";
import * as schema from "./shared/schema";

/** 对话会话（对外契约保持不变，底层为 PostgreSQL chat_sessions 表） */
export interface ChatSession {
  id: string;
  userId: string | null;
  title: string;
  agentId: string;
  agentName: string | null;
  lastMessage: string | null;
  messages: any[];
  messageCount: number;
  createdAt: Date;
  updatedAt: Date;
}

type ChatSessionRow = typeof chatSessions.$inferSelect;
type Db = Awaited<ReturnType<typeof getDb>>;

let ownershipSchemaReady: Promise<void> | null = null;

/**
 * 会话归属列的幂等自愈。
 * 生产构建产物不包含迁移脚本（scripts 目录被排除），因此首次访问时确保
 * user_id/organization_id 列与索引存在，避免接口因缺列直接 500。
 * 失败时清空缓存，让下一次请求可以重试。
 */
async function ensureOwnershipSchema(db: Db): Promise<void> {
  if (!ownershipSchemaReady) {
    ownershipSchemaReady = (async () => {
      await db.execute(sql`ALTER TABLE "chat_sessions" ADD COLUMN IF NOT EXISTS "user_id" varchar(36)`);
      await db.execute(sql`ALTER TABLE "chat_sessions" ADD COLUMN IF NOT EXISTS "organization_id" varchar(36)`);
      await db.execute(
        sql`CREATE INDEX IF NOT EXISTS "chat_sessions_user_id_idx" ON "chat_sessions" USING btree ("user_id")`
      );
      await db.execute(
        sql`CREATE INDEX IF NOT EXISTS "chat_sessions_user_updated_idx" ON "chat_sessions" USING btree ("user_id", "updated_at")`
      );
    })().catch((error) => {
      ownershipSchemaReady = null;
      throw error;
    });
  }
  return ownershipSchemaReady;
}

async function readyDb(): Promise<Db> {
  const db = await getDb(schema);
  await ensureOwnershipSchema(db);
  return db;
}

/** 将 PostgreSQL 行映射为对外 ChatSession 结构（messages 为 jsonb，需兜底为数组） */
function toChatSession(row: ChatSessionRow): ChatSession {
  const messages = Array.isArray(row.messages) ? (row.messages as any[]) : [];
  return {
    id: row.id,
    userId: row.userId ?? null,
    title: row.title,
    agentId: row.agentId,
    agentName: row.agentName ?? null,
    lastMessage: row.lastMessage ?? null,
    messages,
    messageCount: row.messageCount ?? messages.length,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt ?? row.createdAt,
  };
}

export class ChatSessionManager {
  async createSession(
    userId: string,
    data: {
      title: string;
      agentId: string;
      agentName?: string;
      lastMessage?: string;
      messages?: any[];
      organizationId?: string;
    }
  ): Promise<ChatSession> {
    const db = await readyDb();
    const messages = data.messages ?? [];
    const [row] = await db
      .insert(chatSessions)
      .values({
        userId,
        organizationId: data.organizationId ?? null,
        title: data.title,
        agentId: data.agentId,
        agentName: data.agentName ?? null,
        lastMessage: data.lastMessage ?? null,
        messages,
        messageCount: messages.length,
      })
      .returning();
    return toChatSession(row);
  }

  /** 仅返回归属该用户的会话；user_id 为空的历史无主数据不会出现在任何账号下 */
  async getSessions(
    userId: string,
    options: {
      limit?: number;
      offset?: number;
    } = {}
  ): Promise<ChatSession[]> {
    const db = await readyDb();
    const limit = Math.min(options.limit || 100, 200);
    const offset = options.offset || 0;

    const rows = await db
      .select()
      .from(chatSessions)
      .where(eq(chatSessions.userId, userId))
      .orderBy(desc(chatSessions.updatedAt), desc(chatSessions.createdAt))
      .limit(limit)
      .offset(offset);

    return rows.map(toChatSession);
  }

  /** 归属校验：不属于该用户的会话一律返回 null（接口层统一回 404，避免泄露存在性） */
  async getSessionById(id: string, userId: string): Promise<ChatSession | null> {
    const db = await readyDb();
    const [row] = await db
      .select()
      .from(chatSessions)
      .where(and(eq(chatSessions.id, id), eq(chatSessions.userId, userId)))
      .limit(1);
    return row ? toChatSession(row) : null;
  }

  async updateSession(
    id: string,
    userId: string,
    data: {
      title?: string;
      lastMessage?: string;
      messages?: any[];
    }
  ): Promise<ChatSession | null> {
    const db = await readyDb();
    const existing = await this.getSessionById(id, userId);
    if (!existing) {
      return null;
    }

    const messages = data.messages !== undefined ? data.messages : existing.messages;

    const [row] = await db
      .update(chatSessions)
      .set({
        title: data.title !== undefined ? data.title : existing.title,
        lastMessage: data.lastMessage !== undefined ? data.lastMessage : existing.lastMessage,
        messages,
        messageCount: messages.length,
        updatedAt: new Date(),
      })
      .where(and(eq(chatSessions.id, id), eq(chatSessions.userId, userId)))
      .returning();

    return row ? toChatSession(row) : null;
  }

  async deleteSession(id: string, userId: string): Promise<boolean> {
    const db = await readyDb();
    const deleted = await db
      .delete(chatSessions)
      .where(and(eq(chatSessions.id, id), eq(chatSessions.userId, userId)))
      .returning();
    return deleted.length > 0;
  }

  /**
   * 认领历史无主会话（user_id 为空）。
   * 改造前 chat_sessions 没有归属列，历史对话全部是无主数据；若不回填，
   * 用户会发现「历史对话全部消失」。仅允许系统管理员调用，且每次只影响
   * 仍为空的记录，多次调用天然幂等（第二次起影响 0 行）。
   */
  async claimOrphanSessions(userId: string): Promise<number> {
    const db = await readyDb();
    const claimed = await db
      .update(chatSessions)
      .set({ userId })
      .where(isNull(chatSessions.userId))
      .returning({ id: chatSessions.id });
    return claimed.length;
  }
}

export const chatSessionManager = new ChatSessionManager();
