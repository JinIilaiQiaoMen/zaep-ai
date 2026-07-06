const http = require('http');

function searchKnowledgeBase(query) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({
      knowledgeBaseId: 'kb_default',
      query: query,
      limit: 5,
      mode: 'keyword',
    });

    const options = {
      hostname: 'localhost',
      port: 5002,
      path: '/api/knowledge-bases/search',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData),
      },
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try {
          const result = JSON.parse(data);
          resolve({ status: res.statusCode, result });
        } catch (e) {
          resolve({ status: res.statusCode, data });
        }
      });
    });

    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

async function main() {
  const query = '文档';
  console.log(`搜索: "${query}"`);
  try {
    const { status, result } = await searchKnowledgeBase(query);
    console.log(`状态: ${status}`);
    console.log('完整返回:', JSON.stringify(result, null, 2).slice(0, 2000));
  } catch (e) {
    console.log('错误:', e.message);
  }
}

main().catch(console.error);
