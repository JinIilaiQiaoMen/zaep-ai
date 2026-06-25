import { NextRequest } from "next/server";
import { successResponse, errorResponse, AppError } from "@/lib/api-utils";
import { createLogger } from "@/lib/logger";
import fs from "fs";
import path from "path";

const logger = createLogger("support-ticket");

const DATA_DIR = path.join(process.cwd(), "data");
const TICKETS_FILE = path.join(DATA_DIR, "tickets.json");

export interface Ticket {
  id: string;
  subject: string;
  description: string;
  category: "technical" | "billing" | "feature" | "bug" | "other";
  priority: "low" | "medium" | "high" | "urgent";
  status: "open" | "in_progress" | "waiting" | "resolved" | "closed";
  userId: string;
  userName?: string;
  userEmail?: string;
  organizationId?: string;
  assignedTo?: string;
  comments: TicketComment[];
  tags?: string[];
  createdAt: string;
  updatedAt?: string;
  resolvedAt?: string;
  closedAt?: string;
}

export interface TicketComment {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: "user" | "admin" | "system";
  content: string;
  isInternal: boolean;
  createdAt: string;
}

interface TicketsData {
  tickets: Ticket[];
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readTickets(): TicketsData {
  ensureDataDir();
  try {
    if (!fs.existsSync(TICKETS_FILE)) return { tickets: [] };
    return JSON.parse(fs.readFileSync(TICKETS_FILE, "utf-8"));
  } catch {
    return { tickets: [] };
  }
}

function writeTickets(data: TicketsData): void {
  ensureDataDir();
  fs.writeFileSync(TICKETS_FILE, JSON.stringify(data, null, 2), "utf-8");
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const action = searchParams.get("action");

    if (action === "stats") {
      const data = readTickets();
      const tickets = data.tickets;

      const stats = {
        total: tickets.length,
        open: tickets.filter(t => t.status === "open").length,
        inProgress: tickets.filter(t => t.status === "in_progress").length,
        waiting: tickets.filter(t => t.status === "waiting").length,
        resolved: tickets.filter(t => t.status === "resolved").length,
        closed: tickets.filter(t => t.status === "closed").length,
        byCategory: {
          technical: tickets.filter(t => t.category === "technical").length,
          billing: tickets.filter(t => t.category === "billing").length,
          feature: tickets.filter(t => t.category === "feature").length,
          bug: tickets.filter(t => t.category === "bug").length,
          other: tickets.filter(t => t.category === "other").length,
        },
        byPriority: {
          low: tickets.filter(t => t.priority === "low").length,
          medium: tickets.filter(t => t.priority === "medium").length,
          high: tickets.filter(t => t.priority === "high").length,
          urgent: tickets.filter(t => t.priority === "urgent").length,
        },
      };

      return successResponse(stats, "获取工单统计成功");
    }

    const data = readTickets();
    let tickets = [...data.tickets];

    const userId = searchParams.get("userId");
    const status = searchParams.get("status");
    const category = searchParams.get("category");
    const priority = searchParams.get("priority");
    const search = searchParams.get("search");
    const limit = parseInt(searchParams.get("limit") || "20");
    const offset = parseInt(searchParams.get("offset") || "0");

    if (userId) tickets = tickets.filter(t => t.userId === userId);
    if (status) tickets = tickets.filter(t => t.status === status);
    if (category) tickets = tickets.filter(t => t.category === category);
    if (priority) tickets = tickets.filter(t => t.priority === priority);
    if (search) {
      const s = search.toLowerCase();
      tickets = tickets.filter(t =>
        t.subject.toLowerCase().includes(s) || t.description.toLowerCase().includes(s)
      );
    }

    tickets.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const total = tickets.length;
    const paginated = tickets.slice(offset, offset + limit);

    return successResponse({ tickets: paginated, total }, "获取工单列表成功");
  } catch (error) {
    return errorResponse(error, "获取工单失败");
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action } = body;

    if (action === "create") {
      const { subject, description, category, priority, userId, userName, userEmail, organizationId, tags } = body;
      if (!subject || !description || !userId) {
        throw AppError.validation("缺少必要参数");
      }

      const data = readTickets();
      const ticket: Ticket = {
        id: `ticket_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        subject,
        description,
        category: category || "other",
        priority: priority || "medium",
        status: "open",
        userId,
        userName,
        userEmail,
        organizationId,
        comments: [],
        tags,
        createdAt: new Date().toISOString(),
      };

      data.tickets.push(ticket);
      writeTickets(data);

      logger.info("工单已创建", { ticketId: ticket.id, subject, userId });

      return successResponse(ticket, "工单创建成功", 201);
    }

    if (action === "update") {
      const { ticketId, status, priority, assignedTo } = body;
      if (!ticketId) throw AppError.validation("缺少 ticketId");

      const data = readTickets();
      const index = data.tickets.findIndex(t => t.id === ticketId);
      if (index === -1) throw AppError.notFound("工单不存在");

      if (status) data.tickets[index].status = status;
      if (priority) data.tickets[index].priority = priority;
      if (assignedTo) data.tickets[index].assignedTo = assignedTo;
      data.tickets[index].updatedAt = new Date().toISOString();

      if (status === "resolved") data.tickets[index].resolvedAt = new Date().toISOString();
      if (status === "closed") data.tickets[index].closedAt = new Date().toISOString();

      writeTickets(data);

      return successResponse(data.tickets[index], "工单更新成功");
    }

    if (action === "comment") {
      const { ticketId, authorId, authorName, authorRole, content, isInternal } = body;
      if (!ticketId || !authorId || !content) throw AppError.validation("缺少必要参数");

      const data = readTickets();
      const index = data.tickets.findIndex(t => t.id === ticketId);
      if (index === -1) throw AppError.notFound("工单不存在");

      const comment: TicketComment = {
        id: `comment_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        authorId,
        authorName: authorName || "未知",
        authorRole: authorRole || "user",
        content,
        isInternal: isInternal || false,
        createdAt: new Date().toISOString(),
      };

      data.tickets[index].comments.push(comment);
      data.tickets[index].updatedAt = new Date().toISOString();
      writeTickets(data);

      return successResponse(comment, "评论添加成功", 201);
    }

    throw AppError.validation("未知的操作类型");
  } catch (error) {
    return errorResponse(error, "工单操作失败");
  }
}
