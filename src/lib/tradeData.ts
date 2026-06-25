export interface Customer {
  id: string;
  name: string;
  company: string;
  industry: string;
  country: string;
  email: string;
  phone: string;
  totalOrders: number;
  totalAmount: number;
  tier: 'VIP' | 'Premium' | 'Standard';
  status: 'active' | 'inactive';
  createdAt: string;
  lastContact?: string;
  tags: string[];
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  cost: number;
  stock: number;
  description: string;
  status: 'active' | 'draft' | 'archived';
  createdAt: string;
}

export interface Order {
  id: string;
  orderNo: string;
  customerId: string;
  customerName: string;
  items: OrderItem[];
  subtotal: number;
  tax: number;
  total: number;
  currency: string;
  status: 'draft' | 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled' | 'returned';
  paymentStatus: 'unpaid' | 'partial' | 'paid' | 'refunded';
  shippingAddress: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  expectedDelivery?: string;
}

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  price: number;
  subtotal: number;
}

export interface Supplier {
  id: string;
  name: string;
  company: string;
  country: string;
  email: string;
  phone: string;
  contactPerson: string;
  products: string[];
  rating: number;
  status: 'active' | 'inactive';
  createdAt: string;
}

export interface SalesData {
  month: string;
  revenue: number;
  orders: number;
  customers: number;
  avgOrderValue: number;
}

export interface ProductSales {
  name: string;
  revenue: number;
  quantity: number;
  percentage: number;
}

export interface RegionData {
  name: string;
  revenue: number;
  percentage: number;
  color: string;
}

export interface DashboardStats {
  totalRevenue: number;
  totalOrders: number;
  avgOrderValue: number;
  activeCustomers: number;
  growthRate: number;
  revenueChange: number;
  ordersChange: number;
  customersChange: number;
}

export interface AIRecommendation {
  id: string;
  type: 'inventory' | 'marketing' | 'pricing' | 'customer_retention' | 'expansion';
  priority: 'high' | 'medium' | 'low';
  title: string;
  description: string;
  actionItems: string[];
  expectedImpact: string;
  createdAt: string;
}

export interface BusinessInsight {
  id: string;
  type: 'trend' | 'anomaly' | 'opportunity' | 'risk';
  category: 'sales' | 'inventory' | 'customer' | 'operation';
  title: string;
  description: string;
  impact: 'high' | 'medium' | 'low';
  relatedData: any;
  createdAt: string;
}

