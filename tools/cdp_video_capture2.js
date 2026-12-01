// CDP 驱动 v2：演示真实操作序列，输出每帧截图 + 触摸点坐标 manifest
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = 'C:\\Users\\zhengkaiyu01\\Downloads\\video\\act';
fs.mkdirSync(OUT, { recursive: true });
const VDIR = 'C:\\Users\\zhengkaiyu01\\Downloads\\video';

const SCENES = [
  { id: '01', steps: [
    { pre: `state.tab='add'; state.ledgerId='main'; render();`, touchSel: '.cal-cell[data-day$="-15"]', act: `document.querySelector('.cal-cell[data-day$="-15"]').click();` },
  ]},
  { id: '02', steps: [
    { pre: `state.showForm=false; render();`, touchSel: '#hero-add', act: `document.querySelector('#hero-add').click();` },
    { pre: `state.form.amount='50/2'; render();`, touchSel: '.cat[data-cat="c-jf"]', act: `document.querySelector('.cat[data-cat="c-jf"]').click();` },
  ]},
  { id: '03', steps: [
    { pre: `state.showForm=false; render(); showRecognizeResult('星巴克咖啡 -¥35.00\\n微信支付\\n11月28日 14:05\\n蜜雪冰城 8.00元\\n11-28 09:12\\n瑞幸生椰拿铁 19.90\\n11-27 10:30');`, touchSel: '.sheet-item', act: `document.querySelector('.sheet-item').click();` },
  ]},
  { id: '04', steps: [
    { pre: `const sm=document.querySelector('.sheet-mask'); if(sm) sm.remove(); state.tab='list'; state.ledgerId='main'; state.search='奶茶'; state.searchAll=false; reload();`, touchSel: '#lt-scope', act: `document.querySelector('#lt-scope').click();` },
  ]},
  { id: '05', steps: [
    { pre: `state.search=''; state.tab='stats'; state.statsMode='month'; render();`, touchSel: '.legend-item, .legend-row', act: `const b=document.querySelector('.legend-item, .legend-row'); if(b) b.click();` },
  ]},
  { id: '06', steps: [
    { pre: `state.tab='stats'; state.statsMode='month'; render();`, touchSel: '[data-smode="year"]', act: `document.querySelector('[data-smode="year"]').click();` },
  ]},
  { id: '07', steps: [
    { pre: `state.tab='share'; render(); loadShareData && loadShareData();`, touchSel: '[data-smode="week"]', act: `const w=document.querySelector('[data-smode="week"]'); if(w) w.click();` },
  ]},
  { id: '08', steps: [
    { pre: `state.tab='list'; state.ledgerId='virtual-travels'; render();`, touchSel: '[data-gledger="imp-sh23"]', act: `document.querySelector('[data-gledger="imp-sh23"]').click();` },
  ]},
  { id: '09', steps: [
    { pre: `state.tab='add'; state.ledgerId='grp-nc1'; state.gameSel=null; render();`, touchSel: '[data-game]', act: `document.querySelector('[data-game]').click();` },
  ]},
  { id: '10', steps: [
    { pre: `state.tab='list'; state.ledgerId='virtual-games'; state.gameSel='蛋仔派对'; render();`, touchSel: '#game-back', act: `document.querySelector('#game-back').click();` },
  ]},
  { id: '11', steps: [
    { pre: `state.tab='set'; render();`, touchSel: '#btn-rec-add', act: `document.querySelector('#btn-rec-add').click();` },
  ]},
  { id: '12', steps: [
    { pre: `const m=document.querySelector('.dlg-mask'); if(m) m.remove(); state.tab='add'; state.ledgerId='main'; render();`, touchSel: null, act: `` },
  ]},
];

async function main() {
  let tab;
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch('http://127.0.0.1:9225/json/new?' + encodeURIComponent('about:blank'), { method: 'PUT' });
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
  const shot = async (file) => {
    const s = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(s.data, 'base64'));
  };

  await send('Page.navigate', { url: 'http://127.0.0.1:8899/index.html' });
  await sleep(3500);
  console.log('seed:', await evalJs(fs.readFileSync(VDIR + '\\seed_script.js', 'utf8')));
  await send('Page.navigate', { url: 'http://127.0.0.1:8899/index.html' });
  await sleep(4000);
  console.log('fetch:', await evalJs(fs.readFileSync(VDIR + '\\fetch_mock.js', 'utf8')));

  const manifest = [];
  for (const sc of SCENES) {
    const frames = [];
    await evalJs(`document.querySelectorAll('.sheet, .sheet-mask, .dlg-mask, .toast, .toast-undo').forEach(e => e.remove()); 'ok'`);
    for (let k = 0; k < sc.steps.length; k++) {
      const st = sc.steps[k];
      await evalJs('(function(){' + st.pre + '})()');
      await sleep(700);
      let touch = null;
      if (st.touchSel) {
        touch = await evalJs(`(function(){const e=document.querySelector(${JSON.stringify(st.touchSel)}); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2};})()`);
        if (!touch) console.log('  触摸目标缺失:', sc.id, st.touchSel);
      }
      const pressName = sc.id + '_' + k + 'a.png';
      await shot(path.join(OUT, pressName));
      frames.push({ file: pressName, touch, dur: 1.0 });
      if (st.act) await evalJs('(function(){' + st.act + '})()');
      await sleep(900);
      const resName = sc.id + '_' + k + 'b.png';
      await shot(path.join(OUT, resName));
      frames.push({ file: resName, touch: null, dur: 1.5 });
      console.log('step', sc.id, k, touch ? 'touch@' + Math.round(touch.x) + ',' + Math.round(touch.y) : 'no-touch');
    }
    manifest.push({ id: sc.id, frames });
  }
  fs.writeFileSync(path.join(VDIR, 'manifest.json'), JSON.stringify(manifest, null, 1), 'utf8');
  console.log('manifest 写出，场景数', manifest.length);
  ws.close();
  process.exit(0);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
