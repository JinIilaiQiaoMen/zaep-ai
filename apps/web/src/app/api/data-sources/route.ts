import { parseBody } from "@/lib/api-utils";
import { NextRequest, NextResponse } from "next/server";
import { S3Storage } from "@/lib/coze-compat";
import { dataSourceManager } from "@/storage/database/dataSourceManager";
import { encrypt } from "@/lib/crypto";
import * as xlsx from "xlsx";

/**
 * GET /api/data-sources
 * 获取数据源列表
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type") || undefined;
    const status = searchParams.get("status") || undefined;
    const createdBy = searchParams.get("createdBy") || undefined;

    const dataSources = await dataSourceManager.getAll({ type, status, createdBy });

    return NextResponse.json({
      success: true,
      data: dataSources,
    });
  } catch (error) {
    console.error("[DataSources API] GET error:", error);
    return NextResponse.json(
      { success: false, error: "获取数据源列表失败" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/data-sources
 * 创建数据源（上传文件或连接飞书表格）
 */
export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";
    
    // 文件上传
    if (contentType.includes("multipart/form-data")) {
      return await handleFileUpload(request);
    }
    
    // 飞书表格连接或普通创建
    const body = await parseBody(request);
    
    if (body.type === "feishu") {
      return await handleFeishuConnection(body);
    }
    
    return NextResponse.json(
      { success: false, error: "不支持的数据源类型" },
      { status: 400 }
    );
  } catch (error) {
    console.error("[DataSources API] POST error:", error);
    return NextResponse.json(
      { success: false, error: "创建数据源失败" },
      { status: 500 }
    );
  }
}

/**
 * 处理文件上传
 */
