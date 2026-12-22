const http = require('http');

function searchKnowledgeBase(query) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({
      knowledgeBaseId: 'kb_default',
      query: query,
      topK: 5,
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
  const queries = ['知识库', '文档', 'AI', '财务', '员工'];
  
  for (const query of queries) {
    console.log(`\n=== 搜索: "${query}" ===`);
    try {
      const { status, result } = await searchKnowledgeBase(query);
      console.log(`状态: ${status}`);
      if (result.success) {
        const results = result.data?.data || result.data || [];
        console.log(`结果数: ${results.length}`);
        results.slice(0, 3).forEach((r, i) => {
          console.log(`  ${i + 1}. ${r.fileName || r.title} - 分数: ${r.matchScore || r._score || 'N/A'}`);
        });
      } else {
        console.log('失败:', result.error || JSON.stringify(result));
      }
    } catch (e) {
      console.log('错误:', e.message);
    }
  }
}

main().catch(console.error);
