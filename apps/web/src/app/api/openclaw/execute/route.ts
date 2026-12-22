import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from 'next/server';
import { getAppBaseUrl } from '@/lib/app-url';
import { readFileSync, existsSync, statSync, readdirSync } from 'fs';
import { mkdtemp, rm, writeFile, readFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'path';
import {
  createS3ObjectStorageFromEnv,
  createDefaultStorageObjectRepository,
  S3ObjectNotFoundError,
  sanitizeTempFileName,
  toStorageUri,
  ZAEP_TEMP_DIR_PREFIX,
  type S3ObjectStorage,
} from '@/lib/storage';

const PROJECT_ROOT = process.env.COZE_WORKSPACE_PATH || '/workspace/projects';

// 持久化输出对象的存储定位信息（对象 key 由服务端生成）
const OPENCLAW_PREFIX = 'openclaw';
const OPENCLAW_REF_TYPE = 'openclaw-file';

const ALLOWED_EXECUTE_COMMANDS = ['ls', 'cat', 'pwd', 'echo', 'grep', 'find', 'wc', 'head', 'tail', 'sort', 'uniq'];

function getStorage(): S3ObjectStorage {
  return createS3ObjectStorageFromEnv();
}

/** 把逻辑路径安全化为 storage_objects 业务引用 id（对象 key 仍由服务端生成） */
function sanitizeRefId(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/').replace(/^\/+/, '');
  return normalized.replace(/[^A-Za-z0-9._/-]+/g, '-').slice(0, 200) || 'openclaw-output';
}

function validatePath(filePath: string, allowAbsolute: boolean = false): { valid: boolean; fullPath: string; error?: string } {
  let fullPath: string;
  
  if (path.isAbsolute(filePath)) {
    if (!allowAbsolute) {
      return { valid: false, fullPath: '', error: '不允许使用绝对路径' };
    }
    fullPath = path.normalize(filePath);
  } else {
    fullPath = path.normalize(path.join(PROJECT_ROOT, filePath));
  }
  
  const normalizedRoot = path.normalize(PROJECT_ROOT);
  if (!fullPath.startsWith(normalizedRoot)) {
    return { valid: false, fullPath, error: '路径超出允许范围' };
  }
  
  const dangerousPatterns = ['../', '~/', '..\\', '${', '$(', '|', ';', '&', '&&', '\n', '\r', '\0'];
  for (const pattern of dangerousPatterns) {
    if (filePath.includes(pattern)) {
      return { valid: false, fullPath, error: `路径包含危险字符: ${pattern}` };
    }
  }
  
  return { valid: true, fullPath };
}

function validateExecuteCommand(cmd: string): { valid: boolean; error?: string } {
  const trimmedCmd = cmd.trim();
  
  for (const pattern of ['../', '..\\', '${', '$(', '`', '|', ';', '&', '&&', '||', '\n', '\r', '\0', '>', '>>', '<', '$(', 'rm -rf', 'wget', 'curl']) {
    if (trimmedCmd.toLowerCase().includes(pattern.toLowerCase())) {
      return { valid: false, error: `命令包含禁止的模式: ${pattern}` };
    }
  }
  
  const parts = trimmedCmd.split(/\s+/);
  const baseCommand = parts[0];
  
  if (!ALLOWED_EXECUTE_COMMANDS.includes(baseCommand)) {
    return { valid: false, error: `命令 ${baseCommand} 不在白名单中` };
  }
  
  return { valid: true };
}

function sanitizeGlobPattern(pattern: string): string {
  return pattern.replace(/[^a-zA-Z0-9_*?.\-\/\\]/g, '');
}

function validateFetchUrl(urlString: string): { valid: boolean; error?: string } {
  try {
    const url = new URL(urlString);
    
    const hostname = url.hostname.toLowerCase();
    
    const blockedHostnames = [
      'localhost', '127.0.0.1', '0.0.0.0', '::1',
      '169.254.169.254',
      'metadata.google.internal',
      'metadata.azure.com',
    ];
    
    if (blockedHostnames.some(h => hostname.includes(h))) {
      return { valid: false, error: '不允许访问此主机' };
    }
    
    const privateIpPatterns = [
      /^10\./,
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./,
      /^192\.168\./,
      /^127\./,
      /^169\.254\./,
      /^::1$/,
      /^fc00:/i,
      /^fe80:/i,
    ];
    
    if (privateIpPatterns.some(pattern => pattern.test(hostname))) {
      return { valid: false, error: '不允许访问内网地址' };
    }
    
    if (hostname === 'file' || hostname === 'ftp' || hostname === 'gopher') {
      return { valid: false, error: '不允许访问此协议' };
    }
    
    return { valid: true };
  } catch {
    return { valid: false, error: '无效的URL格式' };
  }
}

// 指令类型定义
type CommandType =
  | 'READ_FILE'
  | 'CREATE_FILE'
  | 'EDIT_FILE'
  | 'DELETE_FILE'
  | 'EXECUTE'
  | 'API_CALL'
  | 'QUERY'
  | 'GLOB_FILE';

interface Command {
  type: CommandType;
  params: Record<string, any>;
}

interface CommandResult {
  command: Command;
  success: boolean;
  data?: any;
  error?: string;
  message?: string;
}

// 指令执行器
class CommandExecutor {
  constructor(private readonly tempDir: string) {}

  async execute(command: Command): Promise<CommandResult> {
    try {
      switch (command.type) {
        case 'READ_FILE':
          return await this.readFile(command);
        case 'CREATE_FILE':
          return await this.createFile(command);
        case 'EDIT_FILE':
          return await this.editFile(command);
        case 'DELETE_FILE':
          return await this.deleteFile(command);
        case 'EXECUTE':
          return await this.executeCommand(command);
        case 'API_CALL':
          return await this.apiCall(command);
        case 'QUERY':
          return await this.query(command);
        case 'GLOB_FILE':
          return await this.globFile(command);
        default:
          return {
            command,
            success: false,
            error: `未知指令类型: ${command.type}`,
          };
      }
    } catch (error) {
      return {
        command,
        success: false,
        error: error instanceof Error ? error.message : '执行失败',
      };
    }
  }

  private async readFile(command: Command): Promise<CommandResult> {
    const { path: filePath, startLine, endLine } = command.params;

    if (!filePath) {
      return {
        command,
        success: false,
        error: '缺少文件路径',
      };
    }

    const pathValidation = validatePath(filePath);
    if (!pathValidation.valid) {
      return {
        command,
        success: false,
        error: pathValidation.error,
      };
    }

    try {
      if (!existsSync(pathValidation.fullPath)) {
        return {
          command,
          success: false,
          error: `文件不存在: ${filePath}`,
        };
      }

      const stat = statSync(pathValidation.fullPath);
      if (stat.isDirectory()) {
        return {
          command,
          success: false,
          error: '路径指向目录而非文件',
        };
      }

      const content = readFileSync(pathValidation.fullPath, 'utf-8');
      const lines = content.split('\n');

      if (startLine && endLine) {
        const start = Math.max(1, startLine);
        const end = Math.min(lines.length, endLine);
        const slice = lines.slice(start - 1, end);
        return {
          command,
          success: true,
          data: slice.join('\n'),
          message: `已读取文件行 ${start}-${end}: ${filePath}`,
        };
      }

      const truncated = lines.slice(0, 200).join('\n');
      return {
        command,
        success: true,
        data: truncated,
        message: `已读取文件: ${filePath}`,
      };
    } catch (error) {
      return {
        command,
        success: false,
        error: error instanceof Error ? error.message : '读取文件失败',
      };
    }
  }

  private async createFile(command: Command): Promise<CommandResult> {
    const { path: filePath, content, append = false, persistent = false } = command.params;

    if (!filePath || content === undefined) {
      return {
        command,
        success: false,
        error: '缺少文件路径或内容',
      };
    }

    // 需要持久化的输出 → S3
    if (persistent) {
      try {
        const storage = getStorage();
        const originalName = (filePath.split(/[\\/]/).pop() ?? filePath).trim() || 'openclaw-output';
        const stored = await storage.uploadObject({
          data: Buffer.from(String(content), 'utf8'),
          originalName,
          contentType: 'application/octet-stream',
          prefix: OPENCLAW_PREFIX,
          refType: OPENCLAW_REF_TYPE,
          refId: sanitizeRefId(filePath),
        });
        return {
          command,
          success: true,
          data: { storageKey: stored.key, storageUri: toStorageUri(stored.bucket, stored.key) },
          message: `已创建持久化文件: ${filePath}`,
        };
      } catch (error) {
        return {
          command,
          success: false,
          error: error instanceof Error ? error.message : '持久化文件写入失败',
        };
      }
    }

    // 瞬时脚本/日志 → os.tmpdir()（POST 结束 finally 清理）
    try {
      const fullPath = path.join(this.tempDir, sanitizeTempFileName(filePath));
      if (append) {
        await writeFile(fullPath, String(content), { flag: 'a' });
      } else {
        await writeFile(fullPath, String(content));
      }

      return {
        command,
        success: true,
        data: { tempPath: fullPath },
        message: append ? `已追加临时内容: ${filePath}` : `已创建临时文件: ${filePath}`,
      };
    } catch (error) {
      return {
        command,
        success: false,
        error: error instanceof Error ? error.message : '创建临时文件失败',
      };
    }
  }

  private async editFile(command: Command): Promise<CommandResult> {
    const { path: filePath, oldContent, newContent, limit = 1, persistent = false } = command.params;

    if (!filePath || !oldContent || newContent === undefined) {
      return {
        command,
        success: false,
        error: '缺少必要参数',
      };
    }

    const maxLimit = limit === -1 ? Infinity : limit;

    // 持久化 → S3 读改写
    if (persistent) {
      try {
        const storage = getStorage();
        const repository = createDefaultStorageObjectRepository();
        if (!repository) {
          return { command, success: false, error: '未配置数据库，无法读取持久化文件' };
        }
        const records = await repository.findByBusinessRef(OPENCLAW_REF_TYPE, sanitizeRefId(filePath));
        if (records.length === 0) {
          return { command, success: false, error: `文件不存在: ${filePath}` };
        }
        const latest = records[records.length - 1];
        let content: string;
        try {
          const body = await storage.getObject(latest.key);
          content = body.body.toString('utf8');
        } catch (error) {
          if (error instanceof S3ObjectNotFoundError) {
            return { command, success: false, error: `文件不存在: ${filePath}` };
          }
          throw error;
        }

        let newContentStr = content;
        let count = 0;
        let index = content.indexOf(oldContent);
        while (index !== -1 && count < maxLimit) {
          newContentStr = newContentStr.slice(0, index) + newContent + newContentStr.slice(index + oldContent.length);
          count++;
          index = newContentStr.indexOf(oldContent);
        }
        if (count === 0) {
          return { command, success: false, error: '未找到要替换的内容' };
        }

        const stored = await storage.uploadObject({
          data: Buffer.from(newContentStr, 'utf8'),
          originalName: (filePath.split(/[\\/]/).pop() ?? filePath).trim() || 'openclaw-output',
          contentType: 'application/octet-stream',
          prefix: OPENCLAW_PREFIX,
          refType: OPENCLAW_REF_TYPE,
          refId: sanitizeRefId(filePath),
        });
        return {
          command,
          success: true,
          data: { storageKey: stored.key },
          message: `已修改文件: ${filePath} (替换了 ${count} 处)`,
        };
      } catch (error) {
        return { command, success: false, error: error instanceof Error ? error.message : '修改文件失败' };
      }
    }

    // 瞬时 → tmpdir
    try {
      const fullPath = path.join(this.tempDir, sanitizeTempFileName(filePath));
      let content: string;
      try {
        content = await readFile(fullPath, 'utf8');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          return { command, success: false, error: `文件不存在: ${filePath}` };
        }
        throw error;
      }

      let newContentStr = content;
      let count = 0;
      let index = content.indexOf(oldContent);
      while (index !== -1 && count < maxLimit) {
        newContentStr = newContentStr.slice(0, index) + newContent + newContentStr.slice(index + oldContent.length);
        count++;
        index = newContentStr.indexOf(oldContent);
      }
      if (count === 0) {
        return { command, success: false, error: '未找到要替换的内容' };
      }

      await writeFile(fullPath, newContentStr);

      return {
        command,
        success: true,
        message: `已修改文件: ${filePath} (替换了 ${count} 处)`,
      };
    } catch (error) {
      return { command, success: false, error: error instanceof Error ? error.message : '修改文件失败' };
    }
  }

  private async deleteFile(command: Command): Promise<CommandResult> {
    const { path: filePath, persistent = false } = command.params;

    if (!filePath) {
      return {
        command,
        success: false,
        error: '缺少文件路径',
      };
    }

    // 持久化 → 删除 S3 对象
    if (persistent) {
      try {
        const storage = getStorage();
        const repository = createDefaultStorageObjectRepository();
        if (!repository) {
          return { command, success: false, error: '未配置数据库，无法删除持久化文件' };
        }
        const records = await repository.findByBusinessRef(OPENCLAW_REF_TYPE, sanitizeRefId(filePath));
        if (records.length === 0) {
          return { command, success: false, error: `文件不存在: ${filePath}` };
        }
        for (const record of records) {
          try {
            await storage.deleteObject(record.key);
          } catch (error) {
            if (!(error instanceof S3ObjectNotFoundError)) throw error;
          }
        }
        return { command, success: true, message: `已删除文件: ${filePath}` };
      } catch (error) {
        return { command, success: false, error: error instanceof Error ? error.message : '删除文件失败' };
      }
    }

    // 瞬时 → 删除 tmpdir 文件
    try {
      const fullPath = path.join(this.tempDir, sanitizeTempFileName(filePath));
      try {
        await unlink(fullPath);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          return { command, success: false, error: `文件不存在: ${filePath}` };
        }
        throw error;
      }
      return { command, success: true, message: `已删除文件: ${filePath}` };
    } catch (error) {
      return { command, success: false, error: error instanceof Error ? error.message : '删除文件失败' };
    }
  }

  private async executeCommand(command: Command): Promise<CommandResult> {
    const { command: cmd, background = false, timeout = 5000 } = command.params;

    if (!cmd) {
      return {
        command,
        success: false,
        error: '缺少命令',
      };
    }

    const cmdValidation = validateExecuteCommand(cmd);
    if (!cmdValidation.valid) {
      return {
        command,
        success: false,
        error: cmdValidation.error,
      };
    }

    return {
      command,
      success: false,
      error: 'EXECUTE 命令已被禁用以确保系统安全',
    };
  }

  private async apiCall(command: Command): Promise<CommandResult> {
    const { method, endpoint, body } = command.params;

    if (!method || !endpoint) {
      return {
        command,
        success: false,
        error: '缺少方法或端点',
      };
    }

    try {
      const url = `${getAppBaseUrl()}${endpoint}`;
      const options: RequestInit = {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
      };

      if (body) {
        options.body = JSON.stringify(body);
      }

      const response = await fetch(url, options);
      const data = await response.json();

      return {
        command,
        success: response.ok,
        data,
        message: `API 调用完成: ${method} ${endpoint}`,
      };
    } catch (error) {
      return {
        command,
        success: false,
        error: error instanceof Error ? error.message : 'API 调用失败',
      };
    }
  }

  private async query(command: Command): Promise<CommandResult> {
    const { type, params } = command.params;

    if (!type) {
      return {
        command,
        success: false,
        error: '缺少查询类型',
      };
    }

    try {
      const queryMap: Record<string, string> = {
        agent: '/api/agents',
        agents: '/api/agents',
        task: '/api/tasks',
        tasks: '/api/tasks',
        'knowledge-base': '/api/knowledge-bases',
        'knowledge-bases': '/api/knowledge-bases',
      };

      const endpoint = queryMap[type];
      if (!endpoint) {
        return {
          command,
          success: false,
          error: `不支持的查询类型: ${type}`,
        };
      }

      const url = new URL(`${getAppBaseUrl()}${endpoint}`);
      if (params) {
        Object.entries(params).forEach(([key, value]) => {
          url.searchParams.append(key, String(value));
        });
      }

      const response = await fetch(url.toString());
      const data = await response.json();

      return {
        command,
        success: response.ok,
        data,
        message: `查询完成: ${type}`,
      };
    } catch (error) {
      return {
        command,
        success: false,
        error: error instanceof Error ? error.message : '查询失败',
      };
    }
  }

  private async globFile(command: Command): Promise<CommandResult> {
    const { pattern, basePath } = command.params;

    if (!pattern) {
      return {
        command,
        success: false,
        error: '缺少文件匹配模式',
      };
    }

    const sanitizedPattern = sanitizeGlobPattern(pattern);
    if (sanitizedPattern.length < pattern.length) {
      return {
        command,
        success: false,
        error: '文件匹配模式包含非法字符',
      };
    }

    try {
      let searchPath: string;
      if (basePath) {
        const baseValidation = validatePath(basePath);
        if (!baseValidation.valid) {
          return {
            command,
            success: false,
            error: baseValidation.error,
          };
        }
        searchPath = baseValidation.fullPath;
      } else {
        searchPath = PROJECT_ROOT;
      }

      const files: string[] = [];
      const maxDepth = 5;
      const maxFiles = 200;

      const searchDir = (dir: string, pattern: string, depth: number) => {
        if (depth > maxDepth || files.length >= maxFiles) return;
        
        try {
          const items = readdirSync(dir);
          
          for (const item of items) {
            if (files.length >= maxFiles) return;
            
            const fullPath = path.join(dir, item);
            
            try {
              const stat = statSync(fullPath);
              
              if (stat.isDirectory()) {
                searchDir(fullPath, pattern, depth + 1);
              } else {
                const regex = new RegExp('^' + pattern.replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
                if (regex.test(item)) {
                  const relativePath = fullPath.replace(PROJECT_ROOT + path.sep, '');
                  if (relativePath.startsWith(PROJECT_ROOT)) {
                    files.push(relativePath);
                  }
                }
              }
            } catch {
            }
          }
        } catch {
        }
      };

      searchDir(searchPath, sanitizedPattern, 0);

      return {
        command,
        success: true,
        data: files,
        message: `找到 ${files.length} 个文件`,
      };
    } catch (error) {
      return {
        command,
        success: false,
        error: error instanceof Error ? error.message : '查找文件失败',
      };
    }
  }
}

