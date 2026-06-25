import { createLogger } from "@/lib/logger";
import { getPlan } from "@/lib/plans";
import fs from "fs";
import path from "path";

const logger = createLogger("billing-service");

const DATA_DIR = path.join(process.cwd(), "data");
const BILLS_FILE = path.join(DATA_DIR, "bills.json");
const INVOICES_FILE = path.join(DATA_DIR, "invoices.json");

export interface Bill {
  id: string;
  organizationId: string;
  subscriptionId?: string;
  type: "subscription" | "upgrade" | "overage" | "refund" | "addon";
  amount: number;
  currency: string;
  description: string;
  planId: string;
  periodStart: string;
  periodEnd: string;
  status: "pending" | "paid" | "failed" | "refunded" | "cancelled";
  paidAt?: string;
  refundedAt?: string;
  paymentMethod?: string;
  invoiceId?: string;
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt?: string;
}

export interface Invoice {
  id: string;
  billId: string;
  organizationId: string;
  invoiceNumber: string;
  type: "standard" | "vat";
  status: "draft" | "issued" | "cancelled";
  items: InvoiceItem[];
  subtotal: number;
  tax: number;
  total: number;
  currency: string;
  issuedAt?: string;
  cancelledAt?: string;
  billingName?: string;
  billingAddress?: string;
  taxId?: string;
  createdAt: string;
}

export interface InvoiceItem {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface PaymentMethod {
  id: string;
  organizationId: string;
  type: "credit_card" | "bank_transfer" | "alipay" | "wechat_pay";
  last4?: string;
  isDefault: boolean;
  createdAt: string;
}

export interface BillingStats {
  totalRevenue: number;
  monthlyRevenue: number;
  pendingPayments: number;
  overduePayments: number;
  averageBillAmount: number;
  revenueByMonth: { month: string; revenue: number }[];
  revenueByPlan: { planId: string; planName: string; revenue: number; count: number }[];
  paymentSuccessRate: number;
}

interface BillsData {
  bills: Bill[];
}

interface InvoicesData {
  invoices: Invoice[];
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readBills(): BillsData {
  ensureDataDir();
  try {
    return JSON.parse(fs.readFileSync(BILLS_FILE, "utf-8"));
  } catch {
    return { bills: [] };
  }
}

function writeBills(data: BillsData): void {
  ensureDataDir();
  fs.writeFileSync(BILLS_FILE, JSON.stringify(data, null, 2), "utf-8");
}

function readInvoices(): InvoicesData {
  ensureDataDir();
  try {
    if (!fs.existsSync(INVOICES_FILE)) return { invoices: [] };
    return JSON.parse(fs.readFileSync(INVOICES_FILE, "utf-8"));
  } catch {
    return { invoices: [] };
  }
}

function writeInvoices(data: InvoicesData): void {
  ensureDataDir();
  fs.writeFileSync(INVOICES_FILE, JSON.stringify(data, null, 2), "utf-8");
}

export function getBillById(billId: string): Bill | null {
  const data = readBills();
  return data.bills.find(b => b.id === billId) || null;
}

export function getBillsByOrganization(organizationId: string, options?: {
  status?: string;
  type?: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
  offset?: number;
}): { bills: Bill[]; total: number } {
  const data = readBills();
  let bills = data.bills.filter(b => b.organizationId === organizationId);

  if (options?.status) bills = bills.filter(b => b.status === options.status);
  if (options?.type) bills = bills.filter(b => b.type === options.type);
  if (options?.startDate) bills = bills.filter(b => b.createdAt >= options.startDate!);
  if (options?.endDate) bills = bills.filter(b => b.createdAt <= options.endDate!);

  bills.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const total = bills.length;
  const offset = options?.offset || 0;
  const limit = options?.limit || 20;
  const paginated = bills.slice(offset, offset + limit);

  return { bills: paginated, total };
}

export function createBill(params: {
  organizationId: string;
  subscriptionId?: string;
  type: Bill["type"];
  planId: string;
  amount?: number;
  description?: string;
  paymentMethod?: string;
  metadata?: Record<string, any>;
}): Bill {
  const plan = getPlan(params.planId);
  const now = new Date();
  const periodEnd = new Date(now);
  periodEnd.setMonth(periodEnd.getMonth() + 1);

  const bill: Bill = {
    id: `bill_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    organizationId: params.organizationId,
    subscriptionId: params.subscriptionId,
    type: params.type,
    amount: params.amount || plan.price,
    currency: plan.currency,
    description: params.description || `${plan.displayName} - ${now.toLocaleDateString("zh-CN")}`,
    planId: params.planId,
    periodStart: now.toISOString(),
    periodEnd: periodEnd.toISOString(),
    status: "pending",
    paymentMethod: params.paymentMethod,
    metadata: params.metadata,
    createdAt: now.toISOString(),
  };

  const data = readBills();
  data.bills.push(bill);
  writeBills(data);

  logger.info("账单已创建", { billId: bill.id, organizationId: params.organizationId, amount: bill.amount });

  return bill;
}

export function updateBillStatus(billId: string, status: Bill["status"]): Bill | null {
  const data = readBills();
  const billIndex = data.bills.findIndex(b => b.id === billId);
  if (billIndex === -1) return null;

  data.bills[billIndex].status = status;
  data.bills[billIndex].updatedAt = new Date().toISOString();

  if (status === "paid") {
    data.bills[billIndex].paidAt = new Date().toISOString();
  }
  if (status === "refunded") {
    data.bills[billIndex].refundedAt = new Date().toISOString();
  }

  writeBills(data);

  logger.info("账单状态已更新", { billId, status });

  return data.bills[billIndex];
}

export function generateInvoice(billId: string, billingInfo?: {
  billingName?: string;
  billingAddress?: string;
  taxId?: string;
  type?: "standard" | "vat";
}): Invoice | null {
  const bill = getBillById(billId);
  if (!bill) return null;

  const invoicesData = readInvoices();
  const invoiceCount = invoicesData.invoices.length + 1;
  const invoiceNumber = `INV-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(invoiceCount).padStart(4, "0")}`;

  const plan = getPlan(bill.planId);
  const taxRate = 0.06;
  const subtotal = bill.amount;
  const tax = Math.round(subtotal * taxRate * 100) / 100;
  const total = subtotal + tax;

  const invoice: Invoice = {
    id: `inv_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    billId,
    organizationId: bill.organizationId,
    invoiceNumber,
    type: billingInfo?.type || "standard",
    status: "issued",
    items: [
      {
        description: bill.description || `${plan.displayName} 订阅服务`,
        quantity: 1,
        unitPrice: subtotal,
        amount: subtotal,
      },
    ],
    subtotal,
    tax,
    total,
    currency: bill.currency,
    issuedAt: new Date().toISOString(),
    billingName: billingInfo?.billingName,
    billingAddress: billingInfo?.billingAddress,
    taxId: billingInfo?.taxId,
    createdAt: new Date().toISOString(),
  };

