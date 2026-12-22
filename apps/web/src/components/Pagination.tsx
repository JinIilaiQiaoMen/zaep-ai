"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

// ============================================
// 类型定义
// ============================================

export interface PaginationInfo {
  currentPage: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface UsePaginationOptions {
  initialPage?: number;
  initialPageSize?: number;
  totalItems: number;
  pageSizeOptions?: number[];
  onChange?: (page: number, pageSize: number) => void;
}

export interface VirtualScrollOptions<T> {
  items: T[];
  itemHeight: number;
  containerHeight?: number;
}

export interface VirtualScrollResult<T> {
  visibleItems: T[];
  startIndex: number;
  endIndex: number;
  scrollTop: number;
  setScrollTop: (top: number) => void;
}

// ============================================
// 分页Hook
// ============================================

export function usePagination({
  initialPage = 1,
  initialPageSize = 20,
  totalItems,
  pageSizeOptions = [10, 20, 50, 100],
  onChange,
}: UsePaginationOptions): PaginationInfo & {
  pageSizeOptions: number[];
  setPage: (page: number) => void;
  setPageSize: (pageSize: number) => void;
  goToNextPage: () => void;
  goToPrevPage: () => void;
  goToFirstPage: () => void;
  goToLastPage: () => void;
} {
  const [currentPage, setCurrentPageState] = useState(initialPage);
  const [pageSize, setPageSizeState] = useState(initialPageSize);

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  const setPage = useCallback((page: number) => {
    const validPage = Math.max(1, Math.min(page, totalPages));
    if (validPage !== currentPage) {
      setCurrentPageState(validPage);
      onChange?.(validPage, pageSize);
    }
  }, [currentPage, pageSize, totalPages, onChange]);

  const setPageSize = useCallback((newPageSize: number) => {
    if (newPageSize !== pageSize) {
      setPageSizeState(newPageSize);
      // 切换页面大小时，尝试保持在同一数据位置
      const newTotalPages = Math.max(1, Math.ceil(totalItems / newPageSize));
      const newPage = Math.min(currentPage, newTotalPages);
      setCurrentPageState(newPage);
      onChange?.(newPage, newPageSize);
    }
  }, [pageSize, totalItems, currentPage, onChange]);

  const goToNextPage = useCallback(() => {
    if (currentPage < totalPages) {
      setPage(currentPage + 1);
    }
  }, [currentPage, totalPages, setPage]);

  const goToPrevPage = useCallback(() => {
    if (currentPage > 1) {
      setPage(currentPage - 1);
    }
  }, [currentPage, setPage]);

  const goToFirstPage = useCallback(() => {
    if (currentPage !== 1) {
      setPage(1);
    }
  }, [currentPage, setPage]);

  const goToLastPage = useCallback(() => {
    if (currentPage !== totalPages) {
      setPage(totalPages);
    }
  }, [currentPage, totalPages, setPage]);

  return {
    currentPage,
    pageSize,
    totalItems,
    totalPages,
    hasNextPage: currentPage < totalPages,
    hasPrevPage: currentPage > 1,
    pageSizeOptions,
    setPage,
    setPageSize,
    goToNextPage,
    goToPrevPage,
    goToFirstPage,
    goToLastPage,
  };
}

// ============================================
// 分页组件
// ============================================

interface PaginationComponentProps {
  info: PaginationInfo;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: number[];
  className?: string;
  showPageSizeSelector?: boolean;
  showTotal?: boolean;
}

export function Pagination({
  info,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
  className,
  showPageSizeSelector = true,
  showTotal = true,
}: PaginationComponentProps) {
  const { currentPage, totalPages, hasNextPage, hasPrevPage, pageSize, totalItems } = info;

  // 生成页码数组（智能显示）
  const getPageNumbers = () => {
    const pages: (number | string)[] = [];
    
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      // 显示当前页附近的页码
      pages.push(1);
      
      if (currentPage > 4) {
        pages.push("...");
      }
      
      const start = Math.max(2, currentPage - 2);
      const end = Math.min(totalPages - 1, currentPage + 2);
      
      for (let i = start; i <= end; i++) {
        pages.push(i);
      }
      
      if (currentPage < totalPages - 3) {
        pages.push("...");
      }
      
      pages.push(totalPages);
    }
    
    return pages;
  };

