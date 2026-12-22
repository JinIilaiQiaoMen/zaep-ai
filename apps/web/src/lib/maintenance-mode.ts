import { createLogger } from "@/lib/logger";
import fs from "fs";
import path from "path";

const logger = createLogger("maintenance-mode");

const DATA_DIR = path.join(process.cwd(), "data");
const MAINTENANCE_FILE = path.join(DATA_DIR, "maintenance.json");

export interface MaintenanceConfig {
  enabled: boolean;
  message: string;
  scheduledStart?: string;
  scheduledEnd?: string;
  allowedIPs?: string[];
  allowedPaths?: string[];
  updatedAt: string;
  updatedBy?: string;
}

const DEFAULT_CONFIG: MaintenanceConfig = {
  enabled: false,
  message: "系统正在维护中，请稍后再试。我们预计很快恢复服务。",
  allowedPaths: ["/api/health", "/api/monitoring", "/landing", "/login"],
  updatedAt: new Date().toISOString(),
};

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function getMaintenanceConfig(): MaintenanceConfig {
  ensureDataDir();
  try {
    if (!fs.existsSync(MAINTENANCE_FILE)) return DEFAULT_CONFIG;
    return JSON.parse(fs.readFileSync(MAINTENANCE_FILE, "utf-8"));
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function setMaintenanceConfig(config: Partial<MaintenanceConfig>, updatedBy?: string): MaintenanceConfig {
  ensureDataDir();
  const current = getMaintenanceConfig();
  const updated: MaintenanceConfig = {
    ...current,
    ...config,
    updatedAt: new Date().toISOString(),
    updatedBy,
  };
  fs.writeFileSync(MAINTENANCE_FILE, JSON.stringify(updated, null, 2), "utf-8");

  logger.info("维护模式配置已更新", {
    enabled: updated.enabled,
    message: updated.message,
    updatedBy,
  });

  return updated;
}

export function isMaintenanceMode(): boolean {
  const config = getMaintenanceConfig();

  if (config.scheduledStart && config.scheduledEnd) {
    const now = new Date();
    const start = new Date(config.scheduledStart);
    const end = new Date(config.scheduledEnd);
    if (now >= start && now <= end) return true;
  }

  return config.enabled;
}

export function isPathAllowed(pathname: string): boolean {
  const config = getMaintenanceConfig();
  const allowedPaths = config.allowedPaths || DEFAULT_CONFIG.allowedPaths || [];
  return allowedPaths.some(p => pathname.startsWith(p));
}

export function isIPAllowed(ip: string): boolean {
  const config = getMaintenanceConfig();
  if (!config.allowedIPs || config.allowedIPs.length === 0) return false;
  return config.allowedIPs.includes(ip);
}