  invoicesData.invoices.push(invoice);
  writeInvoices(invoicesData);

  const billsData = readBills();
  const billIdx = billsData.bills.findIndex(b => b.id === billId);
  if (billIdx !== -1) {
    billsData.bills[billIdx].invoiceId = invoice.id;
    writeBills(billsData);
  }

  logger.info("发票已生成", { invoiceId: invoice.id, billId, invoiceNumber });

  return invoice;
}

export function getInvoice(invoiceId: string): Invoice | null {
  const data = readInvoices();
  return data.invoices.find(i => i.id === invoiceId) || null;
}

export function getInvoicesByOrganization(organizationId: string): Invoice[] {
  const data = readInvoices();
  return data.invoices
    .filter(i => i.organizationId === organizationId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function getBillingStats(options?: { organizationId?: string }): BillingStats {
  const data = readBills();
  let bills = data.bills;

  if (options?.organizationId) {
    bills = bills.filter(b => b.organizationId === options.organizationId);
  }

  const paidBills = bills.filter(b => b.status === "paid");
  const totalRevenue = paidBills.reduce((sum, b) => sum + b.amount, 0);

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const monthlyBills = paidBills.filter(b => b.paidAt && b.paidAt >= monthStart);
  const monthlyRevenue = monthlyBills.reduce((sum, b) => sum + b.amount, 0);

  const pendingBills = bills.filter(b => b.status === "pending");
  const pendingPayments = pendingBills.reduce((sum, b) => sum + b.amount, 0);

  const overdueBills = pendingBills.filter(b => {
    const created = new Date(b.createdAt);
    const daysSinceCreation = (now.getTime() - created.getTime()) / (1000 * 60 * 60 * 24);
    return daysSinceCreation > 30;
  });
  const overduePayments = overdueBills.reduce((sum, b) => sum + b.amount, 0);

  const averageBillAmount = paidBills.length > 0 ? totalRevenue / paidBills.length : 0;

  const revenueByMonth: { month: string; revenue: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const monthEnd = new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString();
    const monthStartStr = d.toISOString();

    const monthRevenue = paidBills
      .filter(b => b.paidAt && b.paidAt >= monthStartStr && b.paidAt <= monthEnd)
      .reduce((sum, b) => sum + b.amount, 0);

    revenueByMonth.push({ month: monthKey, revenue: monthRevenue });
  }

  const revenueByPlan: { planId: string; planName: string; revenue: number; count: number }[] = [];
  const planMap = new Map<string, { revenue: number; count: number }>();
  for (const bill of paidBills) {
    const existing = planMap.get(bill.planId) || { revenue: 0, count: 0 };
    existing.revenue += bill.amount;
    existing.count += 1;
    planMap.set(bill.planId, existing);
  }
  for (const [planId, info] of planMap) {
    const plan = getPlan(planId);
    revenueByPlan.push({ planId, planName: plan.displayName, revenue: info.revenue, count: info.count });
  }

  const totalAttempts = bills.filter(b => b.status === "paid" || b.status === "failed").length;
  const paymentSuccessRate = totalAttempts > 0 ? (paidBills.length / totalAttempts) * 100 : 100;

  return {
    totalRevenue,
    monthlyRevenue,
    pendingPayments,
    overduePayments,
    averageBillAmount: Math.round(averageBillAmount * 100) / 100,
    revenueByMonth,
    revenueByPlan,
    paymentSuccessRate: Math.round(paymentSuccessRate * 100) / 100,
  };
}

export function processAutoBilling(organizationId: string, subscriptionId: string, planId: string): Bill | null {
  const plan = getPlan(planId);
  if (plan.price === 0) return null;

  const now = new Date();
  const data = readBills();

  const existingPending = data.bills.find(
    b => b.organizationId === organizationId &&
      b.subscriptionId === subscriptionId &&
      b.status === "pending" &&
      b.type === "subscription"
  );

  if (existingPending) return existingPending;

  const bill = createBill({
    organizationId,
    subscriptionId,
    type: "subscription",
    planId,
    paymentMethod: "auto",
    metadata: { autoBilling: true },
  });

  logger.info("自动扣费账单已创建", { billId: bill.id, organizationId, planId });

  return bill;
}
