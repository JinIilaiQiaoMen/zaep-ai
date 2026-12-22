// LocalTunnel 保活脚本 - 每5分钟ping一次防止断线
const KEEP_ALIVE_URL = process.argv[2];
const INTERVAL_MS = 5 * 60 * 1000; // 5分钟

if (!KEEP_ALIVE_URL) {
  console.log('用法: node keep-alive.js <url>');
  process.exit(1);
}

console.log(`保活脚本启动 - 每5分钟ping ${KEEP_ALIVE_URL}`);
console.log(`运行时长: 24小时`);

let count = 0;
const maxCount = Math.ceil(24 * 60 * 60 * 1000 / INTERVAL_MS); // 24小时内的ping次数

const timer = setInterval(async () => {
  count++;
  try {
    const resp = await fetch(KEEP_ALIVE_URL, { method: 'HEAD', mode: 'no-cors' });
    const now = new Date().toLocaleString('zh-CN');
    console.log(`[${now}] ping #${count}/${maxCount} - OK`);
  } catch (e) {
    const now = new Date().toLocaleString('zh-CN');
    console.log(`[${now}] ping #${count}/${maxCount} - 失败: ${e.message}`);
  }
  
  if (count >= maxCount) {
    console.log('24小时保活周期完成');
    clearInterval(timer);
  }
}, INTERVAL_MS);

// 首次立即ping
(async () => {
  try {
    await fetch(KEEP_ALIVE_URL, { method: 'HEAD', mode: 'no-cors' });
    console.log(`[启动] 首次ping - OK`);
  } catch (e) {
    console.log(`[启动] 首次ping - 失败: ${e.message}`);
  }
})();
