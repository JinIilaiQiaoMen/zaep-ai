"use client";

import React, { createContext, useContext, useCallback, useEffect, useRef, useState } from "react";

export interface AutoSaveItem<T = any> {
  key: string;
  data: T;
  timestamp: number;
  version: string;
}

export interface AutoSaveContextType {
  save: <T>(key: string, data: T, options?: AutoSaveOptions) => void;
  load: <T>(key: string, version?: string) => AutoSaveItem<T> | null;
  remove: (key: string) => void;
  getLastSaved: (key: string) => Date | null;
  isSaved: (key: string) => boolean;
  clearAll: () => void;
  registerModule: (key: string, options?: AutoSaveOptions) => void;
  unregisterModule: (key: string) => void;
}

export interface AutoSaveOptions {
  debounceMs?: number;
  storageType?: "localStorage" | "sessionStorage";
  version?: string;
  expiresInMs?: number;
  serverSync?: boolean;
}

const defaultOptions: Required<AutoSaveOptions> = {
  debounceMs: 1000,
  storageType: "localStorage",
  version: "1.0",
  expiresInMs: 7 * 24 * 60 * 60 * 1000,
  serverSync: false,
};

const AutoSaveContext = createContext<AutoSaveContextType | null>(null);

export function useAutoSaveContext() {
  const context = useContext(AutoSaveContext);
  if (!context) {
    throw new Error("useAutoSaveContext must be used within AutoSaveProvider");
  }
  return context;
}

interface AutoSaveProviderProps {
  children: React.ReactNode;
  defaultOptions?: Partial<AutoSaveOptions>;
}

export function AutoSaveProvider({ children, defaultOptions: providerDefaultOptions }: AutoSaveProviderProps) {
  const modulesRef = useRef<Map<string, Required<AutoSaveOptions>>>(new Map());
  const timeoutsRef = useRef<Map<string, NodeJS.Timeout>>(new Map());
  const [lastSaved, setLastSaved] = useState<Map<string, Date>>(new Map());

  const options = { ...defaultOptions, ...providerDefaultOptions };

  const getStorage = useCallback(() => {
    return options.storageType === "localStorage" ? window.localStorage : window.sessionStorage;
  }, [options.storageType]);

  const getStorageKey = useCallback((key: string, version: string) => {
    return `autosave_${version}_${key}`;
  }, []);

  const save = useCallback(<T,>(key: string, data: T, saveOptions?: AutoSaveOptions) => {
    const moduleOptions = modulesRef.current.get(key) || { ...defaultOptions, ...saveOptions };
    const { debounceMs, version } = moduleOptions;

    const existingTimeout = timeoutsRef.current.get(key);
    if (existingTimeout) {
      clearTimeout(existingTimeout);
    }

    const timeout = setTimeout(() => {
      try {
        const storage = getStorage();
        const storageKey = getStorageKey(key, version);

        const item: AutoSaveItem<T> = {
          key,
          data,
          timestamp: Date.now(),
          version,
        };

        storage.setItem(storageKey, JSON.stringify(item));
        setLastSaved((prev) => {
          const next = new Map(prev);
          next.set(key, new Date());
          return next;
        });

        timeoutsRef.current.delete(key);
      } catch (error) {
        console.error(`[AutoSave] Failed to save ${key}:`, error);
      }
    }, debounceMs);

    timeoutsRef.current.set(key, timeout);
  }, [getStorage, getStorageKey]);

  const load = useCallback(<T,>(key: string, version?: string): AutoSaveItem<T> | null => {
    try {
      const storage = getStorage();
      const moduleOptions = modulesRef.current.get(key);
      const ver = version || moduleOptions?.version || defaultOptions.version;
      const storageKey = getStorageKey(key, ver);

      const stored = storage.getItem(storageKey);
      if (!stored) return null;

      const item: AutoSaveItem<T> = JSON.parse(stored);

      if (item.version !== ver) {
        storage.removeItem(storageKey);
        return null;
      }

      if (moduleOptions?.expiresInMs) {
        const expiresAt = item.timestamp + moduleOptions.expiresInMs;
        if (Date.now() > expiresAt) {
          storage.removeItem(storageKey);
          return null;
        }
      }

      return item;
    } catch (error) {
      console.error(`[AutoSave] Failed to load ${key}:`, error);
      return null;
    }
  }, [getStorage, getStorageKey]);

  const remove = useCallback((key: string) => {
    const moduleOptions = modulesRef.current.get(key);
    const version = moduleOptions?.version || defaultOptions.version;

    const timeout = timeoutsRef.current.get(key);
    if (timeout) {
      clearTimeout(timeout);
      timeoutsRef.current.delete(key);
    }

    try {
      const storage = getStorage();
      const storageKey = getStorageKey(key, version);
      storage.removeItem(storageKey);
      setLastSaved((prev) => {
        const next = new Map(prev);
        next.delete(key);
        return next;
      });
    } catch (error) {
      console.error(`[AutoSave] Failed to remove ${key}:`, error);
    }
  }, [getStorage, getStorageKey]);

  const getLastSavedFn = useCallback((key: string): Date | null => {
    return lastSaved.get(key) || null;
  }, [lastSaved]);

  const isSaved = useCallback((key: string): boolean => {
    return lastSaved.has(key);
  }, [lastSaved]);

  const clearAll = useCallback(() => {
    timeoutsRef.current.forEach((timeout) => {
      clearTimeout(timeout);
    });
    timeoutsRef.current.clear();

    try {
      const storage = getStorage();
      const keysToRemove: string[] = [];

      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key && key.startsWith("autosave_")) {
          keysToRemove.push(key);
        }
      }

      keysToRemove.forEach((key) => storage.removeItem(key));
      setLastSaved(new Map());
    } catch (error) {
      console.error("[AutoSave] Failed to clear all:", error);
    }
  }, [getStorage]);

  const registerModule = useCallback((key: string, moduleOptions?: AutoSaveOptions) => {
    modulesRef.current.set(key, { ...defaultOptions, ...moduleOptions });
  }, []);

  const unregisterModule = useCallback((key: string) => {
    modulesRef.current.delete(key);
    remove(key);
  }, [remove]);

  useEffect(() => {
    return () => {
      timeoutsRef.current.forEach((timeout) => {
        clearTimeout(timeout);
      });
    };
  }, []);

  const value: AutoSaveContextType = {
    save,
    load,
    remove,
    getLastSaved: getLastSavedFn,
    isSaved,
    clearAll,
    registerModule,
    unregisterModule,
  };

  return (
    <AutoSaveContext.Provider value={value}>
      {children}
    </AutoSaveContext.Provider>
  );
}

