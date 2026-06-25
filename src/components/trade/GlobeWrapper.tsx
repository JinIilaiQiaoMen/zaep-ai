"use client";

import { useEffect, useState } from "react";
import type { ComponentProps } from "react";
import dynamic from "next/dynamic";

// 数据接口需要从 Globe3D re-export，但 dynamic import 不支持类型
// 所以我们直接在这里定义
export interface CountryNode {
  id: string;
  name: string;
  lat: number;
  lng: number;
  value: number;
  color: string;
  revenue: number;
  orders: number;
  customers: number;
  type: "factory" | "warehouse" | "customer" | "supplier";
  status: "normal" | "warning" | "critical";
}

export interface BusinessFlow {
  id: string;
  from: string;
  to: string;
  type: "logistics" | "finance" | "information";
  volume: number;
  color: string;
}

interface Globe3DProps {
  countries?: CountryNode[];
  flows?: BusinessFlow[];
  onCountrySelect?: (data: CountryNode | null) => void;
  showFlows?: boolean;
  showHeatmap?: boolean;
  autoRotate?: boolean;
}

// 纯 Three.js 实现，无需 SSR 顾虑，但 dynamic import 更安全
const Globe3DDynamic = dynamic(() => import("./Globe3D"), { ssr: false });

type GlobeWrapperProps = ComponentProps<typeof Globe3DDynamic>;

/**
 * GlobeWrapper — 安全加载 3D 地球组件
 * 纯 Three.js 实现，通过 dynamic import 避免任何 SSR 问题
 */
export default function GlobeWrapper(props: GlobeWrapperProps) {
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (!isMounted) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-950 rounded-lg">
        <div className="text-white flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
          <span className="text-sm text-slate-400">加载 3D 地图...</span>
        </div>
      </div>
    );
  }

  return <Globe3DDynamic {...props} />;
}
