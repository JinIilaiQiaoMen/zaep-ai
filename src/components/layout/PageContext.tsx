"use client";

import { createContext, useContext, useState, ReactNode, useEffect } from "react";

interface PageContextType {
  title: string;
  setTitle: (title: string) => void;
}

const PageContext = createContext<PageContextType>({
  title: "",
  setTitle: () => {},
});

/**
 * PageContext Provider - 用于嵌套 Layout 中动态设置页面标题
 */
export function PageContextProvider({ children }: { children: ReactNode }) {
  const [title, setTitle] = useState("");

  return (
    <PageContext.Provider value={{ title, setTitle }}>
      {children}
    </PageContext.Provider>
  );
}

/**
 * 在页面组件中设置标题（用于嵌套 Layout）
 * @param title 页面标题
 */
export function usePageTitle(title: string) {
  const { setTitle } = useContext(PageContext);

  useEffect(() => {
    setTitle(title);
    return () => setTitle("");
  }, [title, setTitle]);
}

/**
 * 获取当前页面标题（供 Layout 使用）
 */
export function usePageContext() {
  return useContext(PageContext);
}