const generateId = () => `id_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

const getRandomInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

const getRandomFloat = (min: number, max: number) => Math.random() * (max - min) + min;

const getRandomItem = <T>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

const customers: Customer[] = [
  {
    id: 'cust_001',
    name: '张伟',
    company: '上海创新科技有限公司',
    industry: '电子科技',
    country: '中国',
    email: 'zhangwei@example.com',
    phone: '+86 138 0000 0001',
    totalOrders: 47,
    totalAmount: 1245000,
    tier: 'VIP',
    status: 'active',
    createdAt: '2024-01-15',
    lastContact: '2024-12-10',
    tags: ['高价值客户', '长期合作', '电子行业']
  },
  {
    id: 'cust_002',
    name: 'John Smith',
    company: 'Tech Solutions Inc.',
    industry: 'Software',
    country: '美国',
    email: 'john.smith@example.com',
    phone: '+1 555 123 4567',
    totalOrders: 32,
    totalAmount: 892000,
    tier: 'Premium',
    status: 'active',
    createdAt: '2024-02-20',
    lastContact: '2024-12-08',
    tags: ['北美客户', '技术公司', '增长潜力']
  },
  {
    id: 'cust_003',
    name: '田中太郎',
    company: '東京商事株式会社',
    industry: '贸易',
    country: '日本',
    email: 'tanaka@example.jp',
    phone: '+81 3 1234 5678',
    totalOrders: 25,
    totalAmount: 678000,
    tier: 'Premium',
    status: 'active',
    createdAt: '2024-03-10',
    lastContact: '2024-12-05',
    tags: ['日本市场', '贸易公司']
  },
  {
    id: 'cust_004',
    name: '李明',
    company: '深圳科技集团',
    industry: '制造业',
    country: '中国',
    email: 'liming@example.com',
    phone: '+86 139 0000 0002',
    totalOrders: 58,
    totalAmount: 1568000,
    tier: 'VIP',
    status: 'active',
    createdAt: '2024-01-05',
    lastContact: '2024-12-12',
    tags: ['VIP客户', '制造业', '高频率订单']
  },
  {
    id: 'cust_005',
    name: 'Marie Dubois',
    company: 'Paris Import Export',
    industry: '贸易',
    country: '法国',
    email: 'marie@example.fr',
    phone: '+33 1 23 45 67 89',
    totalOrders: 18,
    totalAmount: 456000,
    tier: 'Standard',
    status: 'active',
    createdAt: '2024-04-15',
    lastContact: '2024-11-28',
    tags: ['欧洲客户', '进出口']
  },
  {
    id: 'cust_006',
    name: '王芳',
    company: '北京电子商务有限公司',
    industry: '电商',
    country: '中国',
    email: 'wangfang@example.com',
    phone: '+86 136 0000 0003',
    totalOrders: 72,
    totalAmount: 1892000,
    tier: 'VIP',
    status: 'active',
    createdAt: '2024-01-20',
    lastContact: '2024-12-15',
    tags: ['电商平台', '大批量订单', '战略合作']
  },
  {
    id: 'cust_007',
    name: 'Carlos Rodriguez',
    company: 'Mexico Trading Co.',
    industry: '贸易',
    country: '墨西哥',
    email: 'carlos@example.mx',
    phone: '+52 55 1234 5678',
    totalOrders: 15,
    totalAmount: 324000,
    tier: 'Standard',
    status: 'active',
    createdAt: '2024-05-10',
    lastContact: '2024-11-20',
    tags: ['拉美市场', '新兴客户']
  },
  {
    id: 'cust_008',
    name: '赵磊',
    company: '广州进出口贸易公司',
    industry: '贸易',
    country: '中国',
    email: 'zhaolei@example.com',
    phone: '+86 137 0000 0004',
    totalOrders: 38,
    totalAmount: 925000,
    tier: 'Premium',
    status: 'active',
    createdAt: '2024-02-25',
    lastContact: '2024-12-09',
    tags: ['进出口', '广东地区', '稳定客户']
  }
];

const products: Product[] = [
  {
    id: 'prod_001',
    name: '智能无线耳机 Pro',
    sku: 'AUDIO-001',
    category: '音频设备',
    price: 1299,
    cost: 580,
    stock: 2450,
    description: '高端无线降噪耳机，支持主动降噪和空间音频',
    status: 'active',
    createdAt: '2024-01-10'
  },
  {
    id: 'prod_002',
    name: '便携充电宝 20000mAh',
    sku: 'POWER-002',
    category: '移动电源',
    price: 199,
    cost: 85,
    stock: 8500,
    description: '大容量移动电源，支持双向快充',
    status: 'active',
    createdAt: '2024-01-15'
  },
  {
    id: 'prod_003',
    name: '智能家居套装',
    sku: 'SMART-003',
    category: '智能家居',
    price: 899,
    cost: 420,
    stock: 1200,
    description: '完整智能家居解决方案，支持语音控制',
    status: 'active',
    createdAt: '2024-02-01'
  },
  {
    id: 'prod_004',
    name: '防水运动手表',
    sku: 'WATCH-004',
    category: '可穿戴设备',
    price: 699,
    cost: 310,
    stock: 3200,
    description: '专业运动手表，支持50米防水和心率监测',
    status: 'active',
    createdAt: '2024-02-10'
  },
  {
    id: 'prod_005',
    name: '超薄笔记本电脑支架',
    sku: 'ACC-005',
    category: '配件',
    price: 149,
    cost: 55,
    stock: 15000,
    description: '人体工学设计，可调节高度，铝合金材质',
    status: 'active',
    createdAt: '2024-02-20'
  },
  {
    id: 'prod_006',
    name: '机械键盘 RGB版',
    sku: 'KB-006',
    category: '电脑外设',
    price: 499,
    cost: 220,
    stock: 4200,
    description: '全键无冲，RGB背光，Cherry MX轴体',
    status: 'active',
    createdAt: '2024-03-01'
  },
  {
    id: 'prod_007',
    name: '无线鼠标 Pro',
    sku: 'MOUSE-007',
    category: '电脑外设',
    price: 259,
    cost: 110,
    stock: 6800,
    description: '人体工学设计，多设备切换，2.4G+蓝牙双模',
    status: 'active',
    createdAt: '2024-03-15'
  },
  {
    id: 'prod_008',
    name: '4K高清摄像头',
    sku: 'CAM-008',
    category: '电脑外设',
    price: 399,
    cost: 170,
    stock: 2800,
    description: '1080P/4K自动对焦，内置降噪麦克风',
    status: 'active',
    createdAt: '2024-03-25'
  }
];

const suppliers: Supplier[] = [
  {
    id: 'supp_001',
    name: '陈经理',
    company: '深圳电子制造有限公司',
    country: '中国',
    email: 'chen@sz-electronics.com',
    phone: '+86 755 1234 5678',
    contactPerson: '陈经理',
    products: ['AUDIO-001', 'CAM-008'],
    rating: 4.8,
    status: 'active',
    createdAt: '2023-06-10'
  },
  {
    id: 'supp_002',
    name: 'David Park',
    company: 'Korean Tech Supplies',
    country: '韩国',
    email: 'david@kt-supply.kr',
    phone: '+82 10 1234 5678',
    contactPerson: 'David Park',
    products: ['POWER-002', 'SMART-003'],
    rating: 4.6,
    status: 'active',
    createdAt: '2023-07-15'
  },
  {
    id: 'supp_003',
    name: '王伟',
    company: '东莞塑胶五金制品厂',
    country: '中国',
    email: 'wang@dg-plastic.com',
    phone: '+86 769 8765 4321',
    contactPerson: '王伟',
    products: ['ACC-005', 'MOUSE-007'],
    rating: 4.5,
    status: 'active',
    createdAt: '2023-08-20'
  },
  {
    id: 'supp_004',
    name: '佐藤健',
    company: '日本精密电子株式会社',
    country: '日本',
    email: 'sato@jpelectronics.jp',
    phone: '+81 3 9876 5432',
    contactPerson: '佐藤健',
    products: ['WATCH-004', 'KB-006'],
    rating: 4.9,
    status: 'active',
    createdAt: '2023-09-10'
  }
];

const generateOrders = (count: number): Order[] => {
  const orders: Order[] = [];
  const now = new Date();
  
  for (let i = 0; i < count; i++) {
    const date = new Date(now.getTime() - getRandomInt(1, 365) * 24 * 60 * 60 * 1000);
    const customer = getRandomItem(customers);
    const items: OrderItem[] = [];
    const itemCount = getRandomInt(1, 5);
    
    for (let j = 0; j < itemCount; j++) {
      const product = getRandomItem(products);
      const quantity = getRandomInt(1, 20);
      items.push({
        id: generateId(),
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        quantity,
        price: product.price,
        subtotal: product.price * quantity
      });
    }
    
    const subtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
    const tax = subtotal * 0.13;
    const statuses: Order['status'][] = ['draft', 'pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned'];
    const paymentStatuses: Order['paymentStatus'][] = ['unpaid', 'partial', 'paid', 'refunded'];
    
    orders.push({
      id: `order_${String(i + 1).padStart(4, '0')}`,
      orderNo: `ORD-${date.getFullYear()}-${String(i + 1).padStart(5, '0')}`,
      customerId: customer.id,
      customerName: customer.name,
      items,
      subtotal,
      tax,
      total: subtotal + tax,
      currency: 'CNY',
      status: getRandomInt(1, 10) <= 6 ? 'delivered' : getRandomItem(statuses),
      paymentStatus: getRandomInt(1, 10) <= 7 ? 'paid' : getRandomItem(paymentStatuses),
      shippingAddress: `${customer.company} - ${customer.country}`,
      notes: getRandomInt(1, 3) === 1 ? '请在工作日送货' : undefined,
      createdAt: date.toISOString(),
      updatedAt: new Date(date.getTime() + getRandomInt(1, 72) * 60 * 60 * 1000).toISOString(),
      expectedDelivery: getRandomInt(1, 10) <= 7 ? 
        new Date(date.getTime() + getRandomInt(3, 14) * 24 * 60 * 60 * 1000).toISOString() : undefined
    });
  }
  
  return orders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
};

const orders = generateOrders(150);

const generateSalesData = (months: number): SalesData[] => {
  const data: SalesData[] = [];
  const now = new Date();
  
  for (let i = months - 1; i >= 0; i--) {
    const date = new Date(now);
    date.setMonth(date.getMonth() - i);
    
    const baseRevenue = 80000 + Math.random() * 150000;
    const revenue = Math.round(baseRevenue);
    const orderCount = Math.round(revenue / (1000 + Math.random() * 500));
    
    data.push({
      month: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`,
      revenue,
      orders: orderCount,
      customers: Math.round(orderCount * 0.6),
      avgOrderValue: Math.round(revenue / orderCount)
    });
  }
  
  return data;
};

