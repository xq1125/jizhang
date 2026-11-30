// CDP 驱动 headless Edge 真跑 OCR，抓 worker 内部错误
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const base = 'http://127.0.0.1:8899/_ocrtest.html';
  // 新建 tab
  let tab;
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch('http://127.0.0.1:9223/json/new?' + encodeURIComponent(base), { method: 'PUT' });
      if (res.ok) { tab = await res.json(); break; }
    } catch (e) { /* retry */ }
    await sleep(500);
  }
  if (!tab) throw new Error('no tab');
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const logs = [];
  const send = (method, params) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
  });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? p.reject(new Error(JSON.stringify(msg.error))) : p.resolve(msg.result);
    }
    if (msg.method === 'Runtime.consoleAPICalled') {
      logs.push((msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      logs.push('EX: ' + (msg.params.exceptionDetails.exception?.description || msg.params.text));
    }
  };
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  await send('Runtime.enable');
  await send('Page.enable');
  await sleep(45000);
  const out = await send('Runtime.evaluate', { expression: 'document.getElementById("out").textContent', returnByValue: true });
  console.log('=== PAGE OUT ===\n' + out.result.value);
  console.log('=== CONSOLE/EXC ===\n' + (logs.slice(0, 40).join('\n') || '(none)'));
  ws.close();
  process.exit(0);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
