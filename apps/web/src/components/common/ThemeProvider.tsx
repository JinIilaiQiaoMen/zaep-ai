/**
 * ZAEP 深色模式管理 - M4-4.2
 * 完整的深色模式支持
 */

"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";

type ThemeMode = "light" | "dark" | "system";

interface ThemeContextType {
  mode: ThemeMode;
  resolvedMode: "light" | "dark";
  setMode: (mode: ThemeMode) => void;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>(() => {
    // 从 localStorage 恢复
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("zaep-theme") as ThemeMode;
      return saved || "dark"; // 默认暗色（与项目风格一致）
    }
    return "dark";
  });

  const [resolvedMode, setResolvedMode] = useState<"light" | "dark">("dark");

  useEffect(() => {
    let resolved: "light" | "dark";

    if (mode === "system") {
      resolved = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    } else {
      resolved = mode;
    }

    setResolvedMode(resolved);

    // 应用到 document
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(resolvedMode);

    // 保存到 localStorage
    localStorage.setItem("zaep-theme", mode);
  }, [mode]);

  // 监听系统主题变化
  useEffect(() => {
    if (mode !== "system") return;

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = (e: MediaQueryListEvent) => {
      setResolvedMode(e.matches ? "dark" : "light");
      const root = document.documentElement;
      root.classList.remove("light", "dark");
      root.classList.add(e.matches ? "dark" : "light");
    };

    mediaQuery.addEventListener("change", handler);
    return () => mediaQuery.removeEventListener("change", handler);
  }, [mode]);

  const toggle = () => {
    const modes: ThemeMode[] = ["light", "dark", "system"];
    const currentIndex = modes.indexOf(mode);
    const nextIndex = (currentIndex + 1) % modes.length;
    setMode(modes[nextIndex]);
  };

  return (
    <ThemeContext.Provider value={{ mode, resolvedMode, setMode, toggle }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return context;
}

export default ThemeProvider;
