import { useState, useEffect, useCallback, useRef } from 'react';
import { createLogger } from "@/lib/logger";

const logger = createLogger('useFetch');
interface UseFetchOptions<T> {
  initialData?: T;
  enabled?: boolean;
  cacheTime?: number;
  staleTime?: number;
  onSuccess?: (data: T) => void;
  onError?: (error: Error) => void;
  prefetch?: boolean;
}

interface UseFetchResult<T> {
  data: T | null;
  isLoading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
  isStale: boolean;
}

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  staleTimestamp: number;
}

const fetchCache = new Map<string, CacheEntry<any>>();
const pendingRequests = new Map<string, Promise<any>>();

const DEFAULT_CACHE_TIME = 5 * 60 * 1000;
const DEFAULT_STALE_TIME = 30 * 1000;

export function useFetch<T>(
  url: string | null,
  options: UseFetchOptions<T> = {}
): UseFetchResult<T> {
  const {
    initialData = null,
    enabled = true,
    cacheTime = DEFAULT_CACHE_TIME,
    staleTime = DEFAULT_STALE_TIME,
    onSuccess,
    onError,
    prefetch = false,
  } = options;

  const [data, setData] = useState<T | null>(initialData);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [isStale, setIsStale] = useState(false);
  const isMountedRef = useRef(true);
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  const urlRef = useRef(url);
  const cacheTimeRef = useRef(cacheTime);
  const staleTimeRef = useRef(staleTime);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    urlRef.current = url;
    cacheTimeRef.current = cacheTime;
    staleTimeRef.current = staleTime;
  }, [url, cacheTime, staleTime]);

  const getCached = useCallback((key: string) => {
    const cached = fetchCache.get(key);
    if (!cached) return null;
    
    const now = Date.now();
    if (now - cached.timestamp > cacheTimeRef.current) {
      fetchCache.delete(key);
      return null;
    }
    
    return cached;
  }, []);

  const checkStale = useCallback(() => {
    if (!urlRef.current) return false;
    const cached = fetchCache.get(urlRef.current);
    if (!cached) return true;
    return Date.now() > cached.staleTimestamp;
  }, []);

  const fetchData = useCallback(async (force = false) => {
    if (!urlRef.current || !enabled) return;

    const currentUrl = urlRef.current;
    const currentCacheTime = cacheTimeRef.current;
    const currentStaleTime = staleTimeRef.current;

    if (!force) {
      const cached = getCached(currentUrl);
      if (cached) {
        setData(cached.data);
        onSuccessRef.current?.(cached.data);
        
        if (Date.now() < cached.staleTimestamp) {
          return;
        }
      }
    }

    const pending = pendingRequests.get(currentUrl);
    if (pending) {
      try {
        const result = await pending;
        if (isMountedRef.current && urlRef.current === currentUrl) {
          setData(result);
          onSuccessRef.current?.(result);
        }
        return;
      } catch {
      }
    }

    setIsLoading(true);
    setError(null);

    const request = (async () => {
      try {
        const response = await fetch(currentUrl);
        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status}`);
        }
        const result = await response.json();
        
        if (isMountedRef.current) {
          const cacheEntry: CacheEntry<T> = {
            data: result,
            timestamp: Date.now(),
            staleTimestamp: Date.now() + currentStaleTime,
          };
          fetchCache.set(currentUrl, cacheEntry);
          
          if (urlRef.current === currentUrl) {
            setData(result);
            onSuccessRef.current?.(result);
          }
        }
        return result;
      } catch (err) {
        if (isMountedRef.current && urlRef.current === currentUrl) {
          const fetchError = err instanceof Error ? err : new Error(String(err));
          setError(fetchError);
          onErrorRef.current?.(fetchError);
        }
        throw err;
      } finally {
        pendingRequests.delete(currentUrl);
        if (isMountedRef.current && urlRef.current === currentUrl) {
          setIsLoading(false);
        }
      }
    })();

    pendingRequests.set(currentUrl, request);
    await request;
  }, [enabled, getCached]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (urlRef.current) {
      setIsStale(checkStale());
    }
  }, [data, checkStale]);

  return {
    data,
    isLoading,
    error,
    refetch: () => fetchData(true),
    isStale,
  };
}

export function prefetch<T>(url: string, cacheTime = DEFAULT_CACHE_TIME, staleTime = DEFAULT_STALE_TIME) {
  const pending = pendingRequests.get(url);
  if (pending) return pending;

  const request = (async () => {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const result = await response.json();
      
      const cacheEntry: CacheEntry<T> = {
        data: result,
        timestamp: Date.now(),
        staleTimestamp: Date.now() + staleTime,
      };
      fetchCache.set(url, cacheEntry);
      return result;
    } catch (err) {
      logger.error('Prefetch failed:', err);
      throw err;
    } finally {
      pendingRequests.delete(url);
    }
  })();

  pendingRequests.set(url, request);
  return request;
}

export const clearFetchCache = () => {
  fetchCache.clear();
  pendingRequests.clear();
};

export const invalidateFetchCache = (pattern: string) => {
  const regex = new RegExp(pattern);
  for (const key of fetchCache.keys()) {
    if (regex.test(key)) {
      fetchCache.delete(key);
    }
  }
};

export const getCacheStats = () => {
  return {
    size: fetchCache.size,
    pending: pendingRequests.size,
    entries: Array.from(fetchCache.entries()).map(([key, value]) => ({
      url: key,
      age: Date.now() - value.timestamp,
      isStale: Date.now() > value.staleTimestamp,
    })),
  };
};