// POST /api/openclaw/execute - 执行 OpenClaw 指令
export async function POST(request: NextRequest) {
  let tempDir: string | null = null;
  try {
    const body = await parseBody(request);
    const { commands, apiKey } = body;

    // 验证 API Key
    if (!apiKey) {
      return NextResponse.json(
        {
          success: false,
          error: '缺少 API Key',
        },
        { status: 401 }
      );
    }

    if (!commands || !Array.isArray(commands)) {
      return NextResponse.json(
        {
          success: false,
          error: '缺少指令列表或格式不正确',
        },
        { status: 400 }
      );
    }

    // 瞬时脚本/日志的临时目录（请求结束 finally 清理）
    tempDir = await mkdtemp(path.join(tmpdir(), ZAEP_TEMP_DIR_PREFIX));

    // 创建执行器
    const executor = new CommandExecutor(tempDir);
    const results: CommandResult[] = [];

    // 执行所有指令
    for (const command of commands) {
      const result = await executor.execute(command);
      results.push(result);

      // 如果某个指令失败，可以选择停止执行或继续
      if (!result.success) {
        console.error(`指令执行失败: ${command.type}`, result.error);
      }
    }

    // 返回结果
    return NextResponse.json({
      success: true,
      results,
      summary: {
        total: results.length,
        success: results.filter(r => r.success).length,
        failed: results.filter(r => !r.success).length,
      },
    });
  } catch (error) {
    console.error('执行 OpenClaw 指令失败:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : '执行失败',
      },
      { status: 500 }
    );
  } finally {
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}
