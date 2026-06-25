"use client";

export interface AutoSaveConfig {
  key: string;
  endpoint?: string;
  debounceMs?: number;
  retries?: number;
  retryDelayMs?: number;
  storageType?: "localStorage" | "sessionStorage";
  version?: string;
  onSave?: (data: any) => void;
  onError?: (error: Error, data: any) => void;
  onServerSync?: (data: any) => void;
}

export interface SavedData<T = any> {
  data: T;
  timestamp: number;
  version: string;
  synced: boolean;
  syncTimestamp?: number;
}

export interface AutoSaveServiceOptions<T> {
  config: AutoSaveConfig;
  getData: () => T;
}

type Listener<T> = (data: SavedData<T>) => void;

export class AutoSaveService<T = any> {
  private config: Required<AutoSaveConfig>;
  private data: T;
  private listeners: Set<Listener<T>> = new Set();
  private saveTimeout: NodeJS.Timeout | null = null;
  private syncTimeout: NodeJS.Timeout | null = null;
  private pendingSync: T | null = null;
  private getData: () => T;

  constructor(options: AutoSaveServiceOptions<T>) {
    this.config = {
      endpoint: "",
      debounceMs: 1000,
      retries: 3,
      retryDelayMs: 1000,
      storageType: "localStorage",
      version: "1.0",
      onSave: () => {},
      onError: () => {},
      onServerSync: () => {},
      ...options.config,
    };
    this.data = options.getData();
    this.getData = options.getData;
  }

  private getStorage(): Storage {
    return this.config.storageType === "localStorage"
      ? window.localStorage
      : window.sessionStorage;
  }

  private getStorageKey(): string {
    return `autosave_${this.config.version}_${this.config.key}`;
  }

  save(data?: T): void {
    const dataToSave = data !== undefined ? data : this.data;
    this.data = dataToSave;

    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
    }

    this.saveTimeout = setTimeout(() => {
      this.performSave(dataToSave);
    }, this.config.debounceMs);
  }

  private performSave(data: T): void {
    try {
      const savedData: SavedData<T> = {
        data,
        timestamp: Date.now(),
        version: this.config.version,
        synced: false,
      };

      const storage = this.getStorage();
      storage.setItem(this.getStorageKey(), JSON.stringify(savedData));

      this.notifyListeners(savedData);
      this.config.onSave?.(data);

      if (this.config.endpoint) {
        this.syncToServer(data);
      }
    } catch (error) {
      this.config.onError?.(error as Error, data);
    }
  }

  private async syncToServer(data: T, retryCount = 0): Promise<void> {
    if (!this.config.endpoint) return;

    try {
      const response = await fetch(this.config.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          key: this.config.key,
          data,
          timestamp: Date.now(),
        }),
      });

      if (response.ok) {
        this.markAsSynced();
        this.config.onServerSync?.(data);
      } else {
        throw new Error(`Server responded with ${response.status}`);
      }
    } catch (error) {
      if (retryCount < this.config.retries) {
        setTimeout(() => {
          this.syncToServer(data, retryCount + 1);
        }, this.config.retryDelayMs * (retryCount + 1));
      } else {
        this.config.onError?.(error as Error, data);
      }
    }
  }

  private markAsSynced(): void {
    try {
      const storage = this.getStorage();
      const stored = storage.getItem(this.getStorageKey());
      if (stored) {
        const savedData: SavedData<T> = JSON.parse(stored);
        savedData.synced = true;
        savedData.syncTimestamp = Date.now();
        storage.setItem(this.getStorageKey(), JSON.stringify(savedData));
      }
    } catch (error) {
      console.error("[AutoSaveService] Failed to mark as synced:", error);
    }
  }

  load(): SavedData<T> | null {
    try {
      const storage = this.getStorage();
      const stored = storage.getItem(this.getStorageKey());
      if (stored) {
        const parsed: SavedData<T> = JSON.parse(stored);
        if (parsed.version === this.config.version) {
          return parsed;
        }
      }
    } catch (error) {
      console.error("[AutoSaveService] Failed to load data:", error);
    }
    return null;
  }

  recover(): T | null {
    const savedData = this.load();
    if (savedData) {
      this.data = savedData.data;
      return savedData.data;
    }
    return null;
  }

  clear(): void {
    try {
      const storage = this.getStorage();
      storage.removeItem(this.getStorageKey());
      this.data = this.getData();
    } catch (error) {
      console.error("[AutoSaveService] Failed to clear data:", error);
    }
  }

  subscribe(listener: Listener<T>): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(data: SavedData<T>): void {
    this.listeners.forEach((listener) => {
      try {
        listener(data);
      } catch (error) {
        console.error("[AutoSaveService] Listener error:", error);
      }
    });
  }

  forceSync(): void {
    if (this.config.endpoint && this.pendingSync) {
      this.syncToServer(this.pendingSync);
    }
  }

  destroy(): void {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
    }
    if (this.syncTimeout) {
      clearTimeout(this.syncTimeout);
    }
    this.listeners.clear();
  }
}

export function createAutoSaveService<T>(
  options: AutoSaveServiceOptions<T>
): AutoSaveService<T> {
  return new AutoSaveService<T>(options);
}

export class AutoSaveManager {
  private services: Map<string, AutoSaveService<any>> = new Map();

  register<T>(key: string, options: AutoSaveServiceOptions<T>): AutoSaveService<T> {
    if (this.services.has(key)) {
      return this.services.get(key)!;
    }
    const service = new AutoSaveService<T>({ ...options, config: { ...options.config, key } });
    this.services.set(key, service);
    return service;
  }

  get<T>(key: string): AutoSaveService<T> | undefined {
    return this.services.get(key);
  }

  unregister(key: string): void {
    const service = this.services.get(key);
    if (service) {
      service.destroy();
      this.services.delete(key);
    }
  }

  clearAll(): void {
    this.services.forEach((service) => {
      service.destroy();
    });
    this.services.clear();
  }

  forceSyncAll(): void {
    this.services.forEach((service) => {
      service.forceSync();
    });
  }
}

export const autoSaveManager = new AutoSaveManager();
