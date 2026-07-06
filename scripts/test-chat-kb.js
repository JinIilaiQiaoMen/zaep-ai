const http = require('http');

function testChat() {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({
      agentId: '1783135106069',
      message: 'AI能力中台模型统一管理修复报告讲的是什么内容？',
      conversationHistory: [],
    });

    const options = {
      hostname: 'localhost',
      port: 5002,
      path: '/api/chat',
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
        resolve({ status: res.statusCode, data });
      });
    });

    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

async function main() {
  console.log('测试聊天API知识库检索...\n');
  try {
    const { status, data } = await testChat();
    console.log(`状态: ${status}`);
    
    // 解析SSE数据
    const lines = data.split('\n');
    let content = '';
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        const jsonStr = line.slice(6);
        if (jsonStr === '[DONE]') break;
        try {
          const json = JSON.parse(jsonStr);
          if (json.content) content += json.content;
        } catch(e) {}
      }
    }
    
    console.log('\n=== 回复内容 ===');
    console.log(content.slice(0, 2000));
  } catch (e) {
    console.log('错误:', e.message);
  }
}

main().catch(console.error);