const salesData = generateSalesData(12);

const generateProductSales = (): ProductSales[] => {
  const totalRevenue = products.reduce((sum, product) => {
    const productOrders = orders.filter(order => 
      order.items.some(item => item.productId === product.id)
    );
    const revenue = productOrders.reduce((orderSum, order) => {
      const itemSum = order.items
        .filter(item => item.productId === product.id)
        .reduce((sum, item) => sum + item.subtotal, 0);
      return orderSum + itemSum;
    }, 0);
    return sum + revenue;
  }, 0);
  
  return products.map(product => {
    const productOrders = orders.filter(order => 
      order.items.some(item => item.productId === product.id)
    );
    const revenue = productOrders.reduce((orderSum, order) => {
      const itemSum = order.items
        .filter(item => item.productId === product.id)
        .reduce((sum, item) => sum + item.subtotal, 0);
      return orderSum + itemSum;
    }, 0);
    const quantity = productOrders.reduce((orderSum, order) => {
      const itemSum = order.items
        .filter(item => item.productId === product.id)
        .reduce((sum, item) => sum + item.quantity, 0);
      return orderSum + itemSum;
    }, 0);
    
    return {
      name: product.name,
      revenue,
      quantity,
      percentage: totalRevenue > 0 ? (revenue / totalRevenue) * 100 : 0
    };
  }).sort((a, b) => b.revenue - a.revenue);
};

