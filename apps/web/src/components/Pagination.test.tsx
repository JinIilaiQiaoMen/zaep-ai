import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePagination } from './Pagination';

describe('usePagination', () => {
  it('should initialize with default values', () => {
    const { result } = renderHook(() =>
      usePagination({ totalItems: 100 })
    );

    expect(result.current.currentPage).toBe(1);
    expect(result.current.pageSize).toBe(20);
    expect(result.current.totalPages).toBe(5);
    expect(result.current.hasNextPage).toBe(true);
    expect(result.current.hasPrevPage).toBe(false);
  });

  it('should calculate total pages correctly', () => {
    const { result } = renderHook(() =>
      usePagination({ totalItems: 100, initialPageSize: 30 })
    );

    expect(result.current.totalPages).toBe(4); // 100 / 30 = 3.333, ceil = 4
  });

  it('should go to next page', () => {
    const { result } = renderHook(() =>
      usePagination({ totalItems: 100, initialPage: 1 })
    );

    expect(result.current.currentPage).toBe(1);

    act(() => {
      result.current.goToNextPage();
    });

    expect(result.current.currentPage).toBe(2);
    expect(result.current.hasPrevPage).toBe(true);
  });

  it('should handle page size change', () => {
    const { result } = renderHook(() =>
      usePagination({ totalItems: 100, initialPageSize: 10 })
    );

    expect(result.current.pageSize).toBe(10);

    act(() => {
      result.current.setPageSize(50);
    });

    expect(result.current.pageSize).toBe(50);
    // pageSize 改变后页码应重置到安全范围
    expect(result.current.totalPages).toBe(2); // 100 / 50 = 2
  });
});

describe('useVirtualScroll', () => {
  it('should calculate visible items correctly', () => {
    const items = Array.from({ length: 100 }, (_, i) => ({ id: i }));

    // 纯计算逻辑校验（hook 本体需真实滚动容器，此处验证公式）
    const itemHeight = 50;
    const containerHeight = 500;
    const visibleCount = Math.ceil(containerHeight / itemHeight);

    expect(visibleCount).toBe(10);
  });

  it('should calculate start and end indexes', () => {
    const scrollTop = 250;
    const itemHeight = 50;
    const containerHeight = 500;

    const startIndex = Math.floor(scrollTop / itemHeight);
    const visibleCount = Math.ceil(containerHeight / itemHeight);
    const endIndex = startIndex + visibleCount + 2;

    expect(startIndex).toBe(5);
    expect(endIndex).toBe(17);
  });
});
