// 真实数据实拍：把云端账本（只读）灌进本地 App，截真实渲染的页面
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = 'C:\\Users\\zhengkaiyu01\\Downloads\\jizhang\\实拍';
fs.mkdirSync(OUT, { recursive: true });

const SCENES = [
  { id: '01_记一笔日历', js: `state.tab='add'; state.ledgerId='main'; render(); 'ok'` },
  { id: '02_记一笔表单', js: `openForm(null); 'ok'` },
  { id: '03_明细', js: `state.showForm=false; state.tab='list'; state.ledgerId='main'; render(); 'ok'` },
  { id: '04_统计月份', js: `state.tab='stats'; state.statsMode='month'; render(); 'ok'` },
  { id: '05_统计年份', js: `state.statsMode='year'; render(); 'ok'` },
  { id: '06_旅游分组', js: `navLedger('virtual-travels'); state.tab='add'; render(); 'ok'` },
  { id: '07_奶茶品牌账条', js: `navLedger('grp-nc238733'); state.tab='add'; render(); 'ok'` },
  { id: '08_游戏账条', js: `navLedger('virtual-games'); state.tab='add'; render(); 'ok'` },
  { id: '09_设置', js: `state.tab='set'; render(); 'ok'` },
  { id: '10_共享', js: `state.tab='share'; render(); 'ok'` },
];

async function main() {
  const realData = fs.readFileSync('C:\\Users\\zhengkaiyu01\\Downloads\\jizhang\\tools\\real_data.json', 'utf8');
  let tab;
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch('http://127.0.0.1:9226/json/new?' + encodeURIComponent('about:blank'), { method: 'PUT' });
      if (res.ok) { tab = await res.json(); break; }
    } catch (e) {}
    await sleep(500);
  }
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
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
  };
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 400, height: 860, deviceScaleFactor: 2, mobile: true });
  const evalJs = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) console.log('  JS异常:', ((r.exceptionDetails.exception || {}).description || '').slice(0, 140));
    return r.result && r.result.value;
  };

  await send('Page.navigate', { url: 'http://127.0.0.1:8899/index.html' });
  await sleep(3000);
  // base64 注入真实账本（无 token → 不会同步/写入）
  const b64 = Buffer.from(realData, 'utf8').toString('base64');
  await evalJs(`(function(){
    const bin = atob("${b64}");
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    localStorage.setItem("jizhang-data", new TextDecoder().decode(bytes));
    localStorage.setItem("jizhang-settings", JSON.stringify({deviceId:"shoot-device"}));
    return "SEEDED";
  })()`);
  await send('Page.navigate', { url: 'http://127.0.0.1:8899/index.html' });
  await sleep(5000);
  const info = await evalJs('state.allRecords.filter(r=>!r.deleted).length + " 条记录 | " + (state.profile && state.profile.name || "无资料")');
  console.log('真实数据载入:', info);

  for (const sc of SCENES) {
    await evalJs(`document.querySelectorAll('.sheet, .sheet-mask, .dlg-mask').forEach(e => e.remove()); 'ok'`);
    await evalJs(sc.js);
    await sleep(1200);
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(OUT, sc.id + '.png'), Buffer.from(shot.data, 'base64'));
    console.log('shot', sc.id);
  }
  ws.close();
  process.exit(0);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
