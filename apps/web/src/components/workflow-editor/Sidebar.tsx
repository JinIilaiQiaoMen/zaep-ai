"use client";

import { useState } from 'react';

// ==================== 类型定义 ====================

interface NodeTypeDefinition {
  type: string;
  name: string;
  icon: string;
  category: string;
  description: string;
  color: string;
  defaultData: Record<string, unknown>;
}

interface SidebarProps {
  nodeTypeDefinitions: NodeTypeDefinition[];
  onAddNode: (type: string) => void;
}

// ==================== 节点分类 ====================

const categories = [
  { key: '基础', label: '基础节点' },
  { key: 'AI', label: 'AI 节点' },
  { key: '控制', label: '控制节点' },
  { key: '集成', label: '集成节点' },
];

// ==================== 组件 ====================

export function Sidebar({ nodeTypeDefinitions, onAddNode }: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');

  // 按分类分组
  const grouped = categories.map((cat) => ({
    ...cat,
    items: nodeTypeDefinitions.filter(
      (d) =>
        d.category === cat.key &&
        (searchQuery === '' ||
          d.name.includes(searchQuery) ||
          d.description.includes(searchQuery))
    ),
  })).filter((cat) => cat.items.length > 0);

  return (
    <div className="w-64 border-r border-gray-700 bg-gray-900 overflow-y-auto flex flex-col">
      {/* 搜索 */}
      <div className="p-3 border-b border-gray-700">
        <div className="relative">
          <input
            type="text"
            placeholder="搜索节点..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-8 px-3 pl-8 rounded-md bg-gray-800 border border-gray-600 text-sm text-gray-200 placeholder:text-gray-500 focus:outline-none focus:border-blue-500"
          />
          <svg
            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>
      </div>

      {/* 节点列表 */}
      <div className="flex-1 p-3 space-y-4">
        {grouped.map((category) => (
          <div key={category.key}>
            <h4 className="text-xs font-medium text-gray-500 mb-2 uppercase tracking-wider">
              {category.label}
            </h4>
            <div className="space-y-1.5">
              {category.items.map((nodeType) => (
                <button
                  key={nodeType.type}
                  className="w-full flex items-center gap-2.5 p-2 rounded-md bg-gray-800 border border-gray-700 hover:border-gray-600 hover:bg-gray-750 transition-colors cursor-pointer text-left group"
                  onClick={() => onAddNode(nodeType.type)}
                >
                  <div
                    className="w-7 h-7 rounded flex items-center justify-center text-sm shrink-0"
                    style={{ backgroundColor: nodeType.color + '20', color: nodeType.color }}
                  >
                    {nodeType.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-gray-200 truncate group-hover:text-white">
                      {nodeType.name}
                    </div>
                    <div className="text-xs text-gray-500 truncate">
                      {nodeType.description}
                    </div>
                  </div>
                  <svg
                    className="w-4 h-4 text-gray-600 group-hover:text-gray-400 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
