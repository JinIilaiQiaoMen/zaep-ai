"use client";

import { useState, useCallback, useRef, useEffect } from "react";

export interface WorkflowExecution {
  id: string;
  workflowId: string;
  status: "pending" | "running" | "paused" | "completed" | "failed" | "cancelled";
  progress: number;
  currentStep: number;
  totalSteps: number;
  input?: Record<string, any>;
  output?: Record<string, any>;
  errorMessage?: string;
  startedAt?: string;
  completedAt?: string;
  duration?: number;
  triggerType?: string;
  triggerBy?: string;
  logs?: any[];
  steps?: any[];
  metadata?: Record<string, any>;
}

export interface UseWorkflowEngineOptions {
  workflowId: string;
  autoRefresh?: boolean;
  refreshInterval?: number;
}

export function useWorkflowEngine(options: UseWorkflowEngineOptions) {
  const { workflowId, autoRefresh = true, refreshInterval = 3000 } = options;
  const [execution, setExecution] = useState<WorkflowExecution | null>(null);
  const [executions, setExecutions] = useState<WorkflowExecution[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const startExecution = useCallback(async (input?: Record<string, any>) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/workflows/${workflowId}/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", input }),
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || "Failed to start execution");
      }
      await loadExecution(data.data.executionId);
      return data.data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      throw err;
    } finally {
      setLoading(false);
    }
  }, [workflowId]);

  const pauseExecution = useCallback(async (executionId: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/workflows/${workflowId}/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pause", executionId }),
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || "Failed to pause execution");
      }
      await loadExecution(executionId);
      return data.data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      throw err;
    } finally {
      setLoading(false);
    }
  }, [workflowId]);

  const resumeExecution = useCallback(async (executionId: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/workflows/${workflowId}/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "resume", executionId }),
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || "Failed to resume execution");
      }
      await loadExecution(executionId);
      return data.data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      throw err;
    } finally {
      setLoading(false);
    }
  }, [workflowId]);

  const cancelExecution = useCallback(async (executionId: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/workflows/${workflowId}/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", executionId }),
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || "Failed to cancel execution");
      }
      await loadExecution(executionId);
      return data.data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      throw err;
    } finally {
      setLoading(false);
    }
  }, [workflowId]);

  const retryExecution = useCallback(async (executionId: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/workflows/${workflowId}/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "retry", executionId }),
      });
      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || "Failed to retry execution");
      }
      await loadExecution(executionId);
      return data.data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      throw err;
    } finally {
      setLoading(false);
    }
  }, [workflowId]);

  const loadExecution = useCallback(async (executionId: string) => {
    try {
      const res = await fetch(
        `/api/workflows/${workflowId}/execute?executionId=${executionId}&withSteps=true`
      );
      const data = await res.json();
      if (data.success) {
        setExecution(data.data);
        return data.data;
      }
      return null;
    } catch (err) {
      console.error("Failed to load execution:", err);
      return null;
    }
  }, [workflowId]);

  const loadExecutions = useCallback(async (options?: {
    status?: string;
    limit?: number;
    offset?: number;
  }) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (options?.status) params.set("status", options.status);
      if (options?.limit) params.set("limit", String(options.limit));
      if (options?.offset) params.set("offset", String(options.offset));

      const res = await fetch(
        `/api/workflows/${workflowId}/execute?${params.toString()}`
      );
      const data = await res.json();
      if (data.success) {
        setExecutions(data.data);
        return data.data;
      }
      return [];
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load executions");
      return [];
    } finally {
      setLoading(false);
    }
  }, [workflowId]);

  useEffect(() => {
    if (autoRefresh && execution?.status === "running") {
      intervalRef.current = setInterval(() => {
        loadExecution(execution.id);
      }, refreshInterval);
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [autoRefresh, execution?.status, execution?.id, refreshInterval, loadExecution]);

  return {
    execution,
    executions,
    loading,
    error,
    setExecution,
    startExecution,
    pauseExecution,
    resumeExecution,
    cancelExecution,
    retryExecution,
    loadExecution,
    loadExecutions,
  };
}
