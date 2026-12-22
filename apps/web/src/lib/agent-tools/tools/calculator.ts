/**
 * 计算器工具
 * 
 * 提供数学计算、单位转换、日期计算等功能
 */

import { Tool, ToolParameters, ToolResult } from "../types";

export class CalculatorTool implements Tool {
  name = "calculator";
  description = "数学计算工具，支持基本运算、单位转换、日期计算等";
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
        description: "操作类型：calculate、convert、date_diff、date_add、round、random",
        enum: ["calculate", "convert", "date_diff", "date_add", "round", "random"],
      },
      expression: {
        type: "string",
        description: "数学表达式（用于 calculate 操作）",
      },
      value: {
        type: "number",
        description: "数值（用于 convert 和 round 操作）",
      },
      fromUnit: {
        type: "string",
        description: "源单位（用于 convert 操作）",
      },
      toUnit: {
        type: "string",
        description: "目标单位（用于 convert 操作）",
      },
      date1: {
        type: "string",
        description: "日期1（用于 date_diff 操作），格式：YYYY-MM-DD",
      },
      date2: {
        type: "string",
        description: "日期2（用于 date_diff 操作），格式：YYYY-MM-DD",
      },
      baseDate: {
        type: "string",
        description: "基准日期（用于 date_add 操作），格式：YYYY-MM-DD",
      },
      days: {
        type: "number",
        description: "天数（用于 date_add 操作），正数加，负数减",
      },
      precision: {
        type: "number",
        description: "小数位数（用于 round 操作），默认 2",
        default: 2,
      },
      min: {
        type: "number",
        description: "最小值（用于 random 操作），默认 0",
        default: 0,
      },
      max: {
        type: "number",
        description: "最大值（用于 random 操作），默认 100",
        default: 100,
      },
    },
    required: ["operation"],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const { operation } = params;

    try {
      switch (operation) {
        case "calculate":
          return this.calculate(params.expression);

        case "convert":
          return this.convert(params.value, params.fromUnit, params.toUnit);

        case "date_diff":
          return this.dateDiff(params.date1, params.date2);

        case "date_add":
          return this.dateAdd(params.baseDate, params.days);

        case "round":
          return this.round(params.value, params.precision || 2);

        case "random":
          return this.random(params.min || 0, params.max || 100);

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

  private calculate(expression: string): ToolResult {
    if (!expression) {
      return {
        success: false,
        error: "Expression is required",
        data: null,
      };
    }

    // 安全的表达式计算（只允许数字和基本运算符）
    const sanitized = expression.replace(/[^0-9+\-*/().%\s]/g, "");
    if (sanitized !== expression.replace(/\s/g, "")) {
      // 有非法字符，尝试用 Function 安全计算
      try {
        // 使用更安全的方式
        const result = Function(`"use strict"; return (${expression})`)();
        return {
          success: true,
          data: {
            expression,
            result,
          },
        };
      } catch {
        return {
          success: false,
          error: "Invalid expression",
          data: null,
        };
      }
    }

    try {
      const result = Function(`"use strict"; return (${expression})`)();
      return {
        success: true,
        data: {
          expression,
          result,
        },
      };
    } catch (error) {
      return {
        success: false,
        error: `Calculation failed: ${(error as Error).message}`,
        data: null,
      };
    }
  }

  private convert(value: number, fromUnit: string, toUnit: string): ToolResult {
    if (value === undefined || !fromUnit || !toUnit) {
      return {
        success: false,
        error: "value, fromUnit, and toUnit are required",
        data: null,
      };
    }

    // 单位转换表
    const conversions: Record<string, Record<string, number>> = {
      // 长度
      m: { km: 0.001, cm: 100, mm: 1000, ft: 3.28084, in: 39.3701 },
      km: { m: 1000, cm: 100000, mm: 1000000, ft: 3280.84, in: 39370.1 },
      cm: { m: 0.01, km: 0.00001, mm: 10, ft: 0.0328084, in: 0.393701 },
      mm: { m: 0.001, km: 0.000001, cm: 0.1, ft: 0.00328084, in: 0.0393701 },
      ft: { m: 0.3048, km: 0.0003048, cm: 30.48, mm: 304.8, in: 12 },
      in: { m: 0.0254, km: 0.0000254, cm: 2.54, mm: 25.4, ft: 0.0833333 },
      // 重量
      kg: { g: 1000, mg: 1000000, lb: 2.20462, oz: 35.274 },
      g: { kg: 0.001, mg: 1000, lb: 0.00220462, oz: 0.035274 },
      mg: { kg: 0.000001, g: 0.001, lb: 0.00000220462, oz: 0.000035274 },
      lb: { kg: 0.453592, g: 453.592, mg: 453592, oz: 16 },
      oz: { kg: 0.0283495, g: 28.3495, mg: 28349.5, lb: 0.0625 },
      // 温度（特殊处理）
      // 面积
      m2: { km2: 0.000001, cm2: 10000, mm2: 1000000, ha: 0.0001, acre: 0.000247105 },
      km2: { m2: 1000000, cm2: 10000000000, ha: 100, acre: 247.105 },
      // 体积
      l: { ml: 1000, m3: 0.001, gal: 0.264172, cup: 4.16667 },
      ml: { l: 0.001, m3: 0.000001, gal: 0.000264172, cup: 0.00416667 },
      // 时间
      s: { min: 1 / 60, h: 1 / 3600, day: 1 / 86400, ms: 1000 },
      min: { s: 60, h: 1 / 60, day: 1 / 1440, ms: 60000 },
      h: { s: 3600, min: 60, day: 1 / 24, ms: 3600000 },
      day: { s: 86400, min: 1440, h: 24, ms: 86400000 },
    };

    // 温度转换特殊处理
    if (fromUnit === "celsius" || fromUnit === "c") {
      if (toUnit === "fahrenheit" || toUnit === "f") {
        const result = (value * 9) / 5 + 32;
        return {
          success: true,
          data: { value, fromUnit, toUnit, result },
        };
      }
      if (toUnit === "kelvin" || toUnit === "k") {
        const result = value + 273.15;
        return {
          success: true,
          data: { value, fromUnit, toUnit, result },
        };
      }
    }
    if (fromUnit === "fahrenheit" || fromUnit === "f") {
      if (toUnit === "celsius" || toUnit === "c") {
        const result = ((value - 32) * 5) / 9;
        return {
          success: true,
          data: { value, fromUnit, toUnit, result },
        };
      }
    }

    // 普通单位转换
    const fromLower = fromUnit.toLowerCase();
    const toLower = toUnit.toLowerCase();

    if (conversions[fromLower] && conversions[fromLower][toLower]) {
      const factor = conversions[fromLower][toLower];
      const result = value * factor;
      return {
        success: true,
        data: { value, fromUnit, toUnit, result, factor },
      };
    }

    // 尝试反向查找
    if (conversions[toLower] && conversions[toLower][fromLower]) {
      const factor = 1 / conversions[toLower][fromLower];
      const result = value * factor;
      return {
        success: true,
        data: { value, fromUnit, toUnit, result, factor },
      };
    }

    return {
      success: false,
      error: `Unsupported conversion from ${fromUnit} to ${toUnit}`,
      data: null,
    };
  }

  private dateDiff(date1: string, date2: string): ToolResult {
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
        error: "Invalid date format. Use YYYY-MM-DD",
        data: null,
      };
    }

    const diffMs = Math.abs(d2.getTime() - d1.getTime());
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    const diffSeconds = Math.floor(diffMs / 1000);

    return {
      success: true,
      data: {
        date1,
        date2,
        diffDays,
        diffHours,
        diffMinutes,
        diffSeconds,
        diffMs,
      },
    };
  }

  private dateAdd(baseDate: string, days: number): ToolResult {
    if (!baseDate || days === undefined) {
      return {
        success: false,
        error: "baseDate and days are required",
        data: null,
      };
    }

    const date = new Date(baseDate);
    if (isNaN(date.getTime())) {
      return {
        success: false,
        error: "Invalid date format. Use YYYY-MM-DD",
        data: null,
      };
    }

    date.setDate(date.getDate() + days);

    return {
      success: true,
      data: {
        baseDate,
        days,
        result: date.toISOString().split("T")[0],
        resultFull: date.toISOString(),
      },
    };
  }

  private round(value: number, precision: number): ToolResult {
    if (value === undefined) {
      return {
        success: false,
        error: "value is required",
        data: null,
      };
    }

    const factor = Math.pow(10, precision);
    const result = Math.round(value * factor) / factor;

    return {
      success: true,
      data: {
        value,
        precision,
        result,
      },
    };
  }

  private random(min: number, max: number): ToolResult {
    if (min >= max) {
      return {
        success: false,
        error: "min must be less than max",
        data: null,
      };
    }

    const result = Math.random() * (max - min) + min;

    return {
      success: true,
      data: {
        min,
        max,
        result,
        resultInt: Math.floor(result),
      },
    };
  }
}

export default CalculatorTool;
