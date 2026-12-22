#!/usr/bin/env node

const BASE_URL = 'http://localhost:5002';

const routes = [
  '/api/health',
  '/api/agents',
  '/api/conversations',
  '/api/tasks',
  '/api/knowledge',
  '/api/knowledge-bases',
  '/api/crawler',
  '/api/extract',
  '/api/accounts',
  '/api/ai-hub/models',
  '/api/ai-hub/routing',
  '/api/ai-hub/usage',
  '/api/ai-hub/cost',
  '/api/enterprise/departments',
  '/api/enterprise/employees',
  '/api/marketing/analytics',
  '/api/publish/config',
  '/api/status',
  '/api/monitoring/alerts',
  '/api/notifications',
];

async function testRoute(route) {
  try {
    const response = await fetch(`${BASE_URL}${route}`, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
    });
    const contentType = response.headers.get('content-type');
    const isJson = contentType?.includes('application/json');
    return { route, status: response.status, success: response.ok, isJson, contentType };
  } catch (error) {
    return { route, status: 0, success: false, isJson: false, error: error.message };
  }
}

async function main() {
  console.log('Testing API routes on', BASE_URL);
  console.log('='.repeat(60));

  const results = [];
  for (const route of routes) {
    const result = await testRoute(route);
    results.push(result);
    const icon = result.success && result.isJson ? '✅' : '❌';
    console.log(`${icon} ${route} - Status: ${result.status}`);
  }

  const success = results.filter(r => r.success && r.isJson).length;
  const failed = results.length - success;

  console.log('='.repeat(60));
  console.log(`Total: ${results.length} routes`);
  console.log(`Success: ${success}`);
  console.log(`Failed: ${failed}`);

  if (failed > 0) {
    console.log('\nFailed routes:');
    results.filter(r => !r.success || !r.isJson).forEach(r => {
      console.log(`  ${r.route}: ${r.status || 'Error'} - ${r.error || ''}`);
    });
  }
}

main().catch(console.error);
