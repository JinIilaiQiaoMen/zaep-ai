import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';

interface SuspenseLoaderProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
  minHeight?: string;
}

export function SuspenseLoader({ 
  children, 
  fallback,
  minHeight = "h-32"
}: SuspenseLoaderProps) {
  return (
    <Suspense fallback={
      fallback || (
        <div className={`flex items-center justify-center ${minHeight}`}>
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      )
    }>
      {children}
    </Suspense>
  );
}

interface LazyLoadedProps {
  children: React.ReactNode;
  isLoading: boolean;
  minHeight?: string;
  onLoadComplete?: () => void;
}

export function LazyLoaded({ 
  children, 
  isLoading,
  minHeight = "h-32",
}: LazyLoadedProps) {
  if (isLoading) {
    return (
      <div className={`flex items-center justify-center ${minHeight}`}>
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return <>{children}</>;
}
