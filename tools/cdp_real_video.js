// 真实体验视频录制：真实账本 + 实操动作 + 触摸点，输出 act 帧与 manifest
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const VDIR = 'C:\\Users\\zhengkaiyu01\\Downloads\\realvid';
const OUT = path.join(VDIR, 'act');
fs.mkdirSync(OUT, { recursive: true });

const SCENES = [
  { id: '01', steps: [
    { pre: `state.tab='add'; state.ledgerId='main'; state.showForm=false; render();`, touchSel: null, act: `` },
  ]},
  { id: '02', steps: [
    { pre: ``, touchSel: '.cal-cell[data-day$="-01"]', act: `document.querySelector('.cal-cell[data-day$="-01"]').click();` },
  ]},
  { id: '03', steps: [
    { pre: `render();`, touchSel: '#hero-add', act: `document.querySelector('#hero-add').click();` },
    { pre: `state.form.amount='50/2'; render();`, touchSel: '.cat.sel', act: `const a=document.querySelector('#amount'); a.value='50/2'; a.dispatchEvent(new Event('input')); const b=document.querySelector('#amount'); b.blur();` },
  ]},
  { id: '04', steps: [
    { pre: `state.showForm=false; render(); showRecognizeResult('瑞幸咖啡 生椰拿铁 19.90\\n12-08 10:23\\n蜜雪冰城 8.00元\\n12-08 15:02\\n茶百道 芋圆葡萄 16.00\\n12-07 13:41');`, touchSel: '.sheet-item', act: `document.querySelector('.sheet-item').click();` },
  ]},
  { id: '05', steps: [
    { pre: `const m=document.querySelector('.dlg-mask'); if(m) m.remove(); const sm=document.querySelector('.sheet-mask'); if(sm) sm.remove(); state.tab='list'; state.ledgerId='main'; state.search='奶茶'; state.searchAll=false; reload();`, touchSel: '#lt-scope', act: `document.querySelector('#lt-scope').click();` },
  ]},
  { id: '06', steps: [
    { pre: `state.search=''; state.tab='stats'; state.statsMode='month'; render();`, touchSel: '.legend-item', act: `const l=document.querySelector('.legend-item'); if(l) l.click();` },
  ]},
  { id: '07', steps: [
    { pre: `state.tab='stats'; state.catFilter=null; state.statsMode='month'; render();`, touchSel: '[data-smode="year"]', act: `document.querySelector('[data-smode="year"]').click();` },
  ]},
  { id: '08', steps: [
    { pre: `state.statsMode='year'; render();`, touchSel: '[data-smode="all"]', act: `document.querySelector('[data-smode="all"]').click();` },
  ]},
  { id: '09', steps: [
    { pre: `navLedger('virtual-travels'); state.tab='list'; render();`, touchSel: '[data-gledger="imp-sh23"]', act: `document.querySelector('[data-gledger="imp-sh23"]').click();` },
  ]},
  { id: '10', steps: [
    { pre: `navLedger('grp-nc238733'); state.tab='add'; render();`, touchSel: '[data-game]', act: `document.querySelector('[data-game]').click();` },
  ]},
  { id: '11', steps: [
    { pre: `state.tab='share'; render(); loadShareData && loadShareData();`, touchSel: null, act: `` },
    { pre: `openSheet('给这笔账贴一个', [
        { id: '😂', label: '😂 笑死' }, { id: '👍', label: '👍 牛啊' }, { id: '❤️', label: '❤️ 喜欢' },
        { id: '😭', label: '😭 好惨' }, { id: '🔥', label: '🔥 火了' }, { id: '💸', label: '💸 烧钱' },
        { id: '🤡', label: '🤡 大冤种' }, { id: '__text', label: '✏️ 写句话' },
      ], '', () => {});`, touchSel: '.sheet-item', act: `const sm=document.querySelector('.sheet-mask'); if(sm) sm.remove(); addShareComment('rv1','😂');` },
    { pre: `openSheet('给这笔账贴一个', [
        { id: '😂', label: '😂 笑死' }, { id: '👍', label: '👍 牛啊' }, { id: '❤️', label: '❤️ 喜欢' },
        { id: '😭', label: '😭 好惨' }, { id: '🔥', label: '🔥 火了' }, { id: '💸', label: '💸 烧钱' },
        { id: '🤡', label: '🤡 大冤种' }, { id: '__text', label: '✏️ 写句话' },
      ], '', () => {});`, touchSel: '[data-sid="__text"]', act: `const sm2=document.querySelector('.sheet-mask'); if(sm2) sm2.remove(); askInput('评论这句话：', '', 20).then(() => {});` },
    { pre: `const inp = document.querySelector('.dlg-card input'); if (inp) inp.value = '乱花钱被我抓到了吧';`, touchSel: '.dlg-card .dlg-ok, .dlg-card button:last-child', act: `const bs=[...document.querySelectorAll('.dlg-card button')]; bs[bs.length-1].click(); addShareComment('rv1','乱花钱被我抓到了吧');` },
  ]},
  { id: '12', steps: [
    { pre: `state.tab='set'; render();`, touchSel: null, act: `` },
    { pre: `state.tab='add'; state.ledgerId='main'; render();`, touchSel: null, act: `` },
  ]},
];

