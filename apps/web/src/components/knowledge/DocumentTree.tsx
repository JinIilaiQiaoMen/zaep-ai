"use client";

import { useMemo, useState } from "react";
import { ChevronRight, ChevronDown, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DocumentTreeNode } from "./types";

interface DocumentTreeProps {
  content: string;
  onNodeClick?: (node: DocumentTreeNode) => void;
  className?: string;
}

/**
 * 从文档内容解析结构树
 * 支持 Markdown 标题（# ## ###）和数字章节标题（1. 1.1 1.1.1）
 */
function parseDocumentTree(content: string): DocumentTreeNode[] {
  if (!content) return [];

  const lines = content.split("\n");
  const rootNodes: DocumentTreeNode[] = [];
  const stack: DocumentTreeNode[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let level = 0;
    let title = "";

    // Markdown 标题
    const mdMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (mdMatch) {
      level = mdMatch[1].length;
      title = mdMatch[2].trim();
    } else {
      // 数字章节标题：1. 1.1 1.1.1
      const sectionMatch = line.match(/^(\d+(?:\.\d+){0,2})\s*[.、]\s*(.+)$/);
      if (sectionMatch) {
        const parts = sectionMatch[1].split(".");
        level = parts.length;
        title = `${sectionMatch[1]} ${sectionMatch[2].trim()}`;
      }
    }

    if (!title) continue;

    const node: DocumentTreeNode = {
      id: `heading-${i}`,
      title,
      level,
      startIndex: i,
      children: [],
    };

    // 找到父节点
    while (stack.length > 0 && stack[stack.length - 1].level >= level) {
      const popped = stack.pop();
      if (popped) {
        popped.endIndex = i - 1;
      }
    }

    if (stack.length > 0) {
      stack[stack.length - 1].children.push(node);
    } else {
      rootNodes.push(node);
    }

    stack.push(node);
  }

  // 关闭剩余节点
  while (stack.length > 0) {
    const popped = stack.pop();
    if (popped) {
      popped.endIndex = lines.length - 1;
    }
  }

  return rootNodes;
}

interface TreeNodeItemProps {
  node: DocumentTreeNode;
  depth?: number;
  onNodeClick?: (node: DocumentTreeNode) => void;
}

function TreeNodeItem({ node, depth = 0, onNodeClick }: TreeNodeItemProps) {
  const [expanded, setExpanded] = useState(true);
  const hasChildren = node.children.length > 0;

  return (
    <div>
      <div
        className={cn(
          "flex items-center gap-1 py-1 pr-2 rounded-md text-sm cursor-pointer hover:bg-muted transition-colors",
          depth === 0 ? "font-medium" : "text-muted-foreground"
        )}
        style={{ paddingLeft: `${depth * 16 + 4}px` }}
        onClick={() => {
          if (hasChildren) setExpanded(!expanded);
          onNodeClick?.(node);
        }}
      >
        {hasChildren ? (
          expanded ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          )
        ) : (
          <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground ml-3.5" />
        )}
        <span className="truncate">{node.title}</span>
      </div>

      {hasChildren && expanded && (
        <div className="mt-0.5">
          {node.children.map((child) => (
            <TreeNodeItem
              key={child.id}
              node={child}
              depth={depth + 1}
              onNodeClick={onNodeClick}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function DocumentTree({ content, onNodeClick, className }: DocumentTreeProps) {
  const tree = useMemo(() => parseDocumentTree(content), [content]);

  if (tree.length === 0) {
    return (
      <div className={cn("text-sm text-muted-foreground py-4 text-center", className)}>
        未识别到文档结构
      </div>
    );
  }

  return (
    <div className={cn("space-y-1", className)}>
      {tree.map((node) => (
        <TreeNodeItem key={node.id} node={node} onNodeClick={onNodeClick} />
      ))}
    </div>
  );
}

export { parseDocumentTree };
