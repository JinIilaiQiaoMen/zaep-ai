/**
 * 日期时间工具
 * 
 * 提供日期时间格式化、解析、计算等功能
 */

import { Tool, ToolParameters, ToolResult } from "../types";

export class DateTimeTool implements Tool {
  name = "datetime";
  description = "日期时间工具，支持格式化、解析、计算、时区转换等";
  version = "1.0.0";
  category = "utility";

  get definition() {
    return {
      name: this.name,
      description: this.description,
      parameters: this.parameters,
    };
  }

  parameters: ToolParameters = {
    type: "object",
    properties: {
      operation: {
        type: "string",
        description: "操作类型：now、format、parse、add、diff、compare、timezone",
        enum: ["now", "format", "parse", "add", "diff", "compare", "timezone"],
      },
      format: {
        type: "string",
        description: "日期格式（用于 format 和 parse 操作），默认 YYYY-MM-DD HH:mm:ss",
        default: "YYYY-MM-DD HH:mm:ss",
      },
      dateString: {
        type: "string",
        description: "日期字符串（用于 parse 操作）",
      },
      baseDate: {
        type: "string",
        description: "基准日期（用于 add 操作），ISO 格式或日期字符串",
      },
      amount: {
        type: "number",
        description: "数量（用于 add 操作）",
      },
      unit: {
        type: "string",
        description: "单位（用于 add 和 diff 操作）：year、month、day、hour、minute、second",
        enum: ["year", "month", "day", "hour", "minute", "second"],
        default: "day",
      },
      date1: {
        type: "string",
        description: "日期1（用于 diff 和 compare 操作）",
      },
      date2: {
        type: "string",
        description: "日期2（用于 diff 和 compare 操作）",
      },
      fromTimezone: {
        type: "string",
        description: "源时区（用于 timezone 操作），如 Asia/Shanghai",
      },
      toTimezone: {
        type: "string",
        description: "目标时区（用于 timezone 操作），如 America/New_York",
      },
      date: {
        type: "string",
        description: "日期（用于 timezone 操作）",
      },
    },
    required: ["operation"],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const { operation } = params;

    try {
      switch (operation) {
        case "now":
          return this.now(params.format);

        case "format":
          return this.format(params.date ? new Date(params.date) : new Date(), params.format);

        case "parse":
          return this.parse(params.dateString, params.format);

        case "add":
          return this.add(params.baseDate, params.amount, params.unit);

        case "diff":
          return this.diff(params.date1, params.date2, params.unit);

        case "compare":
          return this.compare(params.date1, params.date2);

        case "timezone":
          return this.timezone(params.date, params.fromTimezone, params.toTimezone);

        default:
          return {
            success: false,
            error: `Unknown operation: ${operation}`,
            data: null,
          };
      }
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        data: null,
      };
    }
  }

  private now(format?: string): ToolResult {
    const now = new Date();
    const formatted = this.formatDate(now, format || "YYYY-MM-DD HH:mm:ss");

    return {
      success: true,
      data: {
        timestamp: now.getTime(),
        iso: now.toISOString(),
        formatted,
        date: now.toDateString(),
        time: now.toTimeString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        year: now.getFullYear(),
        month: now.getMonth() + 1,
        day: now.getDate(),
        hours: now.getHours(),
        minutes: now.getMinutes(),
        seconds: now.getSeconds(),
        dayOfWeek: now.getDay(),
        dayOfYear: this.getDayOfYear(now),
        weekOfYear: this.getWeekOfYear(now),
      },
    };
  }

  private format(date: Date, format?: string): ToolResult {
    const formatted = this.formatDate(date, format || "YYYY-MM-DD HH:mm:ss");

    return {
      success: true,
      data: {
        input: date.toISOString(),
        format: format || "YYYY-MM-DD HH:mm:ss",
        result: formatted,
      },
    };
  }

  private parse(dateString: string, format?: string): ToolResult {
    if (!dateString) {
      return {
        success: false,
        error: "dateString is required",
        data: null,
      };
    }

    const date = new Date(dateString);

    if (isNaN(date.getTime())) {
      return {
        success: false,
        error: "Invalid date string",
        data: null,
      };
    }

    return {
      success: true,
      data: {
        input: dateString,
        format: format || "auto",
        timestamp: date.getTime(),
        iso: date.toISOString(),
        valid: true,
      },
    };
  }

  private add(baseDate: string, amount: number, unit: string): ToolResult {
    if (!baseDate || amount === undefined) {
      return {
        success: false,
        error: "baseDate and amount are required",
        data: null,
      };
    }

    const date = new Date(baseDate);
    if (isNaN(date.getTime())) {
      return {
        success: false,
        error: "Invalid baseDate",
        data: null,
      };
    }

    const result = new Date(date);

    switch (unit) {
      case "year":
        result.setFullYear(result.getFullYear() + amount);
        break;
      case "month":
        result.setMonth(result.getMonth() + amount);
        break;
      case "day":
        result.setDate(result.getDate() + amount);
        break;
      case "hour":
        result.setHours(result.getHours() + amount);
        break;
      case "minute":
        result.setMinutes(result.getMinutes() + amount);
        break;
      case "second":
        result.setSeconds(result.getSeconds() + amount);
        break;
      default:
        result.setDate(result.getDate() + amount);
    }

    return {
      success: true,
      data: {
        baseDate,
        amount,
        unit,
        result: result.toISOString(),
        resultFormatted: this.formatDate(result, "YYYY-MM-DD HH:mm:ss"),
      },
    };
  }

  private diff(date1: string, date2: string, unit: string): ToolResult {
    if (!date1 || !date2) {
      return {
        success: false,
        error: "date1 and date2 are required",
        data: null,
      };
    }

    const d1 = new Date(date1);
    const d2 = new Date(date2);

    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) {
      return {
        success: false,
        error: "Invalid date format",
        data: null,
      };
    }

    const diffMs = d2.getTime() - d1.getTime();
    let result: number;

    switch (unit) {
      case "year":
        result = d2.getFullYear() - d1.getFullYear();
        break;
      case "month":
        result = (d2.getFullYear() - d1.getFullYear()) * 12 + (d2.getMonth() - d1.getMonth());
        break;
      case "day":
        result = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        break;
      case "hour":
        result = Math.floor(diffMs / (1000 * 60 * 60));
        break;
      case "minute":
        result = Math.floor(diffMs / (1000 * 60));
        break;
      case "second":
        result = Math.floor(diffMs / 1000);
        break;
      default:
        result = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    }

    return {
      success: true,
      data: {
        date1,
        date2,
        unit,
        result,
        diffMs,
        absResult: Math.abs(result),
        isPositive: result >= 0,
      },
    };
  }

  private compare(date1: string, date2: string): ToolResult {
    if (!date1 || !date2) {
      return {
        success: false,
        error: "date1 and date2 are required",
        data: null,
      };
    }

    const d1 = new Date(date1);
    const d2 = new Date(date2);

    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) {
      return {
        success: false,
        error: "Invalid date format",
        data: null,
      };
    }

    const t1 = d1.getTime();
    const t2 = d2.getTime();

    let result: number;
    let description: string;

    if (t1 < t2) {
      result = -1;
      description = "date1 is before date2";
    } else if (t1 > t2) {
      result = 1;
      description = "date1 is after date2";
    } else {
      result = 0;
      description = "date1 is equal to date2";
    }

    return {
      success: true,
      data: {
        date1,
        date2,
        result,
        description,
        isBefore: result < 0,
        isAfter: result > 0,
        isEqual: result === 0,
      },
    };
  }

  private timezone(date: string, fromTimezone?: string, toTimezone?: string): ToolResult {
    if (!date) {
      return {
        success: false,
        error: "date is required",
        data: null,
      };
    }

    const inputDate = new Date(date);
    if (isNaN(inputDate.getTime())) {
      return {
        success: false,
        error: "Invalid date",
        data: null,
      };
    }

    const result: Record<string, any> = {
      input: date,
      inputIso: inputDate.toISOString(),
      localTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    };

    if (toTimezone) {
      try {
        const formatted = new Intl.DateTimeFormat("zh-CN", {
          timeZone: toTimezone,
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }).format(inputDate);

        result.toTimezone = toTimezone;
        result.toFormatted = formatted;
      } catch (error) {
        return {
          success: false,
          error: `Invalid timezone: ${toTimezone}`,
          data: null,
        };
      }
    }

    return {
      success: true,
      data: result,
    };
  }

  // ==================== 工具方法 ====================

  private formatDate(date: Date, format: string): string {
    const pad = (n: number) => n.toString().padStart(2, "0");

    return format
      .replace(/YYYY/g, date.getFullYear().toString())
      .replace(/MM/g, pad(date.getMonth() + 1))
      .replace(/DD/g, pad(date.getDate()))
      .replace(/HH/g, pad(date.getHours()))
      .replace(/mm/g, pad(date.getMinutes()))
      .replace(/ss/g, pad(date.getSeconds()))
      .replace(/SSS/g, pad(date.getMilliseconds()));
  }

  private getDayOfYear(date: Date): number {
    const start = new Date(date.getFullYear(), 0, 0);
    const diff = date.getTime() - start.getTime();
    const oneDay = 1000 * 60 * 60 * 24;
    return Math.floor(diff / oneDay);
  }

  private getWeekOfYear(date: Date): number {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  }
}

export default DateTimeTool;