async function main() {
  const realData = fs.readFileSync('C:\\Users\\zhengkaiyu01\\Downloads\\jizhang\\tools\\real_data.json', 'utf8');
  let tab;
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch('http://127.0.0.1:9228/json/new?' + encodeURIComponent('about:blank'), { method: 'PUT' });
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
  await sleep(3000);
  const b64 = Buffer.from(realData, 'utf8').toString('base64');
  await evalJs(`(function(){
    const bin = atob("${b64}");
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    localStorage.setItem("jizhang-data", new TextDecoder().decode(bytes));
    localStorage.setItem("jizhang-settings", JSON.stringify({deviceId:"realvid-device",friendGistId:'https://gist.githubusercontent.com/fake/demo/raw/jizhang-ledger.json',friendName:'runrun',friendAvatar:'🐰'}));
    return "SEEDED";
  })()`);
  await send('Page.navigate', { url: 'http://127.0.0.1:8899/index.html' });
  await sleep(5000);
  // 假 fetch（好友侧）+ 给今天补两笔演示记录（仅本机，不触云）
  await evalJs(fs.readFileSync('C:\\Users\\zhengkaiyu01\\Downloads\\video\\fetch_mock.js', 'utf8'));
  await evalJs(`(function(){
    const now = Date.now(); const today = new Date().toISOString().slice(0,10);
    const nc = state.categories.find(c=>c.name==='奶茶') || {id:'c-nc',name:'奶茶',icon:'🧋',type:'expense'};
    const tc = state.categories.find(c=>c.name==='交通') || {id:'c-t',name:'交通',icon:'🚌',type:'expense'};
    state.allRecords.push({id:'rv1',ledgerId:'main',type:'expense',amount:1990,catId:nc.id,catName:nc.name,catIcon:nc.icon,date:today,note:'瑞幸 生椰拿铁',updatedAt:now-3600000,deleted:false});
    state.allRecords.push({id:'rv2',ledgerId:'main',type:'expense',amount:534,catId:tc.id,catName:tc.name,catIcon:tc.icon,date:today,note:'地铁',updatedAt:now-1800000,deleted:false});
    persist(); rebuildMirrors(); reload(); return 'TODAY_ADDED';
  })()`);
  await sleep(2500);
  console.log('records:', await evalJs('state.allRecords.filter(r=>!r.deleted).length'));

  const manifest = [];
  for (const sc of SCENES) {
    const frames = [];
    await evalJs(`document.querySelectorAll('.sheet, .sheet-mask, .dlg-mask').forEach(e => e.remove()); 'ok'`);
    for (let k = 0; k < sc.steps.length; k++) {
      const st = sc.steps[k];
      await evalJs('(function(){' + st.pre + '})()');
      await sleep(st.pre && sc.id === '11' ? 2500 : 800);
      let touch = null;
      if (st.touchSel) {
        touch = await evalJs(`(function(){const e=document.querySelector(${JSON.stringify(st.touchSel)}); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x+r.width/2, y:r.y+r.height/2};})()`);
        if (!touch) console.log('  触摸目标缺失:', sc.id, st.touchSel);
      }
      const pressName = sc.id + '_' + k + 'a.png';
      await shot(path.join(OUT, pressName));
      frames.push({ file: pressName, touch, dur: 1.0 });
      if (st.act) await evalJs('(function(){' + st.act + '})()');
      await sleep(sc.id === '03' && k === 1 ? 1400 : 900);
      const resName = sc.id + '_' + k + 'b.png';
      await shot(path.join(OUT, resName));
      frames.push({ file: resName, touch: null, dur: 1.5 });
      console.log('step', sc.id, k, touch ? 'touch' : 'still');
    }
    manifest.push({ id: sc.id, frames });
  }
  fs.writeFileSync(path.join(VDIR, 'manifest.json'), JSON.stringify(manifest, null, 1), 'utf8');
  console.log('manifest ok,', manifest.length, 'scenes');
  ws.close();
  process.exit(0);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
