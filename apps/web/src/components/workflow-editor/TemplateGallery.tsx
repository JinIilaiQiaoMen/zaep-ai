"use client";

import { useState } from 'react';
import type { Node, Edge } from '@xyflow/react';
import { workflowTemplates, type WorkflowTemplate } from '@/lib/workflow/templates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { X, Search } from 'lucide-react';

// ==================== 类型定义 ====================

interface TemplateGalleryProps {
  onLoadTemplate: (nodes: Node[], edges: Edge[]) => void;
  onClose: () => void;
}

// ==================== 分类 ====================

const templateCategories = [
  { key: '基础', label: '基础流程' },
  { key: '内容生成', label: '内容生成' },
  { key: '数据处理', label: '数据处理' },
  { key: '自动化', label: '自动化' },
  { key: '协作', label: '协作' },
];

// ==================== 组件 ====================

export function TemplateGallery({ onLoadTemplate, onClose }: TemplateGalleryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  // 过滤模板
  const filteredTemplates = workflowTemplates.filter((t) => {
    const matchesSearch =
      searchQuery === '' ||
      t.name.includes(searchQuery) ||
      t.description.includes(searchQuery);
    const matchesCategory = !selectedCategory || t.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  // 按分类分组
  const groupedTemplates = templateCategories
    .map((cat) => ({
      ...cat,
      templates: filteredTemplates.filter((t) => t.category === cat.key),
    }))
    .filter((cat) => cat.templates.length > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="w-[800px] max-h-[600px] bg-gray-900 rounded-xl border border-gray-700 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-700">
          <h2 className="text-lg font-semibold text-gray-200">模板库</h2>
          <Button
            variant="ghost"
            size="icon"
            className="text-gray-400 hover:text-gray-200 hover:bg-gray-800"
            onClick={onClose}
          >
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Search & Categories */}
        <div className="px-6 py-3 border-b border-gray-700 flex items-center gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <Input
              placeholder="搜索模板..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 bg-gray-800 border-gray-700 text-gray-200"
            />
          </div>
          <div className="flex gap-2">
            <button
              className={`px-3 py-1.5 rounded-md text-sm ${
                !selectedCategory
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-800 text-gray-400 hover:text-gray-200'
              }`}
              onClick={() => setSelectedCategory(null)}
            >
              全部
            </button>
            {templateCategories.map((cat) => (
              <button
                key={cat.key}
                className={`px-3 py-1.5 rounded-md text-sm ${
                  selectedCategory === cat.key
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-800 text-gray-400 hover:text-gray-200'
                }`}
                onClick={() => setSelectedCategory(cat.key)}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Template Grid */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="space-y-6">
            {groupedTemplates.map((group) => (
              <div key={group.key}>
                <h3 className="text-sm font-medium text-gray-500 mb-3">
                  {group.label}
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  {group.templates.map((template) => (
                    <TemplateCard
                      key={template.id}
                      template={template}
                      onLoad={() =>
                        onLoadTemplate(template.nodes, template.edges)
                      }
                    />
                  ))}
                </div>
              </div>
            ))}
            {filteredTemplates.length === 0 && (
              <div className="text-center py-8 text-gray-500">
                没有找到匹配的模板
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ==================== 模板卡片 ====================

function TemplateCard({
  template,
  onLoad,
}: {
  template: WorkflowTemplate;
  onLoad: () => void;
}) {
  return (
    <button
      className="flex items-start gap-3 p-3 rounded-lg bg-gray-800 border border-gray-700 hover:border-gray-600 hover:bg-gray-750 transition-colors cursor-pointer text-left group"
      onClick={onLoad}
    >
      <div className="w-10 h-10 rounded-lg flex items-center justify-center text-lg shrink-0 bg-gray-700">
        {template.icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-gray-200 group-hover:text-white truncate">
          {template.name}
        </div>
        <div className="text-xs text-gray-500 mt-1 line-clamp-2">
          {template.description}
        </div>
        <div className="flex items-center gap-2 mt-2">
          <span className="text-xs text-gray-600">
            {template.nodes.length} 个节点
          </span>
          <span className="text-xs text-gray-600">
            {template.edges.length} 条连线
          </span>
        </div>
      </div>
    </button>
  );
}
