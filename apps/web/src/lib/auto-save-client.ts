"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface AutoSaveOptions<T> {
  key: string;
  data: T;
  debounceMs?: number;
  storageType?: "localStorage" | "sessionStorage";
  serverSync?: boolean;
  serverEndpoint?: string;
  userId?: string;
  version?: string;
  expiresInMs?: number;
  onSave?: (data: T) => void;
  onLoad?: (data: T) => void;
  onError?: (error: Error) => void;
}

export interface AutoSaveState<T> {
  data: T | null;
  lastSaved: Date | null;
  isSaving: boolean;
  isLoaded: boolean;
  error: Error | null;
  hasPendingChanges: boolean;
}

export interface AutoSaveActions<T> {
  save: () => void;
  load: () => T | null;
  clear: () => void;
  updateData: (data: T) => void;
  forceSync: () => Promise<void>;
}

type AutoSaveHookResult<T> = [AutoSaveState<T>, AutoSaveActions<T>];

const API_ENDPOINT = "/api/auto-save";

export function useAutoSave<T>({
  key,
  data,
  debounceMs = 1000,
  storageType = "localStorage",
  serverSync = false,
  serverEndpoint,
  userId,
  version = "1.0",
  expiresInMs,
  onSave,
  onLoad,
  onError,
}: AutoSaveOptions<T>): AutoSaveHookResult<T> {
  const [state, setState] = useState<AutoSaveState<T>>({
    data: null,
    lastSaved: null,
    isSaving: false,
    isLoaded: false,
    error: null,
    hasPendingChanges: false,
  });

  const dataRef = useRef<T>(data);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastSavedDataRef = useRef<string | null>(null);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const getStorage = useCallback(() => {
    if (typeof window === "undefined") return null;
    return storageType === "localStorage" ? window.localStorage : window.sessionStorage;
  }, [storageType]);

  const getStorageKey = useCallback(() => {
    return `autosave_${version}_${key}`;
  }, [key, version]);

  const getSavedData = useCallback((): { data: T; timestamp: number } | null => {
    try {
      const storage = getStorage();
      if (!storage) return null;

      const saved = storage.getItem(getStorageKey());
      if (!saved) return null;

      const parsed = JSON.parse(saved);
      if (parsed.version !== version) {
        storage.removeItem(getStorageKey());
        return null;
      }

      return {
        data: parsed.data,
        timestamp: parsed.timestamp,
      };
    } catch {
      return null;
    }
  }, [getStorage, getStorageKey, version]);

  const saveToStorage = useCallback((dataToSave: T) => {
    try {
      const storage = getStorage();
      if (!storage) return;

      const payload = {
        data: dataToSave,
        timestamp: Date.now(),
        version,
      };

      storage.setItem(getStorageKey(), JSON.stringify(payload));
      lastSavedDataRef.current = JSON.stringify(dataToSave);

      setState((prev) => ({
        ...prev,
        data: dataToSave,
        lastSaved: new Date(),
        isSaving: false,
        error: null,
        hasPendingChanges: false,
      }));

      onSave?.(dataToSave);
    } catch (err) {
      const error = err instanceof Error ? err : new Error("保存失败");
      setState((prev) => ({ ...prev, error, isSaving: false }));
      onError?.(error);
    }
  }, [getStorage, getStorageKey, version, onSave, onError]);

  const saveToServer = useCallback(async (dataToSave: T): Promise<boolean> => {
    if (!serverSync) return true;

    const endpoint = serverEndpoint || API_ENDPOINT;
    const payload = {
      key,
      data: dataToSave,
      userId,
      version,
      expiresInMs,
    };

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`Server responded with ${response.status}`);
      }

      return true;
    } catch (err) {
      console.error("[AutoSave] Server sync failed:", err);
      return false;
    }
  }, [serverSync, serverEndpoint, key, userId, version, expiresInMs]);

  const save = useCallback(async (dataToSave?: T) => {
    const dataToSaveFinal = dataToSave !== undefined ? dataToSave : dataRef.current;
    const dataString = JSON.stringify(dataToSaveFinal);

    if (dataString === lastSavedDataRef.current) {
      return;
    }

    setState((prev) => ({ ...prev, isSaving: true }));

    saveToStorage(dataToSaveFinal);

    if (serverSync) {
      await saveToServer(dataToSaveFinal);
    }
  }, [saveToStorage, saveToServer, serverSync]);

  const debouncedSave = useCallback((dataToSave?: T) => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    setState((prev) => ({ ...prev, isSaving: true, hasPendingChanges: true }));

    timeoutRef.current = setTimeout(() => {
      save(dataToSave);
    }, debounceMs);
  }, [debounceMs, save]);

  const load = useCallback((): T | null => {
    try {
      const saved = getSavedData();
      if (!saved) {
        setState((prev) => ({ ...prev, isLoaded: true }));
        return null;
      }

      setState((prev) => ({
        ...prev,
        data: saved.data,
        lastSaved: new Date(saved.timestamp),
        isLoaded: true,
        hasPendingChanges: false,
      }));

      lastSavedDataRef.current = JSON.stringify(saved.data);
      onLoad?.(saved.data);

      return saved.data;
    } catch (err) {
      const error = err instanceof Error ? err : new Error("加载失败");
      setState((prev) => ({ ...prev, error, isLoaded: true }));
      onError?.(error);
      return null;
    }
  }, [getSavedData, onLoad, onError]);

  const clear = useCallback(() => {
    try {
      const storage = getStorage();
      if (storage) {
        storage.removeItem(getStorageKey());
      }
      lastSavedDataRef.current = null;
      setState({
        data: null,
        lastSaved: null,
        isSaving: false,
        isLoaded: true,
        error: null,
        hasPendingChanges: false,
      });
    } catch (err) {
      const error = err instanceof Error ? err : new Error("清除失败");
      setState((prev) => ({ ...prev, error }));
    }
  }, [getStorage, getStorageKey]);

  const updateData = useCallback((newData: T) => {
    debouncedSave(newData);
  }, [debouncedSave]);

  const forceSync = useCallback(async () => {
    if (!serverSync || !dataRef.current) return;
    await saveToServer(dataRef.current);
  }, [serverSync, saveToServer]);

  useEffect(() => {
    const saved = getSavedData();
    if (saved) {
      setState((prev) => ({
        ...prev,
        data: saved.data,
        lastSaved: new Date(saved.timestamp),
        isLoaded: true,
        hasPendingChanges: false,
      }));
      lastSavedDataRef.current = JSON.stringify(saved.data);
      onLoad?.(saved.data);
    } else {
      setState((prev) => ({ ...prev, isLoaded: true }));
    }
  }, [getSavedData, onLoad]);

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

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleBeforeUnload = () => {
      if (state.hasPendingChanges && dataRef.current) {
        const storage = getStorage();
        if (storage) {
          const payload = {
            data: dataRef.current,
            timestamp: Date.now(),
            version,
          };
          storage.setItem(getStorageKey(), JSON.stringify(payload));
        }
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [state.hasPendingChanges, getStorage, getStorageKey, version]);

  const actions: AutoSaveActions<T> = {
    save: () => save(),
    load: () => load(),
    clear,
    updateData,
    forceSync,
  };

  return [state, actions];
}

