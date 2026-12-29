/* 公交卡本地 UI 回归：不联网、不读写真实账本，使用独立临时 Chrome 配置。 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 8899;
const CDP_PORT = 9225;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
function check(name, cond, extra) {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? ' | ' + JSON.stringify(extra) : ''));
  if (!cond) fails.push(name);
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const file = path.resolve(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

(async () => {
  await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'jz-transit-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + CDP_PORT,
    '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check',
    '--disable-gpu', '--disable-extensions', '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
  let ws;
  try {
    let page;
    for (let i = 0; i < 40; i++) {
      try {
        const list = await (await fetch('http://127.0.0.1:' + CDP_PORT + '/json/list')).json();
        page = list.find((x) => x.type === 'page');
        if (page) break;
      } catch (e) { /* Chrome is still starting */ }
      await sleep(250);
    }
    if (!page) throw new Error('Chrome DevTools endpoint did not start');
    ws = new WebSocket(page.webSocketDebuggerUrl);
    let id = 0;
    const pending = new Map();
    const errors = [];
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        msg.error ? p.reject(new Error(JSON.stringify(msg.error))) : p.resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        errors.push(msg.params.exceptionDetails.text || 'Runtime exception');
      } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
        errors.push(msg.params.entry.text);
      }
    };
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    const send = (method, params) => new Promise((resolve, reject) => {
      const mid = ++id;
      pending.set(mid, { resolve, reject });
      ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
    });
    const evaluate = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result && r.result.value;
    };
    const waitFor = async (expr, timeout = 6000) => {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        try { if (await evaluate(expr)) return true; } catch (e) { /* navigation in progress */ }
        await sleep(100);
      }
      return false;
    };
    const screenshot = async (name) => {
      const r = await send('Page.captureScreenshot', { format: 'png' });
      const file = path.resolve(ROOT, '..', name);
      fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
      return file;
    };
    const click = (selector) => evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return false;el.click();return true;})()`);
    const fillTransit = async (kind, amount, date, note) => {
      await click(kind === 'topup' ? '#btn-transit-topup' : '#btn-transit-ride');
      await sleep(300);
      await evaluate(`(()=>{const a=document.querySelector('#transit-amount');a.value=${JSON.stringify(amount)};a.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#transit-date').value=${JSON.stringify(date)};document.querySelector('#transit-note').value=${JSON.stringify(note)};return true;})()`);
      await click('#transit-save');
      await sleep(700);
      await waitFor(`typeof state !== 'undefined' && !!document.querySelector('#transit-balance')`);
    };

    await send('Runtime.enable');
    await send('Page.enable');
    await send('Log.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/index.html' });
    check('页面启动', await waitFor(`document.readyState==='complete' && typeof state!=='undefined' && !!document.querySelector('.tab')`, 8000));

    await evaluate(`(()=>{localStorage.clear();localStorage.setItem('jizhang-settings',JSON.stringify({deviceId:'dev-test',sound:false,vibrate:false}));localStorage.setItem('jizhang-data',JSON.stringify({records:[],categories:[],ledgers:[],people:[],comments:[],recurring:[],profile:{}}));location.reload();return true;})()`);
    await sleep(900);
    await waitFor(`document.readyState==='complete' && typeof state!=='undefined' && state.categories.length>0`);
    await click('[data-tab="set"]');
    await sleep(400);

    const initial = await evaluate(`({card:!!document.querySelector('#transit-card'),balance:document.querySelector('#transit-balance')?.textContent,topup:!!document.querySelector('#btn-transit-topup'),ride:!!document.querySelector('#btn-transit-ride')})`);
    check('设置页显示公交卡区域', initial.card && initial.topup && initial.ride, initial);
    check('初始余额为 ¥0.00', initial.balance === '¥0.00', initial.balance);

    await fillTransit('topup', '100', '2026-12-29', '首次充值');
    const afterTopup = await evaluate(`({balance:document.querySelector('#transit-balance')?.textContent,topups:state.allTransitTopups.length,records:state.allRecords.length,expense:state.stats.expense,stored:JSON.parse(localStorage.getItem('jizhang-data')).transitTopups.length})`);
    check('充值 100 后余额为 ¥100.00', afterTopup.balance === '¥100.00', afterTopup);
    check('充值只进入公交卡流水，不进入总账记录', afterTopup.topups === 1 && afterTopup.records === 0 && afterTopup.expense === 0, afterTopup);
    check('充值已持久化到本机数据', afterTopup.stored === 1, afterTopup.stored);

    await fillTransit('ride', '2', '2026-12-29', '地铁 2 号线');
    const afterRide = await evaluate(`(()=>{const r=state.allRecords.find(x=>x.transitCardId);return {balance:document.querySelector('#transit-balance')?.textContent,records:state.allRecords.length,expense:state.stats.expense,rideType:r&&r.type,rideCat:r&&r.catName,rideDate:r&&r.date,rideAmount:r&&r.amount};})()`);
    check('乘车扣款 2 元后余额为 ¥98.00', afterRide.balance === '¥98.00', afterRide);
    check('乘车扣款计入当天总账', afterRide.records === 1 && afterRide.expense === 200 && afterRide.rideType === 'expense' && afterRide.rideCat === '交通' && afterRide.rideDate === '2026-12-29' && afterRide.rideAmount === 200, afterRide);

    await click('[data-tab="add"]');
    await sleep(300);
    await evaluate(`(()=>{state.selDate='2026-12-29';state.month='2026-12';render();return true;})()`);
    await sleep(300);
    const dayView = await evaluate(`({sum:document.querySelector('.dp-sum')?.textContent,row:document.querySelector('#view .rrow .rname')?.textContent,hero:document.querySelector('#sum-expense')?.textContent})`);
    check('主账本当天显示乘车支出', /支出 ¥2\.00/.test(dayView.sum || '') && dayView.row === '交通', dayView);

    await click('[data-tab="set"]');
    await sleep(400);
    const collapsed = await evaluate(`({rows:document.querySelectorAll('#view .transit-log').length,btn:document.querySelector('#btn-transit-history')?.textContent,card:document.querySelector('#transit-card')?.textContent})`);
    check('公交卡流水默认完全收起', collapsed.rows === 0 && /共 2 笔/.test(collapsed.btn || '') && collapsed.card.includes('查看全部'), collapsed);
    const shot1 = await screenshot('jizhang-transit-settings.png');
    await click('#btn-transit-ride');
    await sleep(300);
    await evaluate(`(()=>{const a=document.querySelector('#transit-amount');a.value='3.5';a.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#transit-date').value='2026-12-30';document.querySelector('#transit-note').value='公交 108 路';return true;})()`);
    await sleep(200);
    const preview = await evaluate(`({text:document.querySelector('#transit-preview')?.textContent,title:document.querySelector('.transit-sheet .sheet-title')?.textContent})`);
    check('扣款弹层实时预览余额', /扣款后余额 ¥94\.50/.test(preview.text || ''), preview);
    const shot2 = await screenshot('jizhang-transit-form.png');
    await click('#transit-cancel');
    await sleep(300);

    await click('#btn-transit-history');
    await sleep(350);
    const history = await evaluate(`({title:document.querySelector('.transit-history-sheet .sheet-title')?.textContent,count:document.querySelectorAll('.transit-history-list .transit-log').length,sum:document.querySelector('.transit-history-sum')?.textContent})`);
    check('点击进入可以看到完整公交卡流水', /公交卡流水/.test(history.title || '') && history.count === 2 && /共 2 笔/.test(history.sum || ''), history);
    const shot3 = await screenshot('jizhang-transit-history.png');

    await click('[data-transit-del][data-transit-kind="ride"]');
    await sleep(250);
    await click('.dlg-ok');
    await sleep(700);
    const afterDelete = await evaluate(`({balance:document.querySelector('#transit-balance')?.textContent,expense:state.stats.expense,rideDeleted:state.allRecords.find(x=>x.transitCardId)?.deleted,rows:document.querySelectorAll('.transit-history-list .transit-log').length})`);
    check('删除乘车记录后余额和当天总账同步恢复', afterDelete.balance === '¥100.00' && afterDelete.expense === 0 && afterDelete.rideDeleted === true && afterDelete.rows === 1, afterDelete);
    await click('.toast-act');
    await sleep(700);
    const afterUndo = await evaluate(`({balance:document.querySelector('#transit-balance')?.textContent,expense:state.stats.expense,rideDeleted:state.allRecords.find(x=>x.transitCardId)?.deleted,rows:document.querySelectorAll('.transit-history-list .transit-log').length})`);
    check('撤销删除后余额和总账恢复', afterUndo.balance === '¥98.00' && afterUndo.expense === 200 && afterUndo.rideDeleted === false && afterUndo.rows === 2, afterUndo);
    await click('#th-close');
    await sleep(300);

    await click('[data-tab="add"]');
    await sleep(300);
    await evaluate(`(()=>{openForm(null);return true;})()`);
    await sleep(300);
    await evaluate(`(()=>{const a=document.querySelector('#amount');a.value='0';a.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#f-date').value='2026-12-29';document.querySelector('#f-date').dispatchEvent(new Event('change',{bubbles:true}));const n=document.querySelector('#f-note');n.value='免费赠品';n.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
    await click('#btn-save');
    await sleep(700);
    const zero = await evaluate(`(()=>{const r=state.allRecords.find(x=>x.note==='免费赠品');return {amount:r&&r.amount,count:state.allRecords.length,expense:state.stats.expense,calc:calcExpr('10-10'),transitZero:parseTransitAmount('0')};})()`);
    check('记一笔支持 0 元和结果为 0 的算式', zero.amount === 0 && zero.calc === 0 && zero.transitZero === 0 && zero.expense === 200, zero);

    check('浏览器无脚本报错', errors.length === 0, errors);
    console.log('SCREENSHOTS', shot1, shot2, shot3);
    console.log('RESULT', fails.length ? 'FAILED: ' + fails.join(', ') : 'OK');
    if (fails.length) process.exitCode = 1;
  } catch (e) {
    console.error('FATAL', e.stack || e.message);
    process.exitCode = 1;
  } finally {
    if (ws) { try { ws.close(); } catch (e) { /* ignore */ } }
    try { spawnSync('taskkill', ['/pid', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) { /* ignore */ }
    server.close();
    await sleep(300);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  }
})();
