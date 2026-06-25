[规划中]

# 性能优化指南

本文档说明项目中的性能优化措施和最佳实践。

## 性能目标

- **页面加载时间**: < 1秒
- **API响应时间**: < 500ms
- **首屏渲染时间**: < 1.5秒

## 已实施的优化措施

### 1. 数据获取优化 (`src/lib/useFetch.ts`)

- **智能缓存**: 实现两级缓存策略（内存缓存 + stale-while-revalidate）
- **请求去重**: 防止同一URL的重复并发请求
- **预加载支持**: 提供 `prefetch()` 函数用于提前加载数据
- **自动重试**: 失败请求可配置自动重试

**使用示例**:

```typescript
import { useFetch, prefetch } from '@/lib/useFetch';

// 在组件中使用
const { data, isLoading, refetch } = useFetch<Customer[]>('/api/customers', {
  cacheTime: 5 * 60 * 1000,  // 5分钟缓存
  staleTime: 30 * 1000,      // 30秒后标记为stale
});

// 预加载数据
useEffect(() => {
  prefetch('/api/customers');
}, []);
```

### 2. 骨架屏组件 (`src/components/ui/skeleton.tsx`)

提供多种骨架屏组件，提升加载体验：

- `Skeleton`: 基础骨架元素
- `CardSkeleton`: 卡片骨架
- `TableSkeleton`: 表格骨架
- `StatsGridSkeleton`: 统计卡片网格骨架
- `PageSkeleton`: 整页骨架

**使用示例**:

```typescript
import { PageSkeleton } from '@/components/ui/skeleton';

if (isLoading) {
  return (
    <MainLayout>
      <div className="p-6">
        <PageSkeleton />
      </div>
    </MainLayout>
  );
}
```

### 3. 性能监控工具 (`src/lib/performance.ts`)

提供性能监控和报告功能：

- **页面加载时间追踪**: 监控首次加载和完整加载时间
- **API响应时间追踪**: 记录每个API请求的响应时间
- **组件渲染时间追踪**: 测量关键组件的渲染性能
- **自动性能报告**: 生成可读的性能分析报告

**使用示例**:

```typescript
import { usePagePerformance, fetchWithTracking } from '@/lib/performance';

// 在页面组件中
export default function MyPage() {
  const { report, isPageLoadFast } = usePagePerformance();
  
  useEffect(() => {
    if (!isPageLoadFast) {
      console.warn('页面加载时间过长:', report());
    }
  }, []);
}

// 使用追踪的fetch
const { data } = await fetchWithTracking('/api/data');
```

### 4. Next.js 配置优化 (`next.config.ts`)

- **图片优化**: 支持 AVIF 和 WebP 格式，提供多尺寸响应式图片
- **CSS优化**: 启用 experimental.optimizeCss
- **包体积优化**: 优化 lucide-react, recharts, radix-ui 等库的导入
- **压缩**: 自动压缩响应内容
- **安全头**: 配置安全相关的 HTTP 头

### 5. API 路由缓存策略

为 API 路由配置智能缓存：

```typescript
export async function GET() {
  const data = await getData();
  
  return NextResponse.json(data, {
    headers: {
      'Cache-Control': 'public, max-age=10, stale-while-revalidate=60',
    },
  });
}
```

**缓存策略说明**:
- `public`: 允许在客户端和 CDN 缓存
- `max-age=10`: 10秒后缓存失效
- `stale-while-revalidate=60`: 失效后60秒内返回旧数据同时后台更新

## 最佳实践

### 数据加载

1. **使用 `useFetch` Hook**: 享受开箱即用的缓存、去重和性能追踪
2. **预加载关键数据**: 在页面切换前预加载下一页数据
3. **合理设置缓存时间**: 
   - 静态数据: 5-10分钟
   - 半静态数据: 30秒-2分钟
   - 实时数据: 不缓存或极短时间

### 渲染优化

1. **使用骨架屏**: 避免白屏或加载动画
2. **列表虚拟化**: 大列表使用虚拟滚动（后续版本支持）
3. **Memo 化**: 使用 `useMemo` 和 `useCallback` 避免不必要的重渲染
4. **代码分割**: 使用 `next/dynamic` 懒加载大组件

```typescript
import dynamic from 'next/dynamic';

const HeavyComponent = dynamic(() => import('@/components/HeavyComponent'), {
  loading: () => <Skeleton className="h-64" />,
  ssr: false,  // 如果不需要 SSR
});
```

### API 设计

1. **分页加载**: 大数据集使用分页而非一次性加载
2. **字段选择**: 支持只返回需要的字段（GraphQL风格）
3. **响应缓存**: 合理设置 Cache-Control 头
4. **错误处理**: 提供清晰的错误信息和状态码

## 性能监控

开发环境会自动输出性能报告到控制台。

要查看当前页面的性能数据：

1. 打开浏览器开发者工具 (F12)
2. 切换到 Console 标签
3. 页面加载完成后查看性能报告

性能报告示例：
```
性能报告:
==========
页面加载时间: 856ms ✅ 快速
平均API响应时间: 234ms ✅ 快速
API请求总数: 5
成功请求: 5
失败请求: 0
```

## 常见问题

### Q: 页面仍然加载很慢怎么办？

A: 检查以下方面：
1. 网络连接是否正常
2. 数据库查询是否优化
3. 是否有大文件未压缩
4. 图片是否优化过
5. 浏览器扩展是否影响性能

### Q: 如何测试不同网络环境下的性能？

A: Chrome DevTools 提供网络节流功能：
1. 打开 DevTools (F12)
2. 切换到 Network 标签
3. 点击 "No throttling" 下拉菜单
4. 选择网络速度（如 "Slow 3G"）

### Q: 生产环境性能不如开发环境？

A: 可能的原因：
1. 生产构建未优化
2. 缺少 CDN
3. 数据库连接池配置不当
4. 内存数据管理器数据量大

解决方案：
```bash
# 重新构建
npm run build

# 检查构建输出大小
npm run analyze
```

## 持续优化

性能优化是持续的过程。建议：

1. **定期监控**: 每周检查性能指标
2. **用户反馈**: 关注用户报告的卡顿问题
3. **代码审查**: 优化新功能的性能影响
4. **自动化测试**: 添加 Lighthouse CI 集成

## 相关文件

- `src/lib/useFetch.ts` - 数据获取 Hook
- `src/lib/performance.ts` - 性能监控工具
- `src/components/ui/skeleton.tsx` - 骨架屏组件
- `next.config.ts` - Next.js 配置
- `src/app/api/*` - API 路由（添加缓存策略）

## 联系与支持

如遇到性能问题，请提供：
1. 浏览器和版本
2. 网络环境（WiFi/4G/公司网络）
3. 复现步骤
4. 浏览器 Console 中的性能报告
