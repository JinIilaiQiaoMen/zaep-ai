"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { KnowledgeDetailLayout, ProcessingProgress, buildProcessingSteps } from "@/components/knowledge";
import type { KnowledgeBaseItem, UploadFileItem, UploadFileStatus } from "@/components/knowledge/types";
import { uploadStatusConfig } from "@/components/knowledge/types";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Upload,
  FileText,
  File,
  Loader2,
  X,
  RefreshCw,
} from "lucide-react";
import { cn } from "@/lib/utils";

// 支持的文件扩展名
const ACCEPTED_EXTENSIONS = [
  "pdf", "docx", "doc", "xlsx", "xls", "txt", "md",
  "jpg", "jpeg", "png", "gif", "webp", "bmp",
  "mp4", "avi", "mov",
  "mp3", "wav", "flac", "aac", "m4a",
];

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

export default function UploadPage() {
  const params = useParams();
  const id = params.id as string;

  const [knowledgeBase, setKnowledgeBase] = useState<KnowledgeBaseItem | null>(null);
  const [isLoadingKb, setIsLoadingKb] = useState(true);
  const [uploadFiles, setUploadFiles] = useState<UploadFileItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const fetchKnowledgeBase = useCallback(async () => {
    try {
      setIsLoadingKb(true);
      const res = await fetch("/api/knowledge-bases");
      if (!res.ok) throw new Error("获取知识库信息失败");
      const data = await res.json();
      const kbList = data.data || (Array.isArray(data) ? data : []);
      const kb = kbList.find((k: any) => k.id === id);
      setKnowledgeBase(kb || null);
    } catch (error: any) {
      toast.error(error.message || "获取知识库信息失败");
    } finally {
      setIsLoadingKb(false);
    }
  }, [id]);

  useEffect(() => {
    fetchKnowledgeBase();
  }, [fetchKnowledgeBase]);

  // 验证文件
  const validateFile = (file: File): string | null => {
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (!ext || !ACCEPTED_EXTENSIONS.includes(ext)) {
      return `不支持的文件类型: .${ext}`;
    }
    if (file.size > MAX_FILE_SIZE) {
      return `文件大小超过50MB限制`;
    }
    return null;
  };

  // 添加文件到上传队列
  const addFiles = (files: FileList | File[]) => {
    const newFiles: UploadFileItem[] = [];
    for (const file of files) {
      const error = validateFile(file);
      newFiles.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        status: error ? "failed" : "queued",
        progress: 0,
        error: error || undefined,
      });
    }
    setUploadFiles((prev) => [...prev, ...newFiles]);

    // 自动开始上传 queued 的文件
    newFiles.forEach((item) => {
      if (item.status === "queued") {
        uploadFile(item);
      }
    });
  };

  // 上传单个文件
  const uploadFile = async (item: UploadFileItem) => {
    try {
      // 更新状态为上传中
      setUploadFiles((prev) =>
        prev.map((f) => f.id === item.id ? { ...f, status: "uploading", progress: 10 } : f)
      );

      const formData = new FormData();
      formData.append("file", item.file);
      formData.append("knowledgeBaseId", id);

      // 模拟进度更新
      const progressInterval = setInterval(() => {
        setUploadFiles((prev) =>
          prev.map((f) => {
            if (f.id === item.id && f.status === "uploading" && f.progress < 80) {
              return { ...f, progress: f.progress + 10 };
            }
            return f;
          })
        );
      }, 300);

      const res = await fetch("/api/knowledge-bases/upload-file", {
        method: "POST",
        body: formData,
      });

      clearInterval(progressInterval);

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ error: "上传失败" }));
        throw new Error(errData.error || "上传失败");
      }

      // 更新状态为处理中
      setUploadFiles((prev) =>
        prev.map((f) => f.id === item.id ? { ...f, status: "processing", progress: 90 } : f)
      );

      // 等待一小段时间模拟处理
      await new Promise((r) => setTimeout(r, 1000));

      // 更新状态为完成
      setUploadFiles((prev) =>
        prev.map((f) => f.id === item.id ? { ...f, status: "completed", progress: 100 } : f)
      );

      toast.success(`${item.file.name} 上传成功`);
    } catch (error: any) {
      setUploadFiles((prev) =>
        prev.map((f) =>
          f.id === item.id ? { ...f, status: "failed", error: error.message || "上传失败" } : f
        )
      );
      toast.error(`${item.file.name} 上传失败: ${error.message}`);
    }
  };

  // 重试上传
  const retryUpload = (item: UploadFileItem) => {
    setUploadFiles((prev) =>
      prev.map((f) => f.id === item.id ? { ...f, status: "queued", progress: 0, error: undefined } : f)
    );
    uploadFile(item);
  };

  // 移除文件
  const removeFile = (itemId: string) => {
    setUploadFiles((prev) => prev.filter((f) => f.id !== itemId));
  };

  // 拖拽事件
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files.length > 0) {
      addFiles(e.dataTransfer.files);
    }
  };

  // 文件选择
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      addFiles(e.target.files);
      e.target.value = "";
    }
  };

  // 格式化文件大小
  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // 获取文件图标
  const getFileIcon = (fileName: string) => {
    const ext = fileName.split(".").pop()?.toLowerCase();
    if (["pdf"].includes(ext || "")) return <File className="h-4 w-4 text-red-500" />;
    if (["docx", "doc"].includes(ext || "")) return <FileText className="h-4 w-4 text-blue-500" />;
    if (["xlsx", "xls"].includes(ext || "")) return <FileText className="h-4 w-4 text-green-500" />;
    return <FileText className="h-4 w-4 text-gray-500" />;
  };

  return (
    <KnowledgeDetailLayout
      knowledgeBase={isLoadingKb ? null : knowledgeBase}
      activeTab="upload"
    >
      {/* 拖拽上传区域 */}
      <Card className="mb-6">
        <CardContent className="pt-6">
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={cn(
              "border-2 border-dashed rounded-lg p-12 text-center transition-all duration-200 cursor-pointer",
              isDragging
                ? "border-primary bg-primary/5 scale-[1.02]"
                : "border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/50"
            )}
            onClick={() => document.getElementById("kb-file-input")?.click()}
          >
            <Upload className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-lg font-medium mb-2">
              拖拽文件到此处，或点击选择文件
            </p>
            <p className="text-sm text-muted-foreground">
              支持 PDF、Word、Excel、TXT、Markdown 等格式，单文件最大 50MB，可批量上传
            </p>
            <input
              id="kb-file-input"
              type="file"
              multiple
              accept={ACCEPTED_EXTENSIONS.map((ext) => `.${ext}`).join(",")}
              className="hidden"
              onChange={handleFileSelect}
            />
          </div>
        </CardContent>
      </Card>

      {/* 上传文件列表 */}
      {uploadFiles.length > 0 && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold">上传队列 ({uploadFiles.length} 个文件)</h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setUploadFiles([])}
              >
                清空队列
              </Button>
            </div>
            <div className="space-y-3">
              {uploadFiles.map((item) => {
                const statusConf = uploadStatusConfig[item.status];
                return (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 p-3 rounded-lg border bg-muted/30"
                  >
                    {/* 文件图标 */}
                    <div className="shrink-0">
                      {getFileIcon(item.file.name)}
                    </div>

                    {/* 文件信息 */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm truncate">{item.file.name}</span>
                        <Badge variant="outline" className={cn(statusConf.bgColor, statusConf.color, "text-xs")}>
                          {statusConf.label}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {formatFileSize(item.file.size)}
                      </div>

                      {/* 进度条 */}
                      {(item.status === "uploading" || item.status === "processing") && (
                        <Progress value={item.progress} className="mt-2 h-1.5" />
                      )}

                      {/* 处理进度详情（上传完成/处理中） */}
                      {(item.status === "processing" || item.status === "completed") && (
                        <div className="mt-3">
                          <ProcessingProgress
                            steps={buildProcessingSteps(
                              item.status === "completed" ? "analyzed" : "parsing"
                            )}
                          />
                        </div>
                      )}

                      {/* 错误信息 */}
                      {item.status === "failed" && item.error && (
                        <p className="text-xs text-destructive mt-1">{item.error}</p>
                      )}
                    </div>

                    {/* 操作按钮 */}
                    <div className="shrink-0 flex items-center gap-1">
                      {item.status === "failed" && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => retryUpload(item)}
                          title="重试"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {(item.status === "completed" || item.status === "failed") && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => removeFile(item.id)}
                          title="移除"
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {(item.status === "uploading" || item.status === "processing") && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </KnowledgeDetailLayout>
  );
}
