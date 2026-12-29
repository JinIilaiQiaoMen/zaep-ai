/**
 * NextAuth.js 配置 - 企业级用户认证系统
 *
 * 权威存储：PostgreSQL
 * - users：沿用 0000 权威迁移中的 users 表（@/storage/database/shared/schema）
 * - accounts / sessions / verification_tokens：0001 外部持久化迁移中的表
 *   （@/storage/database/shared/persistence-schema）
 *
 * 说明：NextAuth 官方 DrizzleAdapter 要求 users 表包含 emailVerified / image 列，
 * 而权威 users 表没有这两列（等价信息为 createdAt / avatar）。因此这里使用显式
 * 适配器把 NextAuth 契约映射到真实列，既保持 PG 持久化，又不引入 SQLite 或额外 DDL。
 */

import NextAuth, { type AuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GitHubProvider from "next-auth/providers/github";
import GoogleProvider from "next-auth/providers/google";
import type {
  Adapter,
  AdapterAccount,
  AdapterSession,
  AdapterUser,
  VerificationToken,
} from "next-auth/adapters";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/storage/database/shared/schema";
import { accounts, sessions, verificationTokens } from "@/storage/database/shared/persistence-schema";
import { verifyPassword } from "@/lib/crypto";
import { createLogger } from "@/lib/logger";

type UserRow = typeof users.$inferSelect;

/** 把权威 users 行映射为 NextAuth 的 AdapterUser（emailVerified 无对应列，恒为 null） */
function toAdapterUser(row: UserRow): AdapterUser {
  return {
    id: row.id,
    name: row.name ?? null,
    email: row.email,
    emailVerified: null,
    image: row.avatar ?? null,
  };
}

/** PostgreSQL 版 NextAuth 适配器：所有读写都直接落 Drizzle/PostgreSQL */
const postgresAdapter: Adapter = {
  async createUser(data: AdapterUser) {
    const inserted = await db
      .insert(users)
      .values({
        email: data.email,
        name: data.name ?? null,
        avatar: data.image ?? null,
        isActive: true,
      })
      .returning();
    return toAdapterUser(inserted[0]);
  },

  async getUser(id) {
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] ? toAdapterUser(rows[0]) : null;
  },

  async getUserByEmail(email) {
    const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    return rows[0] ? toAdapterUser(rows[0]) : null;
  },

  async getUserByAccount({ provider, providerAccountId }) {
    const rows = await db
      .select({ user: users })
      .from(accounts)
      .innerJoin(users, eq(users.id, accounts.userId))
      .where(and(eq(accounts.provider, provider), eq(accounts.providerAccountId, providerAccountId)))
      .limit(1);
    return rows[0] ? toAdapterUser(rows[0].user) : null;
  },

  async updateUser(data) {
    const patch: Partial<typeof users.$inferInsert> = {};
    if (data.name !== undefined) patch.name = data.name;
    if (data.email !== undefined) patch.email = data.email;
    if (data.image !== undefined) patch.avatar = data.image;
    patch.updatedAt = new Date();

    const updated = await db.update(users).set(patch).where(eq(users.id, data.id)).returning();
    if (!updated[0]) throw new Error("NextAuth 更新用户失败：用户不存在");
    return toAdapterUser(updated[0]);
  },

  async linkAccount(account: AdapterAccount) {
    await db.insert(accounts).values({
      userId: account.userId,
      type: account.type,
      provider: account.provider,
      providerAccountId: account.providerAccountId,
      refreshToken: account.refresh_token ?? null,
      accessToken: account.access_token ?? null,
      expiresAt: account.expires_at ?? null,
      tokenType: account.token_type ?? null,
      scope: account.scope ?? null,
      idToken: account.id_token ?? null,
      sessionState: account.session_state ?? null,
    });
    return account;
  },

  async unlinkAccount({ provider, providerAccountId }) {
    await db
      .delete(accounts)
      .where(and(eq(accounts.provider, provider), eq(accounts.providerAccountId, providerAccountId)));
  },

  async createSession({ sessionToken, userId, expires }) {
    await db.insert(sessions).values({ sessionToken, userId, expires });
    return { sessionToken, userId, expires } satisfies AdapterSession;
  },

  async getSessionAndUser(sessionToken) {
    const rows = await db
      .select({ session: sessions, user: users })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(eq(sessions.sessionToken, sessionToken))
      .limit(1);
    if (!rows[0]) return null;
    return { session: rows[0].session as AdapterSession, user: toAdapterUser(rows[0].user) };
  },

  async updateSession({ sessionToken, expires }) {
    const updated = await db
      .update(sessions)
      .set({ expires: expires ?? new Date() })
      .where(eq(sessions.sessionToken, sessionToken))
      .returning();
    return updated[0] ? (updated[0] as AdapterSession) : null;
  },

  async deleteSession(sessionToken) {
    await db.delete(sessions).where(eq(sessions.sessionToken, sessionToken));
  },

  async createVerificationToken(token) {
    const inserted = await db.insert(verificationTokens).values(token).returning();
    return inserted[0] as VerificationToken;
  },

  async useVerificationToken({ identifier, token }) {
    const deleted = await db
      .delete(verificationTokens)
      .where(and(eq(verificationTokens.identifier, identifier), eq(verificationTokens.token, token)))
      .returning();
    return deleted[0] ? (deleted[0] as VerificationToken) : null;
  },
};

// 注意：不要 export authOptions。Route Handler 只允许导出 HTTP 方法等约定字段，
// 导出额外符号会让 Next 生成的 .next/types 校验失败（Property 'authOptions' is
// incompatible with index signature）。本文件之外也没有任何地方引用它。
const authOptions: AuthOptions = {
  adapter: postgresAdapter,

  providers: [
    // 邮箱密码登录：复用项目统一的 pbkdf2 密码哈希（@/lib/crypto）
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "邮箱", type: "email" },
        password: { label: "密码", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("请输入邮箱和密码");
        }

        const rows = await db.select().from(users).where(eq(users.email, credentials.email)).limit(1);
        const user = rows[0];

        if (!user) {
          throw new Error("用户不存在");
        }
        if (!user.isActive) {
          throw new Error("账户已被禁用");
        }
        if (!user.password) {
          throw new Error("请使用 OAuth 方式登录");
        }
        if (!verifyPassword(credentials.password, user.password)) {
          throw new Error("密码错误");
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          image: user.avatar,
        };
      },
    }),

    // GitHub OAuth
    GitHubProvider({
      clientId: process.env.GITHUB_ID || "",
      clientSecret: process.env.GITHUB_SECRET || "",
    }),

    // Google OAuth
    GoogleProvider({
      clientId: process.env.GOOGLE_ID || "",
      clientSecret: process.env.GOOGLE_SECRET || "",
    }),
  ],

  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 天
  },

  cookies: {
    sessionToken: {
      name: "__Secure-next-auth.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
    callbackUrl: {
      name: "__Secure-next-auth.callback-url",
      options: {
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
    csrfToken: {
      name: "__Host-next-auth.csrf-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },

  pages: {
    signIn: "/auth/signin",
    signOut: "/auth/signout",
    error: "/auth/error",
  },

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
      }
      return token;
    },

    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
      }
      return session;
    },
  },

  events: {
    async createUser({ user }) {
      createLogger("nextauth").info("新用户创建", { userId: user.id });
    },
    async signIn({ user }) {
      createLogger("nextauth").info("用户登录", { userId: user.id });
    },
  },

  debug: process.env.NODE_ENV === "development",
};

const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };
