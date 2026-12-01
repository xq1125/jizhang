// CDP 模拟：进入奶茶账条 → 点品牌 → 检查是否下钻
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  let tab;
  for (let i = 0; i < 20; i++) {
    try {
      const res = await fetch('http://127.0.0.1:9224/json/new?' + encodeURIComponent('http://127.0.0.1:8899/index.html'), { method: 'PUT' });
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
  await sleep(4000);
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    return r.result && r.result.value;
  };
  // 0. 注入测试数据并重载
  const seed = await evalJs(`(function(){
    const now = Date.now();
    const data = {
      records: [
        { id:'t1', ledgerId:'main', type:'expense', amount:1200, catId:'c-nc', catName:'奶茶', catIcon:'🧋', date:'2026-11-01', note:'瑞幸 生椰拿铁', updatedAt:now, deleted:false },
        { id:'t2', ledgerId:'main', type:'expense', amount:1500, catId:'c-nc', catName:'奶茶', catIcon:'🧋', date:'2026-11-05', note:'喜茶', updatedAt:now, deleted:false },
        { id:'t3', ledgerId:'main', type:'expense', amount:800, catId:'c-nc', catName:'奶茶', catIcon:'🧋', date:'2026-11-06', note:'蜜雪冰城', updatedAt:now, deleted:false }
      ],
      categories: [
        { id:'c-jf', name:'干饭', type:'expense', icon:'🍚', updatedAt:now, deleted:false },
        { id:'c-nc', name:'奶茶', type:'expense', icon:'🧋', updatedAt:now, deleted:false }
      ],
      ledgers: [
        { id:'main', name:'主账本', icon:'💼', updatedAt:now, createdAt:now, deleted:false },
        { id:'virtual-travels', name:'旅游', icon:'🧳', builtin:true, ord:0, updatedAt:now, createdAt:now, deleted:false },
        { id:'virtual-offline', name:'线下', icon:'🌟', builtin:true, ord:1, updatedAt:now, createdAt:now, deleted:false },
        { id:'virtual-others', name:'其他', icon:'📁', builtin:true, ord:2, updatedAt:now, createdAt:now, deleted:false },
        { id:'virtual-games', name:'游戏', icon:'🎮', builtin:true, ord:3, updatedAt:now, createdAt:now, deleted:false },
        { id:'grp-nc1', name:'奶茶', icon:'🧋', kind:'cat', catId:'c-nc', ord:4, updatedAt:now, createdAt:now, deleted:false }
      ],
      people: [], comments: [], recurring: [], profile: {}
    };
    localStorage.setItem('jizhang-data', JSON.stringify(data));
    localStorage.setItem('jizhang-settings', JSON.stringify({ deviceId:'dev-test' }));
    location.reload();
    return 'SEEDED';
  })()`);
  console.log('seed:', seed);
  await sleep(4000);
  // 1. 找奶茶 chip 并点击
  const chip = await evalJs(`(function(){
    const chips=[...document.querySelectorAll('.lchip')];
    const nc=chips.find(c=>c.textContent.includes('奶茶'));
    if(!nc) return 'NO_CHIP:'+chips.map(c=>c.textContent.trim()).join('|');
    nc.click(); return 'CLICKED_CHIP';
  })()`);
  console.log('chip:', chip);
  await sleep(1200);
  // 2. 品牌卡片列表
  const brands = await evalJs(`(function(){
    const cards=[...document.querySelectorAll('[data-game]')];
    return 'BRANDS:' + cards.slice(0,5).map(c=>c.dataset.game).join('|') + ' total=' + cards.length;
  })()`);
  console.log(brands);
  // 3. 点第一个品牌
  const click = await evalJs(`(function(){
    const c=document.querySelector('[data-game]');
    if(!c) return 'NO_BRAND';
    c.click(); return 'CLICKED:' + c.dataset.game;
  })()`);
  console.log('click:', click);
  await sleep(1200);
  // 4. 检查下钻视图
  const after = await evalJs(`(function(){
    const t=document.querySelector('#view');
    return t.textContent.slice(0,200).replace(/\\s+/g,' ');
  })()`);
  console.log('after:', after);
  ws.close();
  process.exit(0);
}
main().catch((e) => { console.error('FATAL', e.message); process.exit(1); });
