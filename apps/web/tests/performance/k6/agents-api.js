import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend } from 'k6/metrics';

// 自定义指标
const errorRate = new Rate('errors');
const responseTimeTrend = new Trend('response_time', true);

export const options = {
  scenarios: {
    smoke: {
      executor: 'constant-vus',
      vus: 5,
      duration: '30s',
      tags: { test_type: 'smoke' },
    },
    load: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 50 },
        { duration: '5m', target: 50 },
        { duration: '2m', target: 0 },
      ],
      tags: { test_type: 'load' },
      startTime: '1m',
    },
    stress: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '2m', target: 100 },
        { duration: '5m', target: 200 },
        { duration: '2m', target: 300 },
        { duration: '2m', target: 0 },
      ],
      tags: { test_type: 'stress' },
      startTime: '10m',
    },
    soak: {
      executor: 'constant-vus',
      vus: 50,
      duration: '4h',
      tags: { test_type: 'soak' },
      startTime: '20m',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<500', 'p(99)<1000'],
    http_req_failed: ['rate<0.01'],
    errors: ['rate<0.05'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5002';
const API_KEY = __ENV.API_KEY || 'test_api_key';

const defaultParams = {
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${API_KEY}`,
  },
};

export function setup() {
  console.log(`🚀 开始性能测试，目标地址: ${BASE_URL}`);
  console.log(`📊 测试场景: ${__ENV.SCENARIO || 'smoke'}`);
}

export default function() {
  group('智能体 API - 性能测试', function() {
    // 1. 获取智能体列表
    group('获取智能体列表', function() {
      const response = http.get(`${BASE_URL}/api/agents`, defaultParams);
      
      check(response, {
        '状态码是 200': (r) => r.status === 200,
        '响应时间小于 500ms': (r) => r.timings.duration < 500,
      }) || errorRate.add(1);

      responseTimeTrend.add(response.timings.duration);
    });

    // 2. 创建智能体
    group('创建智能体', function() {
      const payload = JSON.stringify({
        name: `测试智能体-${Date.now()}-${Math.random()}`,
        role: 'developer',
        description: '这是一个性能测试用的智能体'
      });

      const response = http.post(`${BASE_URL}/api/agents`, payload, defaultParams);
      
      check(response, {
        '状态码是 200 或 201': (r) => r.status === 200 || r.status === 201,
        '响应时间小于 1000ms': (r) => r.timings.duration < 1000,
      }) || errorRate.add(1);

      responseTimeTrend.add(response.timings.duration);
    });

    // 3. 获取单个智能体详情
    group('获取智能体详情', function() {
      const response = http.get(`${BASE_URL}/api/agents/1`, defaultParams);
      
      check(response, {
        '状态码是 200 或 404': (r) => r.status === 200 || r.status === 404,
        '响应时间小于 500ms': (r) => r.timings.duration < 500,
      }) || errorRate.add(1);

      responseTimeTrend.add(response.timings.duration);
    });
  });

  sleep(Math.random() * 2 + 1);
}

export function teardown(data) {
  console.log('🏁 性能测试完成');
}
