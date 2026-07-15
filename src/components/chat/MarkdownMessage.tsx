"use client";

import { useState, useMemo } from "react";
import { Copy, Check, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface MarkdownMessageProps {
  content: string;
  className?: string;
}

export function MarkdownMessage({ content, className }: MarkdownMessageProps) {
  const rendered = useMemo(() => {
    return renderMarkdown(content);
  }, [content]);

  return (
    <div
      className={cn(
        "prose prose-sm max-w-none dark:prose-invert prose-headings:font-semibold prose-headings:mt-4 prose-headings:mb-2 prose-p:my-2 prose-pre:bg-muted prose-pre:rounded-lg prose-pre:p-0",
        className
      )}
      dangerouslySetInnerHTML={{ __html: rendered }}
    />
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderMarkdown(text: string): string {
  if (!text) return "";

  let html = escapeHtml(text);

  html = html.replace(/```(\w*)\n([\s\S]*?)```/g, (match, lang, code) => {
    const language = lang || "text";
    const highlighted = highlightCode(code.trim(), language);
    return `<pre class="relative group"><div class="flex items-center justify-between px-3 py-1.5 border-b bg-muted/50 text-xs text-muted-foreground"><span>${language}</span><button class="copy-btn opacity-0 group-hover:opacity-100 transition-opacity" onclick="copyCode(this)">复制</button></div><code class="block p-3 text-sm overflow-x-auto">${highlighted}</code></pre>`;
  });

  html = html.replace(/`([^`]+)`/g, '<code class="px-1.5 py-0.5 bg-muted rounded text-sm">$1</code>');

  html = html.replace(/^### (.*$)/gm, '<h3 class="text-lg font-semibold mt-4 mb-2">$1</h3>');
  html = html.replace(/^## (.*$)/gm, '<h2 class="text-xl font-semibold mt-5 mb-3">$1</h2>');
  html = html.replace(/^# (.*$)/gm, '<h1 class="text-2xl font-bold mt-6 mb-4">$1</h1>');

  html = html.replace(/\*\*(.+?)\*\*/g, '<strong class="font-semibold">$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

  html = html.replace(/^\s*[-*] (.+)$/gm, '<li class="ml-4">$1</li>');
  html = html.replace(/(<li[^>]*>.*<\/li>\n?)+/g, '<ul class="list-disc space-y-1 my-2">$&</ul>');

  html = html.replace(/^\s*\d+\. (.+)$/gm, '<li class="ml-4">$1</li>');
  html = html.replace(/(<li[^>]*>.*<\/li>\n?)+/g, (match) => {
    if (match.includes('class="ml-4"') && !match.includes("list-disc")) {
      return `<ol class="list-decimal space-y-1 my-2">${match}</ol>`;
    }
    return match;
  });

  html = html.replace(/^> (.+)$/gm, '<blockquote class="border-l-4 border-primary/30 pl-4 my-3 text-muted-foreground italic">$1</blockquote>');

  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (match, text, url) => {
    return `<a href="${url}" target="_blank" rel="noopener noreferrer" class="text-primary underline underline-offset-2 hover:opacity-80">${text}</a>`;
  });

  html = html.replace(/\n\n/g, "</p><p>");
  html = html.replace(/\n/g, "<br/>");
  html = `<p>${html}</p>`;

  html = html.replace(/<p><\/p>/g, "");
  html = html.replace(/<p>(<h[1-6])/g, "$1");
  html = html.replace(/(<\/h[1-6]>)<\/p>/g, "$1");

  return html;
}

function highlightCode(code: string, language: string): string {
  let result = escapeHtml(code);

  const keywords: Record<string, string[]> = {
    javascript: ["const", "let", "var", "function", "return", "if", "else", "for", "while", "class", "new", "import", "export", "from", "async", "await", "try", "catch", "throw"],
    typescript: ["const", "let", "var", "function", "return", "if", "else", "for", "while", "class", "new", "import", "export", "from", "async", "await", "try", "catch", "throw", "interface", "type", "enum", "public", "private", "protected", "implements", "extends"],
    python: ["def", "return", "if", "elif", "else", "for", "while", "import", "from", "class", "with", "try", "except", "raise", "yield", "lambda", "in", "not", "and", "or", "as", "pass", "break", "continue"],
    json: [],
    sql: ["SELECT", "FROM", "WHERE", "INSERT", "UPDATE", "DELETE", "CREATE", "TABLE", "JOIN", "LEFT", "RIGHT", "INNER", "GROUP", "BY", "ORDER", "LIMIT", "AND", "OR", "NOT", "IN", "LIKE", "BETWEEN", "AS", "ON", "INTO", "VALUES", "SET"],
  };

  const lang = language.toLowerCase();
  const kwList = keywords[lang] || keywords.javascript;

  if (kwList.length > 0) {
    for (const kw of kwList) {
      const regex = new RegExp(`\\b(${kw})\\b`, "g");
      result = result.replace(regex, '<span class="text-purple-600 dark:text-purple-400 font-medium">$1</span>');
    }
  }

  result = result.replace(/"([^"]*)"/g, '<span class="text-green-600 dark:text-green-400">"$1"</span>');
  result = result.replace(/'([^']*)'/g, '<span class="text-green-600 dark:text-green-400">\'$1\'</span>');

  result = result.replace(/\/\/(.*)$/gm, '<span class="text-gray-500 dark:text-gray-400 italic">//$1</span>');
  result = result.replace(/\/\*[\s\S]*?\*\//g, '<span class="text-gray-500 dark:text-gray-400 italic">$&</span>');
  result = result.replace(/#(.*)$/gm, '<span class="text-gray-500 dark:text-gray-400 italic">#$1</span>');

  result = result.replace(/\b(\d+\.?\d*)\b/g, '<span class="text-amber-600 dark:text-amber-400">$1</span>');

  return result;
}

if (typeof window !== "undefined") {
  (window as any).copyCode = function (btn: HTMLButtonElement) {
    const pre = btn.closest("pre");
    const code = pre?.querySelector("code");
    if (code) {
      navigator.clipboard.writeText(code.textContent || "");
      const originalText = btn.textContent;
      btn.textContent = "已复制";
      setTimeout(() => {
        btn.textContent = originalText;
      }, 2000);
    }
  };
}

export default MarkdownMessage;
