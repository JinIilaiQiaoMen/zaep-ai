/**
 * 文件操作工具
 * 
 * 提供文件读写、目录操作等功能
 */

import { Tool, ToolParameters, ToolResult } from "../types";
import * as fs from "fs";
import * as path from "path";

export class FileTool implements Tool {
  name = "file_operations";
  description = "文件和目录操作工具，支持读写文件、列出目录、检查文件存在等";
  version = "1.0.0";
  category = "file";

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
        description: "操作类型：read、write、append、delete、exists、list_dir、mkdir、stat",
        enum: ["read", "write", "append", "delete", "exists", "list_dir", "mkdir", "stat"],
      },
      filePath: {
        type: "string",
        description: "文件或目录路径",
      },
      content: {
        type: "string",
        description: "要写入的内容（用于 write 和 append 操作）",
      },
      encoding: {
        type: "string",
        description: "文件编码，默认 utf-8",
        default: "utf-8",
      },
      recursive: {
        type: "boolean",
        description: "是否递归创建目录（用于 mkdir 操作）",
        default: true,
      },
    },
    required: ["operation", "filePath"],
  };

  async execute(params: Record<string, any>): Promise<ToolResult> {
    const { operation, filePath, content, encoding = "utf-8", recursive = true } = params;

    if (!filePath) {
      return {
        success: false,
        error: "filePath is required",
        data: null,
      };
    }

    try {
      switch (operation) {
        case "read":
          return this.readFile(filePath, encoding);

        case "write":
          return this.writeFile(filePath, content || "", encoding);

        case "append":
          return this.appendFile(filePath, content || "", encoding);

        case "delete":
          return this.deleteFile(filePath);

        case "exists":
          return this.fileExists(filePath);

        case "list_dir":
          return this.listDirectory(filePath);

        case "mkdir":
          return this.makeDirectory(filePath, recursive);

        case "stat":
          return this.getFileStat(filePath);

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

  private readFile(filePath: string, encoding: string): ToolResult {
    const content = fs.readFileSync(filePath, encoding as BufferEncoding);
    return {
      success: true,
      data: {
        content,
        size: content.length,
        encoding,
      },
    };
  }

  private writeFile(filePath: string, content: string, encoding: string): ToolResult {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    fs.writeFileSync(filePath, content, encoding as BufferEncoding);
    return {
      success: true,
      data: {
        filePath,
        size: content.length,
        encoding,
      },
    };
  }

  private appendFile(filePath: string, content: string, encoding: string): ToolResult {
    fs.appendFileSync(filePath, content, encoding as BufferEncoding);
    return {
      success: true,
      data: {
        filePath,
        appendedSize: content.length,
      },
    };
  }

  private deleteFile(filePath: string): ToolResult {
    if (fs.existsSync(filePath)) {
      const stat = fs.statSync(filePath);
      if (stat.isDirectory()) {
        fs.rmSync(filePath, { recursive: true, force: true });
      } else {
        fs.unlinkSync(filePath);
      }
    }
    return {
      success: true,
      data: {
        filePath,
        deleted: true,
      },
    };
  }

  private fileExists(filePath: string): ToolResult {
    const exists = fs.existsSync(filePath);
    let type: string | null = null;

    if (exists) {
      const stat = fs.statSync(filePath);
      type = stat.isDirectory() ? "directory" : "file";
    }

    return {
      success: true,
      data: {
        exists,
        type,
        filePath,
      },
    };
  }

  private listDirectory(dirPath: string): ToolResult {
    if (!fs.existsSync(dirPath)) {
      return {
        success: false,
        error: `Directory not found: ${dirPath}`,
        data: null,
      };
    }

    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    const files = entries.map((entry) => ({
      name: entry.name,
      type: entry.isDirectory() ? "directory" : "file",
      isDirectory: entry.isDirectory(),
      isFile: entry.isFile(),
    }));

    return {
      success: true,
      data: {
        directory: dirPath,
        total: files.length,
        files: files.filter((f) => f.isFile),
        directories: files.filter((f) => f.isDirectory),
      },
    };
  }

  private makeDirectory(dirPath: string, recursive: boolean): ToolResult {
    fs.mkdirSync(dirPath, { recursive });
    return {
      success: true,
      data: {
        directory: dirPath,
        recursive,
        created: true,
      },
    };
  }

  private getFileStat(filePath: string): ToolResult {
    if (!fs.existsSync(filePath)) {
      return {
        success: false,
        error: `File not found: ${filePath}`,
        data: null,
      };
    }

    const stat = fs.statSync(filePath);
    return {
      success: true,
      data: {
        filePath,
        type: stat.isDirectory() ? "directory" : "file",
        size: stat.size,
        createdAt: stat.birthtime.toISOString(),
        modifiedAt: stat.mtime.toISOString(),
        accessedAt: stat.atime.toISOString(),
        isDirectory: stat.isDirectory(),
        isFile: stat.isFile(),
      },
    };
  }
}

export default FileTool;