export function createAutoSaveService<T>(
  options: Omit<AutoSaveOptions<T>, "data">
) {
  let dataRef: T | null = null;
  let saveTimeout: NodeJS.Timeout | null = null;
  let lastSaved: string | null = null;

  const getStorage = () => {
    return options.storageType === "localStorage"
      ? window.localStorage
      : window.sessionStorage;
  };

  const getStorageKey = () => `autosave_${options.version}_${options.key}`;

  const saveToStorage = (data: T) => {
    const storage = getStorage();
    if (!storage) return;

    const payload = {
      data,
      timestamp: Date.now(),
      version: options.version,
    };

    storage.setItem(getStorageKey(), JSON.stringify(payload));
    lastSaved = JSON.stringify(data);
  };

  const saveToServer = async (data: T): Promise<boolean> => {
    if (!options.serverSync) return true;

    const endpoint = options.serverEndpoint || API_ENDPOINT;
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: options.key,
          data,
          userId: options.userId,
          version: options.version,
          expiresInMs: options.expiresInMs,
        }),
      });
      return response.ok;
    } catch {
      return false;
    }
  };

  const save = async (data?: T) => {
    const dataToSave = data ?? dataRef;
    if (!dataToSave) return;

    const dataString = JSON.stringify(dataToSave);
    if (dataString === lastSaved) return;

    if (saveTimeout) clearTimeout(saveTimeout);

    saveTimeout = setTimeout(async () => {
      saveToStorage(dataToSave);
      options.onSave?.(dataToSave);
      if (options.serverSync) {
        await saveToServer(dataToSave);
      }
    }, options.debounceMs);
  };

  const load = (): T | null => {
    const storage = getStorage();
    if (!storage) return null;

    const saved = storage.getItem(getStorageKey());
    if (!saved) return null;

    try {
      const parsed = JSON.parse(saved);
      if (parsed.version !== options.version) {
        storage.removeItem(getStorageKey());
        return null;
      }
      lastSaved = JSON.stringify(parsed.data);
      options.onLoad?.(parsed.data);
      return parsed.data;
    } catch {
      return null;
    }
  };

  const clear = () => {
    const storage = getStorage();
    if (storage) {
      storage.removeItem(getStorageKey());
    }
    lastSaved = null;
  };

  const updateData = (data: T) => {
    dataRef = data;
    save(data);
  };

  const destroy = () => {
    if (saveTimeout) {
      clearTimeout(saveTimeout);
    }
  };

  return {
    save,
    load,
    clear,
    updateData,
    destroy,
  };
}
