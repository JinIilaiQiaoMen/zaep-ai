import { eq, desc } from "drizzle-orm";
import { getDb } from "@/lib/db-client";

export interface ChatSession {
  id: string;
  title: string;
  agentId: string;
  agentName: string | null;
  lastMessage: string | null;
  messages: any[];
  messageCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export class ChatSessionManager {
  private idCounter = 0;
  
  async createSession(data: {
    title: string;
    agentId: string;
    agentName?: string;
    lastMessage?: string;
    messages?: any[];
  }): Promise<ChatSession> {
    const db = await getDb({});
    // 添加随机数和递增计数器确保唯一性
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 10);
    const id = `conv_${timestamp}_${random}_${this.idCounter++}`;
    
    // 确保计数器不会溢出
    if (this.idCounter > 99999) {
      this.idCounter = 0;
    }
    
    const now = new Date().toISOString();

    await db.execute(
      `INSERT INTO chat_sessions (id, title, agentId, agentName, lastMessage, messages, messageCount, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        data.title,
        data.agentId,
        data.agentName || null,
        data.lastMessage || null,
        JSON.stringify(data.messages || []),
        (data.messages || []).length,
        now,
        now,
      ]
    );

    return {
      id,
      title: data.title,
      agentId: data.agentId,
      agentName: data.agentName || null,
      lastMessage: data.lastMessage || null,
      messages: data.messages || [],
      messageCount: (data.messages || []).length,
      createdAt: new Date(now),
      updatedAt: new Date(now),
    };
  }

  async getSessions(options: {
    limit?: number;
    offset?: number;
  } = {}): Promise<ChatSession[]> {
    const db = await getDb({});
    const limit = options.limit || 100;
    const offset = options.offset || 0;

    const results = await db.execute(
      `SELECT * FROM chat_sessions ORDER BY createdAt DESC LIMIT ? OFFSET ?`,
      [limit, offset]
    ) as any[];

    return (results || []).map((row: any) => ({
      id: row.id,
      title: row.title,
      agentId: row.agentId,
      agentName: row.agentName,
      lastMessage: row.lastMessage,
      messages: typeof row.messages === 'string' ? JSON.parse(row.messages) : (row.messages || []),
      messageCount: row.messageCount,
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    }));
  }

  async getSessionById(id: string): Promise<ChatSession | null> {
    const db = await getDb({});

    const results = await db.execute(
      `SELECT * FROM chat_sessions WHERE id = ?`,
      [id]
    ) as any[];

    if (!results || results.length === 0) {
      return null;
    }

    const row = results[0];
    return {
      id: row.id,
      title: row.title,
      agentId: row.agentId,
      agentName: row.agentName,
      lastMessage: row.lastMessage,
      messages: typeof row.messages === 'string' ? JSON.parse(row.messages) : (row.messages || []),
      messageCount: row.messageCount,
      createdAt: new Date(row.createdAt),
      updatedAt: new Date(row.updatedAt),
    };
  }

  async updateSession(id: string, data: {
    title?: string;
    lastMessage?: string;
    messages?: any[];
  }): Promise<ChatSession | null> {
    const db = await getDb({});
    const existing = await this.getSessionById(id);
    if (!existing) {
      return null;
    }

    const now = new Date().toISOString();
    const messages = data.messages !== undefined ? data.messages : existing.messages;
    const title = data.title !== undefined ? data.title : existing.title;
    const lastMessage = data.lastMessage !== undefined ? data.lastMessage : existing.lastMessage;

    await db.execute(
      `UPDATE chat_sessions SET title = ?, lastMessage = ?, messages = ?, messageCount = ?, updatedAt = ? WHERE id = ?`,
      [title, lastMessage, JSON.stringify(messages), messages.length, now, id]
    );

    return {
      ...existing,
      title,
      lastMessage,
      messages,
      messageCount: messages.length,
      updatedAt: new Date(now),
    };
  }

  async deleteSession(id: string): Promise<boolean> {
    const db = await getDb({});
    const result = await db.execute(
      `DELETE FROM chat_sessions WHERE id = ?`,
      [id]
    );
    return (result as any).changes > 0;
  }
}

export const chatSessionManager = new ChatSessionManager();
