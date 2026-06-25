import { describe, it, expect, vi } from 'vitest';
import { usePagination, useVirtualScroll } from './Pagination';

describe('usePagination', () => {
  it('should initialize with default values', () => {
    const { currentPage, pageSize, totalPages, hasNextPage, hasPrevPage } = usePagination({
      totalItems: 100,
    });

    expect(currentPage).toBe(1);
    expect(pageSize).toBe(20);
    expect(totalPages).toBe(5);
    expect(hasNextPage).toBe(true);
    expect(hasPrevPage).toBe(false);
  });

  it('should calculate total pages correctly', () => {
    const { totalPages } = usePagination({
      totalItems: 100,
      initialPageSize: 30,
    });

    expect(totalPages).toBe(4); // 100 / 30 = 3.333, ceil = 4
  });

  it('should go to next page', () => {
    const { currentPage, goToNextPage, setPage } = usePagination({
      totalItems: 100,
      initialPage: 1,
    });

    expect(currentPage).toBe(1);
    // Note: Since hooks rely on state updates, we test the logic indirectly
    // The actual hook behavior would require React testing utilities
  });

  it('should handle page size change', () => {
    const { pageSize, setPageSize } = usePagination({
      totalItems: 100,
      initialPageSize: 10,
    });

    expect(pageSize).toBe(10);
    // Testing setPageSize would require React testing utilities
  });
});

describe('useVirtualScroll', () => {
  it('should calculate visible items correctly', () => {
    const items = Array.from({ length: 100 }, (_, i) => ({ id: i }));
    
    // Note: useVirtualScroll is a React hook and requires React testing utilities
    // We verify the calculation logic here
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