async function handleFileUpload(request: NextRequest): Promise<NextResponse> {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File;
    const name = formData.get("name") as string;
    const description = formData.get("description") as string;
    const createdBy = formData.get("createdBy") as string || "system";

    if (!file) {
      return NextResponse.json(
        { success: false, error: "请上传文件" },
        { status: 400 }
      );
    }

    // 检查文件类型
    const fileName = file.name;
    const ext = fileName.split(".").pop()?.toLowerCase();
    if (!["xlsx", "xls", "csv"].includes(ext || "")) {
      return NextResponse.json(
        { success: false, error: "仅支持 Excel (.xlsx, .xls) 和 CSV 文件" },
        { status: 400 }
      );
    }

    // 读取文件内容
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // 上传到对象存储
    const storage = new S3Storage({
      endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
      accessKey: "",
      secretKey: "",
      bucketName: process.env.COZE_BUCKET_NAME,
      region: "cn-beijing",
    });

    const fileKey = await storage.uploadFile({
      fileContent: buffer,
      fileName: `data-sources/${Date.now()}_${fileName}`,
      contentType: ext === "csv" ? "text/csv" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    // 创建数据源记录
    const dataSource = await dataSourceManager.create({
      name: name || fileName,
      type: "file",
      description,
      fileName,
      filePath: fileKey,
      fileSize: file.size,
      fileType: ext,
      status: "pending",
      createdBy,
    });

    // 异步解析文件
    parseFileAsync(dataSource.id, buffer, ext || "xlsx");

    return NextResponse.json({
      success: true,
      data: dataSource,
      message: "文件上传成功，正在解析中",
    });
  } catch (error) {
    console.error("[DataSources API] File upload error:", error);
    return NextResponse.json(
      { success: false, error: "文件上传失败" },
      { status: 500 }
    );
  }
}

/**
 * 处理飞书表格连接
 */
async function handleFeishuConnection(body: {
  name: string;
  description?: string;
  feishuSpreadsheetUrl: string;
  feishuAppId: string;
  feishuAppSecret: string;
  createdBy?: string;
}): Promise<NextResponse> {
  try {
    const { name, description, feishuSpreadsheetUrl, feishuAppId, feishuAppSecret, createdBy = "system" } = body;

    if (!feishuSpreadsheetUrl || !feishuAppId || !feishuAppSecret) {
      return NextResponse.json(
        { success: false, error: "请提供飞书表格URL、App ID 和 App Secret" },
        { status: 400 }
      );
    }

    // 从 URL 中提取 spreadsheetId 和 sheetId
    const urlMatch = feishuSpreadsheetUrl.match(/\/sheets\/([a-zA-Z0-9]+)(?:\?sheet=([a-zA-Z0-9]+))?/);
    const spreadsheetId = urlMatch?.[1] || "";
    const sheetId = urlMatch?.[2] || "";

    if (!spreadsheetId) {
      return NextResponse.json(
        { success: false, error: "无法从URL中解析出电子表格ID" },
        { status: 400 }
      );
    }

    // 创建数据源记录
    const dataSource = await dataSourceManager.create({
      name: name || "飞书表格",
      type: "feishu",
      description,
      feishuSpreadsheetUrl,
      feishuSpreadsheetId: spreadsheetId,
      feishuSheetId: sheetId,
      feishuAppId,
      // 敏感信息：生产环境应使用加密存储（如 AWS KMS 或 HashiCorp Vault）
      feishuAppSecret: encrypt(feishuAppSecret),
      status: "pending",
      createdBy,
    });

    // 异步同步飞书数据
    syncFeishuDataAsync(dataSource.id, spreadsheetId, sheetId, feishuAppId, feishuAppSecret);

    return NextResponse.json({
      success: true,
      data: dataSource,
      message: "飞书表格连接成功，正在同步数据",
    });
  } catch (error) {
    console.error("[DataSources API] Feishu connection error:", error);
    return NextResponse.json(
      { success: false, error: "连接飞书表格失败" },
      { status: 500 }
    );
  }
}

/**
 * 异步解析文件
 */
async function parseFileAsync(dataSourceId: string, buffer: Buffer, fileType: string): Promise<void> {
  try {
    await dataSourceManager.updateStatus(dataSourceId, "parsing");

    let data: any[] = [];
    let columns: Array<{ name: string; type: string; sampleValues?: any[] }> = [];

    if (fileType === "csv") {
      // 解析 CSV
      const content = buffer.toString("utf-8");
      const lines = content.split("\n").filter(line => line.trim());
      const headers = lines[0].split(",").map(h => h.trim().replace(/"/g, ""));
      
      columns = headers.map(name => ({ name, type: "string" }));
      
      data = lines.slice(1).map(line => {
        const values = line.split(",").map(v => v.trim().replace(/"/g, ""));
        const row: Record<string, any> = {};
        headers.forEach((header, i) => {
          row[header] = values[i];
        });
        return row;
      });

      // 采样值
      columns = columns.map(col => ({
        ...col,
        sampleValues: data.slice(0, 5).map(row => row[col.name]),
      }));
    } else {
      // 解析 Excel
      const workbook = xlsx.read(buffer, { type: "buffer" });
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      
      // 转换为 JSON
      const jsonData = xlsx.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
      
      if (jsonData.length > 0) {
        const headers = jsonData[0].map((h: any) => String(h || "").trim());
        columns = headers.map(name => ({ name, type: "string" }));
        
        data = jsonData.slice(1).map(row => {
          const obj: Record<string, any> = {};
          headers.forEach((header, i) => {
            obj[header] = row[i];
          });
          return obj;
        });

        // 采样值
        columns = columns.map(col => ({
          ...col,
          sampleValues: data.slice(0, 5).map(row => row[col.name]),
        }));
      }
    }

    // 更新数据源
    // 如果数据量小于1000行，直接存储；否则只存储元数据
    const shouldStoreData = data.length <= 1000;
    
    await dataSourceManager.updateData(dataSourceId, {
      rowCount: data.length,
      columnCount: columns.length,
      columns,
      data: shouldStoreData ? data : undefined,
      status: "ready",
    });

  } catch (error) {
    console.error("[DataSources API] Parse file error:", error);
    await dataSourceManager.updateStatus(dataSourceId, "error", String(error));
  }
}

/**
 * 异步同步飞书数据
 */
async function syncFeishuDataAsync(
  dataSourceId: string,
  spreadsheetId: string,
  sheetId: string,
  appId: string,
  appSecret: string
): Promise<void> {
  try {
    await dataSourceManager.updateStatus(dataSourceId, "parsing");

    // 获取 access_token
    const tokenResponse = await fetch(
      "https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
      }
    );

    const tokenData = await tokenResponse.json();
    if (tokenData.code !== 0) {
      throw new Error(tokenData.msg || "获取飞书 token 失败");
    }

    const accessToken = tokenData.tenant_access_token;

    // 获取表格数据
    const url = sheetId
      ? `https://open.feishu.cn/open-apis/sheets/v2/spreadsheets/${spreadsheetId}/values/${sheetId}`
      : `https://open.feishu.cn/open-apis/sheets/v2/spreadsheets/${spreadsheetId}/metainfo`;

    const dataResponse = await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    const dataResult = await dataResponse.json();
    if (dataResult.code !== 0) {
      throw new Error(dataResult.msg || "获取飞书表格数据失败");
    }

    // 解析数据
    let data: any[] = [];
    let columns: Array<{ name: string; type: string; sampleValues?: any[] }> = [];

    if (dataResult.data?.valueRange?.values) {
      const values = dataResult.data.valueRange.values as any[][];
      if (values.length > 0) {
        const headers = values[0].map((h: any) => String(h || "").trim());
        columns = headers.map(name => ({ name, type: "string" }));
        
        data = values.slice(1).map(row => {
          const obj: Record<string, any> = {};
          headers.forEach((header, i) => {
            obj[header] = row[i];
          });
          return obj;
        });

        columns = columns.map(col => ({
          ...col,
          sampleValues: data.slice(0, 5).map(row => row[col.name]),
        }));
      }
    }

    // 更新数据源
    const shouldStoreData = data.length <= 1000;
    
    await dataSourceManager.updateData(dataSourceId, {
      rowCount: data.length,
      columnCount: columns.length,
      columns,
      data: shouldStoreData ? data : undefined,
      status: "ready",
    });

  } catch (error) {
    console.error("[DataSources API] Sync Feishu data error:", error);
    await dataSourceManager.updateStatus(dataSourceId, "error", String(error));
  }
}
