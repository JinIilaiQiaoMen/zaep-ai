"use client";

import { useState, useEffect, useCallback, useRef } from "react";

export interface AutoSaveOptions<T> {
  key: string;
  data: T;
  debounceMs?: number;
  storageType?: "localStorage" | "sessionStorage";
  onSave?: (data: T) => void;
  onError?: (error: Error) => void;
  version?: string;
}

export interface AutoSaveResult<T> {
  savedData: T | null;
  lastSaved: Date | null;
  isSaving: boolean;
  error: Error | null;
  save: (data?: T) => void;
  clear: () => void;
  recovery: () => T | null;
}

export function useAutoSave<T>({
  key,
  data,
  debounceMs = 1000,
  storageType = "localStorage",
  onSave,
  onError,
  version = "1.0",
}: AutoSaveOptions<T>): AutoSaveResult<T> {
  const [savedData, setSavedData] = useState<T | null>(null);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const dataRef = useRef<T>(data);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const getStorage = useCallback(() => {
    if (typeof window === "undefined") return null;
    return storageType === "localStorage" ? window.localStorage : window.sessionStorage;
  }, [storageType]);

  const save = useCallback((dataToSave?: T) => {
    const dataToStore = dataToSave !== undefined ? dataToSave : dataRef.current;

    try {
      const storage = getStorage();
      if (!storage) return;

      const storageKey = `autosave_${version}_${key}`;
      const payload = {
        data: dataToStore,
        timestamp: Date.now(),
        version,
      };
      storage.setItem(storageKey, JSON.stringify(payload));
      setSavedData(dataToStore);
      setLastSaved(new Date());
      setError(null);
      onSave?.(dataToStore);
    } catch (err) {
      const error = err instanceof Error ? err : new Error("保存失败");
      setError(error);
      onError?.(error);
    }
  }, [key, version, getStorage, onSave, onError]);

  const debouncedSave = useCallback((dataToSave?: T) => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    setIsSaving(true);
    timeoutRef.current = setTimeout(() => {
      save(dataToSave);
      setIsSaving(false);
    }, debounceMs);
  }, [debounceMs, save]);

  const clear = useCallback(() => {
    try {
      const storage = getStorage();
      if (!storage) return;
      const storageKey = `autosave_${version}_${key}`;
      storage.removeItem(storageKey);
      setSavedData(null);
      setLastSaved(null);
      setError(null);
    } catch (err) {
      const error = err instanceof Error ? err : new Error("清除失败");
      setError(error);
    }
  }, [key, version, getStorage]);

  const recovery = useCallback((): T | null => {
    try {
      const storage = getStorage();
      if (!storage) return null;

      const storageKey = `autosave_${version}_${key}`;
      const stored = storage.getItem(storageKey);

      if (!stored) {
        return null;
      }

      const payload = JSON.parse(stored);
      if (payload.version !== version) {
        clear();
        return null;
      }

      return payload.data;
    } catch {
      return null;
    }
  }, [key, version, getStorage, clear]);

  useEffect(() => {
    debouncedSave(data);
  }, [data, debouncedSave]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  return {
    savedData,
    lastSaved,
    isSaving,
    error,
    save,
    clear,
    recovery,
  };
}

export function useDataRecovery<T>({
  key,
  storageType = "localStorage",
  version = "1.0",
  onRecovery,
}: {
  key: string;
  storageType?: "localStorage" | "sessionStorage";
  version?: string;
  onRecovery?: (data: T) => void;
}): {
  recoveredData: T | null;
  isRecovering: boolean;
  clearRecovery: () => void;
  recoveryTimestamp: Date | null;
} {
  const [recoveredData, setRecoveredData] = useState<T | null>(null);
  const [isRecovering, setIsRecovering] = useState(true);
  const [recoveryTimestamp, setRecoveryTimestamp] = useState<Date | null>(null);

  const getStorage = useCallback(() => {
    if (typeof window === "undefined") return null;
    return storageType === "localStorage" ? window.localStorage : window.sessionStorage;
  }, [storageType]);

  useEffect(() => {
    const recover = () => {
      try {
        const storage = getStorage();
        if (!storage) {
          setIsRecovering(false);
          return;
        }

        const storageKey = `autosave_${version}_${key}`;
        const stored = storage.getItem(storageKey);

        if (stored) {
          const payload = JSON.parse(stored);
          if (payload.version === version && payload.data) {
            setRecoveredData(payload.data);
            setRecoveryTimestamp(new Date(payload.timestamp));
            onRecovery?.(payload.data);
          }
        }
      } catch (err) {
        console.error("[DataRecovery] Failed to recover data:", err);
      } finally {
        setIsRecovering(false);
      }
    };

    recover();
  }, [key, version, getStorage, onRecovery]);

  const clearRecovery = useCallback(() => {
    try {
      const storage = getStorage();
      if (!storage) return;
      const storageKey = `autosave_${version}_${key}`;
      storage.removeItem(storageKey);
      setRecoveredData(null);
      setRecoveryTimestamp(null);
    } catch (err) {
      console.error("[DataRecovery] Failed to clear recovery data:", err);
    }
  }, [key, version, getStorage]);

  return {
    recoveredData,
    isRecovering,
    clearRecovery,
    recoveryTimestamp,
  };
}

export function useFormAutoSave<T extends Record<string, any>>({
  formKey,
  initialData,
  debounceMs = 1000,
  storageType = "localStorage",
}: {
  formKey: string;
  initialData: T;
  debounceMs?: number;
  storageType?: "localStorage" | "sessionStorage";
}) {
  const [formData, setFormData] = useState<T>(initialData);
  const [isDirty, setIsDirty] = useState(false);

  const { savedData, lastSaved, isSaving, save, clear, recovery } = useAutoSave<T>({
    key: formKey,
    data: formData,
    debounceMs,
    storageType,
  });

  const updateField = useCallback(<K extends keyof T>(field: K, value: T[K]) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    setIsDirty(true);
  }, []);

  const resetForm = useCallback((data?: T) => {
    const newData = data || initialData;
    setFormData(newData);
    setIsDirty(false);
    save(newData);
  }, [initialData, save]);

  return {
    formData,
    setFormData,
    isDirty,
    savedData,
    lastSaved,
    isSaving,
    updateField,
    saveForm: () => save(formData),
    resetForm,
    clearForm: clear,
    recoverForm: recovery,
  };
}