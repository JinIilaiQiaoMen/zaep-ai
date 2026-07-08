/**
 * ZAEP API Client - 连接 http://localhost:5002 的真实API
 */
const API_BASE = 'http://localhost:5002/api';

async function fetchAPI(endpoint, options = {}) {
  try {
    const url = `${API_BASE}${endpoint}`;
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn(`[API] ${endpoint} failed:`, err.message);
    return null;
  }
}

// Dashboard Stats
async function getDashboardStats() {
  return fetchAPI('/dashboard/stats');
}

// Agents
async function getAgents(params = '') {
  return fetchAPI(`/agents${params ? '?' + params : ''}`);
}

// Conversation Boxes
async function getConversationBoxes(params = '') {
  return fetchAPI(`/conversation-boxes${params ? '?' + params : ''}`);
}

// Conversation Box Messages
async function getBoxMessages(boxId) {
  return fetchAPI(`/conversation-boxes/${boxId}/messages`);
}

// Trade Dashboard Data
async function getTradeDashboard() {
  return fetchAPI('/trade/dashboard-data');
}

// Trade Orders
async function getTradeOrders(params = '') {
  return fetchAPI(`/trade-data/orders${params ? '?' + params : ''}`);
}

// Trade Customers
async function getTradeCustomers(params = '') {
  return fetchAPI(`/trade-data/customers${params ? '?' + params : ''}`);
}

// Trade Monthly Revenue
async function getTradeMonthlyRevenue(months = 7) {
  return fetchAPI(`/trade-data/monthly-revenue?months=${months}`);
}

// Crawler Tasks
async function getCrawlerTasks(params = '') {
  return fetchAPI(`/crawler${params ? '?' + params : ''}`);
}

// AI Hub Models
async function getAIHubModels(params = '') {
  return fetchAPI(`/ai-hub/models${params ? '?' + params : ''}`);
}

// AI Hub Active Model
async function getActiveModel() {
  return fetchAPI('/ai-hub/active-model');
}

// AI Hub Usage
async function getAIHubUsage(range = '7d') {
  return fetchAPI(`/ai-hub/usage?range=${range}`);
}

// AI Hub Cost
async function getAIHubCost() {
  return fetchAPI('/ai-hub/cost');
}

// Trade Data Stats
async function getTradeStats() {
  return fetchAPI('/trade-data/stats');
}

// Utilities
function formatNumber(num) {
  if (num >= 10000) return (num / 10000).toFixed(1) + 'W';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
  return String(num);
}

function formatCurrency(num) {
  if (num >= 10000) return '¥' + (num / 10000).toFixed(1) + '万';
  if (num >= 1000) return '¥' + (num / 1000).toFixed(1) + 'K';
  return '¥' + num;
}

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diff = now - then;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return Math.floor(diff / 60000) + '分钟前';
  if (diff < 86400000) return Math.floor(diff / 3600000) + '小时前';
  if (diff < 604800000) return Math.floor(diff / 86400000) + '天前';
  return new Date(dateStr).toLocaleDateString('zh-CN');
}

function getStatusText(status) {
  const map = {
    'active': '活跃', 'inactive': '未激活',
    'pending': '待处理', 'in_progress': '进行中', 'completed': '已完成',
    'running': '运行中', 'failed': '失败', 'cancelled': '已取消',
    'standby': '待命中', 'processing': '处理中',
  };
  return map[status] || status;
}

function getStatusColor(status) {
  const map = {
    'active': '#10b981', 'completed': '#10b981',
    'in_progress': '#2563eb', 'running': '#2563eb', 'processing': '#2563eb',
    'pending': '#f59e0b', 'standby': '#f59e0b',
    'failed': '#ef4444', 'inactive': '#94a3b8', 'cancelled': '#94a3b8',
  };
  return map[status] || '#94a3b8';
}
