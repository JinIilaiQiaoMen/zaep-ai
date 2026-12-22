"use client";

import { Component, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

interface SafeMarkdownProps {
  content: string;
  className?: string;
  components?: Record<string, any>;
}

interface SafeMarkdownState {
  hasError: boolean;
  error: Error | null;
}

class SafeMarkdown extends Component<SafeMarkdownProps, SafeMarkdownState> {
  constructor(props: SafeMarkdownProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): SafeMarkdownState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: any) {
    console.warn("[SafeMarkdown] Markdown渲染失败，回退到纯文本:", error.message);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className={cn("whitespace-pre-wrap break-words", this.props.className)}>
          {this.props.content}
        </div>
      );
    }

    try {
      return (
        <ReactMarkdown
          remarkPlugins={[remarkGfm as any]}
          components={this.props.components as any}
        >
          {this.props.content}
        </ReactMarkdown>
      );
    } catch (e) {
      console.warn("[SafeMarkdown] remark-gfm加载失败，回退到普通渲染:", e);
      return (
        <ReactMarkdown components={this.props.components as any}>
          {this.props.content}
        </ReactMarkdown>
      );
    }
  }
}

export default SafeMarkdown;