const productSalesData = generateProductSales();

const regionData: RegionData[] = [
  { name: '北美', revenue: 980000, percentage: 35, color: '#3b82f6' },
  { name: '欧洲', revenue: 700000, percentage: 25, color: '#10b981' },
  { name: '亚太', revenue: 560000, percentage: 20, color: '#f59e0b' },
  { name: '中国', revenue: 420000, percentage: 15, color: '#ef4444' },
  { name: '其他', revenue: 140000, percentage: 5, color: '#8b5cf6' }
];

const generateInsights = (): BusinessInsight[] => {
  return [
    {
      id: generateId(),
      type: 'trend',
      category: 'sales',
      title: 'Q4收入增长趋势分析',
      description: 'Q4季度收入相比Q3增长23.5%，主要得益于北美市场的强劲表现',
      impact: 'high',
      relatedData: { quarter: 'Q4', growth: 23.5, region: '北美' },
      createdAt: new Date().toISOString()
    },
    {
      id: generateId(),
      type: 'opportunity',
      category: 'inventory',
      title: '高库存产品促销机会',
      description: '产品"便携充电宝"库存超过10000件，建议开展促销活动清理库存',
      impact: 'medium',
      relatedData: { product: '便携充电宝', stock: 10000, suggestedAction: '促销' },
      createdAt: new Date().toISOString()
    },
    {
      id: generateId(),
      type: 'anomaly',
      category: 'customer',
      title: 'VIP客户订单量下降',
      description: 'VIP客户"John Smith"最近30天订单量下降42%，可能存在流失风险',
      impact: 'high',
      relatedData: { customer: 'John Smith', change: -42, period: '30天' },
      createdAt: new Date().toISOString()
    },
    {
      id: generateId(),
      type: 'trend',
      category: 'sales',
      title: '智能家居产品销量上升',
      description: '智能家居套装销量在过去2个月增长32%，反映市场对智能产品的需求增加',
      impact: 'medium',
      relatedData: { product: '智能家居套装', growth: 32, period: '2个月' },
      createdAt: new Date().toISOString()
    },
    {
      id: generateId(),
      type: 'risk',
      category: 'operation',
      title: '供应商交货延迟风险',
      description: '日本供应商"日本精密电子"最近3批货平均延迟2天，建议寻找备选供应商',
      impact: 'medium',
      relatedData: { supplier: '日本精密电子', avgDelay: '2天', count: 3 },
      createdAt: new Date().toISOString()
    }
  ];
};