export function useAutoSave<T>(
  key: string,
  data: T,
  options?: AutoSaveOptions
): {
  lastSaved: Date | null;
  isSaving: boolean;
  savedData: T | null;
  recoveryData: T | null;
  clearRecovery: () => void;
} {
  const context = useAutoSaveContext();
  const [isSaving, setIsSaving] = useState(false);
  const [savedData, setSavedData] = useState<T | null>(null);
  const [recoveryData, setRecoveryData] = useState<T | null>(null);
  const dataRef = useRef(data);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    context.registerModule(key, options);
    const loaded = context.load<T>(key);
    if (loaded) {
      setRecoveryData(loaded.data);
    }

    return () => {
      context.unregisterModule(key);
    };
  }, [key, options, context]);

  useEffect(() => {
    setIsSaving(true);
    context.save(key, data, options);
    setSavedData(data);
    setIsSaving(false);
  }, [data, key, options, context]);

  const clearRecovery = useCallback(() => {
    context.remove(key);
    setRecoveryData(null);
  }, [context, key]);

  return {
    lastSaved: context.getLastSaved(key),
    isSaving,
    savedData,
    recoveryData,
    clearRecovery,
  };
}

export function useAutoSaveRecovery<T>(key: string, options?: AutoSaveOptions) {
  const context = useAutoSaveContext();
  const [data, setData] = useState<T | null>(null);
  const [isRecovering, setIsRecovering] = useState(true);
  const [recoveryTimestamp, setRecoveryTimestamp] = useState<Date | null>(null);

  useEffect(() => {
    context.registerModule(key, options);
    const loaded = context.load<T>(key);

    if (loaded) {
      setData(loaded.data);
      setRecoveryTimestamp(new Date(loaded.timestamp));
    }

    setIsRecovering(false);

    return () => {
      context.unregisterModule(key);
    };
  }, [key, options, context]);

  const recover = useCallback(() => {
    const loaded = context.load<T>(key);
    if (loaded) {
      setData(loaded.data);
      setRecoveryTimestamp(new Date(loaded.timestamp));
      return loaded.data;
    }
    return null;
  }, [context, key]);

  const clear = useCallback(() => {
    context.remove(key);
    setData(null);
    setRecoveryTimestamp(null);
  }, [context, key]);

  return {
    data,
    isRecovering,
    recoveryTimestamp,
    recover,
    clear,
  };
}
