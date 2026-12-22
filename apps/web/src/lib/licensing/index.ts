/**
 * 分层许可与逻辑保护统一出口。
 *
 * 注意：本出口同时包含交付层实现（license.ts 依赖 node:crypto），
 * 因此**只允许服务端引用**。客户端如需许可元数据，请只从 "@/lib/licensing/tiers" 引入。
 */

export * from "./tiers";
export * from "./server-only";
export * from "./license";