const generateRecommendations = (): AIRecommendation[] => {
  return [
    {
      id: generateId(),
      type: 'inventory',
      priority: 'high',
      title: '智能无线耳机库存优化建议',
      description: '基于历史销售数据，建议将智能无线耳机的目标库存从2000件调整为2500件，以应对Q1的需求增长',
      actionItems: [
        '增加目标库存量至2500件',
        '安排供应商在12月前交货',
        '更新库存预警阈值',
        '准备季节性促销活动'
      ],
      expectedImpact: '预计可减少缺货率28%，增加销售额约15万元',
      createdAt: new Date().toISOString()
    },
    {
      id: generateId(),
      type: 'marketing',
      priority: 'medium',
      title: '欧洲市场扩张计划',
      description: '欧洲市场最近增长18%，建议增加在欧洲的营销投入，重点推广智能手表和无线耳机',
      actionItems: [
        '增加在欧洲的广告预算',
        '建立欧洲本地仓库',
        '开发多语言网站',
        '参加欧洲电子展会'
      ],
      expectedImpact: '预计可增加欧洲市场份额5-8%',
      createdAt: new Date().toISOString()
    },
    {
      id: generateId(),
      type: 'customer_retention',
      priority: 'high',
      title: 'VIP客户关怀计划',
      description: '分析显示VIP客户贡献了65%的收入，建议实施VIP关怀计划提高客户忠诚度',
      actionItems: [
        '创建VIP专属客服通道',
        '提供VIP专属折扣',
        '定期产品推荐',
        '生日和节日问候'
      ],
      expectedImpact: '预计可将VIP客户流失率从8%降至3%',
      createdAt: new Date().toISOString()
    },
    {
      id: generateId(),
      type: 'pricing',
      priority: 'medium',
      title: '价格策略优化建议',
      description: '分析显示机械键盘和无线鼠标价格弹性较高，建议适度涨价10-15%',
      actionItems: [
        '进行A/B价格测试',
        '制定分区域定价策略',
        '优化促销价格组合',
        '调整价格梯度'
      ],
      expectedImpact: '预计可增加利润率约3-5个百分点',
      createdAt: new Date().toISOString()
    }
  ];
};

