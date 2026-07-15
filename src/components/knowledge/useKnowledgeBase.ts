"use client";

/**
 * 知识库详情页公共数据加载 hook
 *
 * 集中处理：
 *   - 知识库基础信息加载
 *   - 文档数量统计
 *   - 错误处理与重试
 */

import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import type { KnowledgeBaseItem } from "@/components/knowledge/types";

export interface KnowledgeBaseOverview {
  totalDocuments: number;
  totalChunks: number;
  vectorizedChunks: number;
  pendingDocuments: number;
  failedDocuments: number;
  storageSizeBytes: number;
  lastUpdated?: string;
}

interface UseKnowledgeBaseOptions {
  onLoaded?: (kb: KnowledgeBaseItem, overview: KnowledgeBaseOverview) => void;
}

export function useKnowledgeBase(
  id: string,
  options: UseKnowledgeBaseOptions = {}
) {
  const [knowledgeBase, setKnowledgeBase] = useState<KnowledgeBaseItem | null>(null);
  const [overview, setOverview] = useState<KnowledgeBaseOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!id) {
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      setError(null);

      const [kbRes, docsRes] = await Promise.allSettled([
        fetch(`/api/knowledge-bases/${id}`).then((r) => r.json()),
        fetch(`/api/knowledge/documents?knowledgeBaseId=${id}`).then((r) => r.json()),
      ]);

      let kb: KnowledgeBaseItem | null = null;
      if (kbRes.status === "fulfilled" && kbRes.value?.success !== false) {
        kb = kbRes.value?.data || kbRes.value || null;
      } else {
        const listRes = await fetch("/api/knowledge-bases").then((r) => r.json());
        const list = (listRes.data || listRes || []) as KnowledgeBaseItem[];
        kb = list.find((x) => x.id === id) || null;
      }

      if (!kb) {
        setError("未找到指定知识库");
        return;
      }
      setKnowledgeBase(kb);

      const docs: any[] =
        docsRes.status === "fulfilled"
          ? (docsRes.value?.data?.documents || docsRes.value?.documents || [])
          : [];
      const totalChunks = docs.reduce((s, d) => s + (d.totalChunks || 0), 0);
      const vectorizedChunks = docs.reduce(
        (s, d) => s + (d.vectorizedChunks || d.totalChunks || 0),
        0
      );

      const ov: KnowledgeBaseOverview = {
        totalDocuments: docs.length || kb.documentCount || 0,
        totalChunks,
        vectorizedChunks,
        pendingDocuments: docs.filter((d) => d.status === "pending" || d.status === "parsing").length,
        failedDocuments: docs.filter((d) => d.status === "failed").length,
        storageSizeBytes: docs.reduce((s, d) => s + (d.fileSize || 0), 0),
        lastUpdated: kb.updatedAt,
      };
      setOverview(ov);
      options.onLoaded?.(kb, ov);
    } catch (err: any) {
      console.error("加载知识库失败:", err);
      setError(err?.message || "加载知识库失败");
      toast.error("加载知识库失败");
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  return { knowledgeBase, overview, isLoading, error, reload: loadAll };
}
