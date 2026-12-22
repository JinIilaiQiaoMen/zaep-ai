const fs = require('fs');
const path = require('path');
const http = require('http');

const COOKIES = process.env.XHS_COOKIES;
const ACCOUNT_NAME = process.env.XHS_ACCOUNT_NAME || '小红书账号';

if (!COOKIES) {
  console.error('错误：请设置环境变量 XHS_COOKIES');
  console.error('示例：XHS_COOKIES="a1=xxx; web_session=xxx" node scripts/configure-xhs-account.js');
  process.exit(1);
}

const body = JSON.stringify({
  platform: 'xiaohongshu',
  accountName: ACCOUNT_NAME,
  cookies: COOKIES,
  metadata: {
    notes: '通过脚本配置的小红书账号',
    loginUrl: 'https://www.xiaohongshu.com',
  },
});

const options = {
  hostname: 'localhost',
  port: 5002,
  path: '/api/accounts',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
  },
};

const req = http.request(options, (res) => {
  let data = '';
  res.on('data', (chunk) => {
    data += chunk;
  });
  res.on('end', () => {
    try {
      const result = JSON.parse(data);
      if (result.success) {
        console.log('✅ 小红书账号配置成功！');
        console.log('账号ID:', result.data.id);
        console.log('账号名称:', result.data.accountName);
      } else {
        console.error('❌ 配置失败:', result.error);
      }
    } catch (error) {
      console.error('❌ 响应解析失败:', data);
    }
  });
});

req.on('error', (error) => {
  console.error('❌ 请求失败:', error.message);
});

req.write(body);
req.end();