export const tradeDataService = {
  getCustomers: async (): Promise<Customer[]> => customers,
  
  getCustomerById: async (id: string): Promise<Customer | undefined> => 
    customers.find(c => c.id === id),
  
  getProducts: async (): Promise<Product[]> => products,
  
  getProductById: async (id: string): Promise<Product | undefined> => 
    products.find(p => p.id === id),
  
  getOrders: async (limit?: number, status?: Order['status']): Promise<Order[]> => {
    let result = [...orders];
    if (status) {
      result = result.filter(o => o.status === status);
    }
    if (limit) {
      result = result.slice(0, limit);
    }
    return result;
  },
  
  getOrderById: async (id: string): Promise<Order | undefined> => 
    orders.find(o => o.id === id),
  
  getSuppliers: async (): Promise<Supplier[]> => suppliers,
  
  getSalesData: async (months?: number): Promise<SalesData[]> => 
    months ? salesData.slice(-months) : salesData,
  
  getProductSales: async (): Promise<ProductSales[]> => productSalesData,
  
  getRegionData: async (): Promise<RegionData[]> => regionData,
  
  getDashboardStats: async (): Promise<DashboardStats> => {
    const currentMonth = salesData[salesData.length - 1];
    const previousMonth = salesData[salesData.length - 2];
    
    const revenueChange = previousMonth ? 
      ((currentMonth.revenue - previousMonth.revenue) / previousMonth.revenue) * 100 : 0;
    
    const ordersChange = previousMonth ? 
      ((currentMonth.orders - previousMonth.orders) / previousMonth.orders) * 100 : 0;
    
    const customersChange = previousMonth ? 
      ((currentMonth.customers - previousMonth.customers) / previousMonth.customers) * 100 : 0;
    
    return {
      totalRevenue: salesData.reduce((sum, d) => sum + d.revenue, 0),
      totalOrders: orders.length,
      avgOrderValue: Math.round(orders.reduce((sum, o) => sum + o.total, 0) / orders.length),
      activeCustomers: customers.filter(c => c.status === 'active').length,
      growthRate: 12.5,
      revenueChange: Math.round(revenueChange * 10) / 10,
      ordersChange: Math.round(ordersChange * 10) / 10,
      customersChange: Math.round(customersChange * 10) / 10
    };
  },
  
  getInsights: async (): Promise<BusinessInsight[]> => generateInsights(),
  
  getRecommendations: async (): Promise<AIRecommendation[]> => generateRecommendations(),
  
  generateBusinessPlan: async (timeframe: 'quarterly' | 'yearly'): Promise<any> => {
    const stats = await tradeDataService.getDashboardStats();
    const insights = await tradeDataService.getInsights();
    const recommendations = await tradeDataService.getRecommendations();
    
    return {
      timeframe,
      generatedAt: new Date().toISOString(),
      executiveSummary: `基于当前数据分析，${timeframe === 'quarterly' ? '下一季度' : '明年'}预计收入增长15-20%。`,
      keyObjectives: [
        '拓展欧洲和亚洲市场',
        '增加产品种类15%',
        '提高客户留存率至95%',
        '优化供应链降低成本10%'
      ],
      actionPlan: recommendations.slice(0, 3),
      riskAnalysis: [
        { risk: '供应链延迟', likelihood: 'medium', mitigation: '寻找备选供应商' },
        { risk: '市场竞争', likelihood: 'high', mitigation: '加强产品创新和差异化' },
        { risk: '汇率波动', likelihood: 'medium', mitigation: '使用金融工具对冲风险' }
      ],
      resourceRequirements: {
        budget: '500万元',
        personnel: '增加10名员工',
        technology: '升级ERP和CRM系统'
      },
      expectedOutcomes: {
        revenue: '预计年收入增长20%',
        profit: '利润率提高3-5个百分点',
        marketShare: '增加2-3个百分点',
        customerSatisfaction: '提高至95分'
      }
    };
  }
};
