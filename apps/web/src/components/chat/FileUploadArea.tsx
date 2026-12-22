"use client";

import { useState, useRef, useCallback } from "react";
import {
  Upload,
  X,
  File,
  Image as ImageIcon,
  FileText,
  Table2,
  FileCode2,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Paperclip,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface UploadedFile {
  id: string;
  name: string;
  size: number;
  type: string;
  file: File;
}

interface FileUploadAreaProps {
  onFilesChange?: (files: UploadedFile[]) => void;
  maxFileSize?: number; // in bytes, default 20MB
  className?: string;
}

const ACCEPTED_TYPES = [
  // PDF
  "application/pdf",
  // Word
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  // Excel
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  // CSV
  "text/csv",
  // TXT
  "text/plain",
  // JSON
  "application/json",
  // Images
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/svg+xml",
];

const ACCEPTED_EXTENSIONS = [
  ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".csv",
  ".txt", ".json", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg",
];

function getFileIcon(type: string) {
  if (type.startsWith("image/")) return ImageIcon;
  if (type.includes("pdf")) return FileText;
  if (type.includes("word") || type.includes("document") || type === "text/plain") return FileText;
  if (type.includes("excel") || type.includes("sheet") || type === "text/csv") return Table2;
  if (type === "application/json") return FileCode2;
  return File;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function FileUploadArea({
  onFilesChange,
  maxFileSize = 20 * 1024 * 1024, // 20MB
  className,
}: FileUploadAreaProps) {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback((fileList: FileList | File[]) => {
    const newFiles: UploadedFile[] = [];
    const errors: string[] = [];

    Array.from(fileList).forEach((file) => {
      // Check type
      const ext = file.name.toLowerCase().split(".").pop() || "";
      const isValidType = ACCEPTED_TYPES.includes(file.type) || ACCEPTED_EXTENSIONS.includes(`.${ext}`);
      if (!isValidType) {
        errors.push(`${file.name}: 不支持的文件类型`);
        return;
      }

      // Check size
      if (file.size > maxFileSize) {
        errors.push(`${file.name}: 文件大小超出 ${(maxFileSize / (1024 * 1024)).toFixed(0)}MB 限制`);
        return;
      }

      newFiles.push({
        id: `file_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        name: file.name,
        size: file.size,
        type: file.type || `application/${ext}`,
        file,
      });
    });

    if (errors.length > 0) {
      setError(errors.join("; "));
      setTimeout(() => setError(null), 5000);
    }

    if (newFiles.length > 0) {
      setIsExpanded(true);
      const updated = [...files, ...newFiles];
      setFiles(updated);
      onFilesChange?.(updated);
    }
  }, [files, maxFileSize, onFilesChange]);

  const removeFile = useCallback((id: string) => {
    const updated = files.filter(f => f.id !== id);
    setFiles(updated);
    onFilesChange?.(updated);
    if (updated.length === 0) {
      setIsExpanded(false);
    }
  }, [files, onFilesChange]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) {
      addFiles(e.dataTransfer.files);
    }
  };

  const handleClickUpload = () => {
    fileInputRef.current?.click();
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      addFiles(e.target.files);
      e.target.value = "";
    }
  };

  return (
    <div className={cn("relative", className)}>
      {/* Toggle button when collapsed */}
      {!isExpanded && files.length === 0 && (
        <div
          className={cn(
            "flex items-center gap-2 px-3 py-2 rounded-lg",
            "border border-dashed border-border/50",
            "hover:border-primary/30 hover:bg-primary/[0.03]",
            "cursor-pointer transition-all text-sm text-muted-foreground",
            isDragging && "border-primary/40 bg-primary/[0.05]"
          )}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={handleClickUpload}
        >
          <Paperclip className="h-4 w-4" />
          <span>拖拽或点击上传文件</span>
          <span className="text-[11px] text-muted-foreground/60">
            PDF/Word/Excel/TXT/图片/CSV/JSON · 最大 {(maxFileSize / (1024 * 1024)).toFixed(0)}MB
          </span>
        </div>
      )}

      {/* Expanded file area */}
      {(isExpanded || files.length > 0) && (
        <div
          className={cn(
            "rounded-xl border border-border/50 bg-card/60 overflow-hidden transition-all",
            isDragging && "border-primary/40 bg-primary/[0.05]"
          )}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-3 py-2 bg-muted/30 border-b border-border/30">
            <div className="flex items-center gap-2">
              <Upload className="h-4 w-4 text-primary/70" />
              <span className="text-xs font-medium text-foreground/80">
                已上传 {files.length} 个文件
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs gap-1 text-primary/70 hover:text-primary"
                onClick={handleClickUpload}
              >
                <Upload className="h-3.5 w-3.5" />
                添加
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={() => setIsExpanded(!isExpanded)}
              >
                {isExpanded
                  ? <ChevronUp className="h-3.5 w-3.5 text-muted-foreground" />
                  : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                }
              </Button>
            </div>
          </div>

          {/* File list */}
          {isExpanded && (
            <div className="px-3 py-2 space-y-1.5">
              {files.map((f) => {
                const Icon = getFileIcon(f.type);
                return (
                  <div
                    key={f.id}
                    className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-muted/40 border border-border/30 group hover:border-border/60 transition-colors"
                  >
                    <div className="w-7 h-7 rounded-md bg-background flex items-center justify-center">
                      <Icon className="h-3.5 w-3.5 text-foreground/70" />
                    </div>
                    <span className="text-sm font-medium text-foreground truncate max-w-[200px]">
                      {f.name}
                    </span>
                    <span className="text-xs text-muted-foreground/80">
                      {formatFileSize(f.size)}
                    </span>
                    <button
                      onClick={() => removeFile(f.id)}
                      className="ml-auto opacity-0 group-hover:opacity-100 transition-opacity w-5 h-5 rounded-full hover:bg-muted-foreground/10 flex items-center justify-center"
                    >
                      <X className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                    </button>
                  </div>
                );
              })}

              {files.length === 0 && (
                <div className="text-center py-4">
                  <p className="text-sm text-muted-foreground/60">暂无文件</p>
                </div>
              )}
            </div>
          )}

          {/* Error message */}
          {error && (
            <div className="px-3 py-2 bg-rose-500/[0.08] border-t border-rose-500/20">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-rose-500" />
                <p className="text-xs text-rose-600">{error}</p>
                <button
                  className="ml-auto"
                  onClick={() => setError(null)}
                >
                  <X className="h-3 w-3 text-rose-500 hover:text-rose-700" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        accept={ACCEPTED_TYPES.join(",") + "," + ACCEPTED_EXTENSIONS.join(",")}
        onChange={handleFileInput}
      />
    </div>
  );
}
