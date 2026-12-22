const fs = require('fs');
const path = require('path');
const http = require('http');

const KB_ID = 'kb_default';

function uploadFile(filePath) {
  return new Promise((resolve, reject) => {
    const fileName = path.basename(filePath);
    const fileContent = fs.readFileSync(filePath);
    const boundary = '----Boundary' + Date.now();

    let body = Buffer.alloc(0);
    
    const addPart = (name, content, filename, contentType) => {
      let header = `--${boundary}\r\nContent-Disposition: form-data; name="${name}"`;
      if (filename) {
        header += `; filename="${filename}"`;
      }
      if (contentType) {
        header += `\r\nContent-Type: ${contentType}`;
      }
      header += '\r\n\r\n';
      body = Buffer.concat([body, Buffer.from(header), content, Buffer.from('\r\n')]);
    };

    addPart('knowledgeBaseId', Buffer.from(KB_ID));
    addPart('file', fileContent, fileName, 'application/octet-stream');
    body = Buffer.concat([body, Buffer.from(`--${boundary}--\r\n`)]);

    const options = {
      hostname: 'localhost',
      port: 5002,
      path: '/api/knowledge-bases/upload-file',
      method: 'POST',
      headers: {
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': body.length,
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
    req.write(body);
    req.end();
  });
}

async function main() {
  const testFilesDir = path.join(__dirname, '..', 'data', 'test-files');
  const docsDir = path.join(__dirname, '..', 'docs');
  
  const files = [];

  if (fs.existsSync(testFilesDir)) {
    const testFiles = fs.readdirSync(testFilesDir);
    for (const f of testFiles) {
      files.push(path.join(testFilesDir, f));
    }
  }

  if (fs.existsSync(docsDir)) {
    const docFiles = fs.readdirSync(docsDir).filter(f => f.endsWith('.md')).slice(0, 10);
    for (const f of docFiles) {
      files.push(path.join(docsDir, f));
    }
  }

  console.log(`准备上传 ${files.length} 个文件...\n`);

  let successCount = 0;
  let failCount = 0;

  for (const filePath of files) {
    const fileName = path.basename(filePath);
    try {
      const { status, result } = await uploadFile(filePath);
      if (status === 200 && result.success) {
        successCount++;
        console.log(`✅ ${fileName} - 成功`);
      } else {
        failCount++;
        console.log(`❌ ${fileName} - 失败 (${status}): ${result.error || JSON.stringify(result).slice(0, 100)}`);
      }
    } catch (e) {
      failCount++;
      console.log(`❌ ${fileName} - 错误: ${e.message}`);
    }
  }

  console.log(`\n完成！成功: ${successCount}, 失败: ${failCount}`);
}

main().catch(console.error);
