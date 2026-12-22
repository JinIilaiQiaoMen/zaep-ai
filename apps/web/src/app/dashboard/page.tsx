'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Activity, Users, ShoppingCart, Clock, ArrowRight } from 'lucide-react';
import Link from 'next/link';

interface DashboardStats {
  activeAgents: number;
  pendingTasks: number;
  totalCustomers: number;
  pendingReview: number;
}

interface Activity {
  id: string;
  agentName: string;
  taskName: string;
  status: string;
  startTime: string;
  endTime?: string;
  duration: number;
}

interface RecentUsed {
  id: string;
  title: string;
  href: string;
  timestamp: string;
  type: string;
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [recentUsed, setRecentUsed] = useState<RecentUsed[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/dashboard/stats')
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          setStats(data.stats);
          setActivities(data.recentActivities || []);
          setRecentUsed(data.recentUsed || []);
        }
      })
      .catch(err => console.error('Failed to load dashboard:', err))
      .finally(() => setLoading(false));
  }, []);

  const statCards = [
    { title: '活跃智能体', value: stats?.activeAgents ?? '-', icon: Activity, color: 'text-blue-600', bg: 'bg-blue-50' },
    { title: '待处理任务', value: stats?.pendingTasks ?? '-', icon: Clock, color: 'text-amber-600', bg: 'bg-amber-50' },
    { title: '客户总数', value: stats?.totalCustomers ?? '-', icon: Users, color: 'text-green-600', bg: 'bg-green-50' },
    { title: '待审核', value: stats?.pendingReview ?? '-', icon: ShoppingCart, color: 'text-purple-600', bg: 'bg-purple-50' },
  ];

  const quickLinks = [
    { title: '对话面板', href: '/agent-console/chat', desc: '与 AI 智能体对话' },
    { title: '客户看板', href: '/trade/customers', desc: '管理客户数据' },
    { title: '全球3D看板', href: '/trade/global-dashboard', desc: '可视化全球贸易数据' },
    { title: '知识库', href: '/support/knowledge', desc: '管理企业知识' },
    { title: '模型管理', href: '/ai-hub/models', desc: '配置 AI 模型' },
    { title: '组织管理', href: '/enterprise/organization', desc: '企业组织架构' },
  ];

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-gray-900">智元企业AI中台</h1>
          <p className="text-gray-500 mt-1">欢迎回来，以下是平台运行概览</p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map(card => (
            <Card key={card.title}>
              <CardContent className="p-6 flex items-center gap-4">
                <div className={`p-3 rounded-lg ${card.bg}`}>
                  <card.icon className={`w-6 h-6 ${card.color}`} />
                </div>
                <div>
                  <p className="text-sm text-gray-500">{card.title}</p>
                  <p className="text-2xl font-bold">{loading ? '...' : card.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Quick Links */}
        <div>
          <h2 className="text-lg font-semibold mb-3">快速入口</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {quickLinks.map(link => (
              <Link key={link.href} href={link.href} className="block">
                <Card className="hover:shadow-md transition-shadow cursor-pointer">
                  <CardContent className="p-5 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-gray-900">{link.title}</p>
                      <p className="text-sm text-gray-500 mt-1">{link.desc}</p>
                    </div>
                    <ArrowRight className="w-5 h-5 text-gray-400" />
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>

        {/* Recent Activities */}
        {activities.length > 0 && (
          <div>
            <h2 className="text-lg font-semibold mb-3">最近活动</h2>
            <Card>
              <CardContent className="p-0">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-4 font-medium text-gray-600">智能体</th>
                      <th className="text-left p-4 font-medium text-gray-600">任务</th>
                      <th className="text-left p-4 font-medium text-gray-600">状态</th>
                      <th className="text-left p-4 font-medium text-gray-600">时间</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activities.map(activity => (
                      <tr key={activity.id} className="border-b last:border-0">
                        <td className="p-4">{activity.agentName}</td>
                        <td className="p-4">{activity.taskName}</td>
                        <td className="p-4">
                          <span className={`px-2 py-1 rounded text-xs font-medium ${
                            activity.status === 'completed' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'
                          }`}>
                            {activity.status === 'completed' ? '已完成' : '进行中'}
                          </span>
                        </td>
                        <td className="p-4 text-gray-500">
                          {new Date(activity.startTime).toLocaleString('zh-CN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