  return (
    <div className={cn("flex flex-col sm:flex-row items-center justify-between gap-4 py-4", className)}>
      {/* 总数和每页条数 */}
      <div className="flex items-center gap-4 text-sm text-muted-foreground">
        {showTotal && (
          <span>
            共 <span className="font-medium text-foreground">{totalItems}</span> 条
          </span>
        )}
        {showPageSizeSelector && onPageSizeChange && (
          <div className="flex items-center gap-2">
            <span>每页:</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="h-8 rounded-md border border-input bg-background px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* 分页按钮 */}
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon"
          onClick={() => onPageChange(1)}
          disabled={!hasPrevPage}
          aria-label="第一页"
        >
          <ChevronsLeft className="h-4 w-4" />
        </Button>
        
        <Button
          variant="outline"
          size="icon"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={!hasPrevPage}
          aria-label="上一页"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>

        <div className="flex items-center gap-1 mx-2">
          {getPageNumbers().map((page, index) => (
            <span key={index}>
              {typeof page === "number" ? (
                <Button
                  variant={page === currentPage ? "default" : "ghost"}
                  size="icon"
                  onClick={() => onPageChange(page)}
                  className={cn(
                    page === currentPage && "w-8"
                  )}
                >
                  {page}
                </Button>
              ) : (
                <span className="flex h-8 w-8 items-center justify-center text-sm text-muted-foreground">
                  {page}
                </span>
              )}
            </span>
          ))}
        </div>

        <Button
          variant="outline"
          size="icon"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={!hasNextPage}
          aria-label="下一页"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
        
        <Button
          variant="outline"
          size="icon"
          onClick={() => onPageChange(totalPages)}
          disabled={!hasNextPage}
          aria-label="最后一页"
        >
          <ChevronsRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

// ============================================
// 虚拟滚动Hook
// ============================================

export function useVirtualScroll<T>({
  items,
  itemHeight,
  containerHeight = 500,
}: VirtualScrollOptions<T>): VirtualScrollResult<T> {
  const [scrollTop, setScrollTop] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const visibleCount = Math.ceil(containerHeight / itemHeight);
  const startIndex = Math.floor(scrollTop / itemHeight);
  const endIndex = Math.min(startIndex + visibleCount + 2, items.length);
  
  // 添加额外的缓冲项以实现平滑滚动
  const bufferedStart = Math.max(0, startIndex - 2);
  const bufferedEnd = Math.min(items.length, endIndex + 2);
  const visibleItems = items.slice(bufferedStart, bufferedEnd);

  // 计算偏移量
  const offsetTop = bufferedStart * itemHeight;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleScroll = () => {
      setScrollTop(container.scrollTop);
    };

    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => container.removeEventListener("scroll", handleScroll);
  }, []);

  return {
    visibleItems,
    startIndex: bufferedStart,
    endIndex: bufferedEnd,
    scrollTop,
    setScrollTop,
  };
}

// ============================================
// 虚拟滚动列表组件
// ============================================

interface VirtualScrollListProps<T> {
  items: T[];
  itemHeight: number;
  containerHeight?: number;
  renderItem: (item: T, index: number) => React.ReactNode;
  className?: string;
}

export function VirtualScrollList<T>({
  items,
  itemHeight,
  containerHeight = 500,
  renderItem,
  className,
}: VirtualScrollListProps<T>) {
  const { visibleItems, startIndex, setScrollTop } = useVirtualScroll({
    items,
    itemHeight,
    containerHeight,
  });

  const totalHeight = items.length * itemHeight;

  return (
    <div
      className={cn("overflow-y-auto", className)}
      style={{ height: containerHeight }}
      onScrollCapture={(e) => setScrollTop((e.target as HTMLElement).scrollTop)}
    >
      <div style={{ height: totalHeight }}>
        <div
          style={{
            transform: `translateY(${startIndex * itemHeight}px)`,
            position: "sticky",
            top: 0,
          }}
        >
          {visibleItems.map((item, idx) => (
            <div key={startIndex + idx} style={{ height: itemHeight }}>
              {renderItem(item, startIndex + idx)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================
// 通用列表组件（带分页和虚拟滚动）
// ============================================

interface PaginatedListProps<T> {
  items: T[];
  paginationInfo: PaginationInfo;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: number[];
  renderItem: (item: T, index: number) => React.ReactNode;
  useVirtualScroll?: boolean;
  itemHeight?: number;
  containerHeight?: number;
  className?: string;
  showPageSizeSelector?: boolean;
  showTotal?: boolean;
}

export function PaginatedList<T>({
  items,
  paginationInfo,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
  renderItem,
  useVirtualScroll = false,
  itemHeight = 50,
  containerHeight = 500,
  className,
  showPageSizeSelector = true,
  showTotal = true,
}: PaginatedListProps<T>) {
  if (useVirtualScroll) {
    return (
      <div className={className}>
        <VirtualScrollList
          items={items}
          itemHeight={itemHeight}
          containerHeight={containerHeight}
          renderItem={renderItem}
        />
        <Pagination
          info={paginationInfo}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
          pageSizeOptions={pageSizeOptions}
          showPageSizeSelector={showPageSizeSelector}
          showTotal={showTotal}
        />
      </div>
    );
  }

  return (
    <div className={className}>
      <div className="space-y-1">
        {items.map((item, index) => (
          <div key={index}>{renderItem(item, index)}</div>
        ))}
      </div>
      <Pagination
        info={paginationInfo}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
        pageSizeOptions={pageSizeOptions}
        showPageSizeSelector={showPageSizeSelector}
        showTotal={showTotal}
      />
    </div>
  );
}
