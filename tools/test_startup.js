/* 启动性能回归：验证本地优先秒开、后台同步、OCR 懒加载、Service Worker 缓存优先。 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT = 8899;
const CDP_PORT = 9228;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
function check(name, cond, extra) {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? ' | ' + JSON.stringify(extra) : ''));
  if (!cond) fails.push(name);
}
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };
let serverDelay = 0;
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const file = path.resolve(ROOT, rel);
  const send = () => {
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); res.end('not found'); return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  };
  if (serverDelay) setTimeout(send, serverDelay); else send();
});

(async () => {
  await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'jz-startup-chrome-'));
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
      } catch (e) { /* starting */ }
      await sleep(250);
    }
    if (!page) throw new Error('DevTools endpoint did not start');
    ws = new WebSocket(page.webSocketDebuggerUrl);
    let id = 0;
    const pending = new Map();
    const errors = [];
    let apiPaused = 0;
    let remoteGist = null;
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
      } else if (msg.method === 'Fetch.requestPaused') {
        apiPaused += 1;
        const requestId = msg.params.requestId;
        const isFakeGist = remoteGist && msg.params.request.url.includes('/gists/fake-gist');
        setTimeout(() => {
          if (isFakeGist) {
            send('Fetch.fulfillRequest', {
              requestId, responseCode: 200,
              responseHeaders: [
                { name: 'Content-Type', value: 'application/json' },
                { name: 'Access-Control-Allow-Origin', value: '*' },
                { name: 'Access-Control-Allow-Headers', value: 'Authorization, Accept, Content-Type' },
                { name: 'Access-Control-Allow-Methods', value: 'GET, PATCH, POST, OPTIONS' },
              ],
              body: Buffer.from(JSON.stringify(remoteGist)).toString('base64'),
            }).catch(() => {});
          } else {
            send('Fetch.continueRequest', { requestId }).catch(() => {});
          }
        }, 3000);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        errors.push(msg.params.exceptionDetails.text || 'exception');
      }
    };
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    const evaluate = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result && r.result.value;
    };
    const waitFor = async (expr, timeout = 12000) => {
      const start = Date.now();
      while (Date.now() - start < timeout) {
        try { if (await evaluate(expr)) return Date.now() - start; } catch (e) { /* navigation */ }
        await sleep(25);
      }
      return -1;
    };
    const navigate = async (url) => {
      const t0 = Date.now();
      await send('Page.navigate', { url });
      const ms = await waitFor(`document.readyState==='complete' && typeof state!=='undefined' && !document.getElementById('splash')`);
      return ms < 0 ? -1 : Date.now() - t0;
    };
    const reload = async () => {
      const t0 = Date.now();
      await send('Page.reload', { ignoreCache: false });
      const ms = await waitFor(`document.readyState==='complete' && typeof state!=='undefined' && !document.getElementById('splash')`);
      return ms < 0 ? -1 : Date.now() - t0;
    };

    await send('Runtime.enable');
    await send('Page.enable');
    await send('Fetch.enable', { patterns: [{ urlPattern: '*api.github.com*' }] });
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    const url = 'http://127.0.0.1:' + PORT + '/index.html';
    const firstReady = await navigate(url);
    check('首次打开能正常启动', firstReady > 0 && await evaluate(`typeof state !== 'undefined' && state.categories.length > 0`), { ms: firstReady });
    const install = await evaluate(`({visible:!document.querySelector('#install-banner').hidden,text:document.querySelector('#install-banner').textContent,btn:document.querySelector('#ib-install')?.textContent})`);
    check('首页显示安装 App 提示条', install.visible && install.text.includes('安装记账本到手机桌面') && ['安装 App', '怎么安装'].includes(install.btn), install);
    await evaluate(`(()=>{document.querySelector('#ib-install').click();return true;})()`);
    await sleep(200);
    const installHelp = await evaluate(`({hidden:document.querySelector('#ib-help').hidden,text:document.querySelector('#ib-help').textContent})`);
    check('没有浏览器安装弹窗时显示安装方法', installHelp.hidden === false && installHelp.text.includes('添加到主屏幕'), installHelp);
    await evaluate(`(()=>{document.querySelector('#ib-close').click();return true;})()`);
    await sleep(200);
    const dismissed = await evaluate(`({hidden:document.querySelector('#install-banner').hidden,flag:localStorage.getItem('jz-install-dismissed')})`);
    check('关闭安装提示后记住状态', dismissed.hidden === true && dismissed.flag === '1', dismissed);
    await evaluate(`(()=>{document.querySelector('[data-tab="set"]').click();return true;})()`);
    await sleep(350);
    const settingsInstall = await evaluate(`document.querySelector('#install-help-settings')?.textContent || ''`);
    check('设置页也显示安装说明', settingsInstall.includes('添加到主屏幕') && settingsInstall.includes('iPhone'), settingsInstall.slice(0, 80));
    const prefRow = await evaluate(`(()=>{const s=document.querySelector('#sound-toggle')?.getBoundingClientRect();const v=document.querySelector('#vibrate-toggle')?.getBoundingClientRect();return {sameRow:!!s&&!!v&&Math.abs(s.top-v.top)<4,items:document.querySelectorAll('.pref-row .pref-item').length};})()`);
    check('设置页音效和震动合并到同一行', prefRow.sameRow && prefRow.items === 2, prefRow);
    await evaluate(`(()=>{state.tab='list';render();return true;})()`);
    await sleep(300);
    const listTools = await evaluate(`(()=>{const tools=document.querySelector('.list-tools');const input=document.querySelector('#lt-search');return {hasLongPressHint:tools.textContent.includes('长按记录可多选'),searchWidth:Math.round(input?.getBoundingClientRect().width||0)};})()`);
    check('明细页去掉长按提示并加长搜索框', !listTools.hasLongPressHint && listTools.searchWidth > 120, listTools);
    await evaluate(`(()=>{document.querySelector('[data-tab="add"]').click();return true;})()`);
    await sleep(250);
    await sleep(2500);
    const lazy = await evaluate(`({ocrWorker:typeof ocrWorker==='undefined'||ocrWorker===null,vendor:performance.getEntriesByType('resource').filter(x=>x.name.includes('/vendor/')).length})`);
    check('启动时不自动加载 OCR 引擎', lazy.ocrWorker && lazy.vendor === 0, lazy);

    const localData = JSON.parse(await evaluate(`localStorage.getItem('jizhang-data')`));
    remoteGist = {
      files: {
        'jizhang-ledger.json': {
          content: JSON.stringify({
            records: [{ id: 'remote-1', ledgerId: 'main', type: 'expense', amount: 1234,
              catId: 'seed-1', catName: '餐饮', catIcon: '🍜', date: '2026-12-29',
              note: '云端记录', updatedAt: Date.now(), deleted: false }],
            categories: localData.categories, ledgers: localData.ledgers,
            people: localData.people, comments: [], recurring: [], transitTopups: [],
          }),
        },
      },
    };
    await evaluate(`(()=>{const s=JSON.parse(localStorage.getItem('jizhang-settings')||'{}');s.token='fake-token';s.gistId='fake-gist';localStorage.setItem('jizhang-settings',JSON.stringify(s));return true;})()`);
    const tokenReady = await reload();
    const during = await evaluate(`({syncing:typeof syncing!=='undefined'&&syncing,hasData:state.categories.length>0})`);
    check('配置同步后仍先用本地账本秒开', tokenReady < 2000 && during.syncing === true, { ms: tokenReady, during, apiPaused });
    await waitFor(`typeof state !== 'undefined' && state.allRecords.some(r=>r.id==='remote-1') && !syncing`, 9000);
    await sleep(300);
    const afterSync = await evaluate(`({hasRemote:state.allRecords.some(r=>r.id==='remote-1'),syncing:typeof syncing!=='undefined'&&syncing,lastError:settings.lastError||''})`);
    check('后台同步完成后自动刷新出云端记录', afterSync.hasRemote && afterSync.syncing === false && !afterSync.lastError, afterSync);

    await evaluate(`(()=>{const s=JSON.parse(localStorage.getItem('jizhang-settings')||'{}');delete s.token;delete s.gistId;localStorage.setItem('jizhang-settings',JSON.stringify(s));return true;})()`);
    remoteGist = null;
    const controlled = await waitFor(`!!navigator.serviceWorker.controller`, 6000);
    check('Service Worker 已接管页面', controlled >= 0, { ms: controlled });
    serverDelay = 1800;
    const cachedReady = await reload();
    serverDelay = 0;
    check('二次打开走缓存，不等网络', cachedReady > 0 && cachedReady < 1200, { ms: cachedReady });

    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(()=>{const orig=window.matchMedia.bind(window);window.matchMedia=(q)=>String(q).includes('display-mode: standalone')?{matches:true,media:q,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}}:orig(q);})();`,
    });
    const standaloneReady = await reload();
    await evaluate(`(()=>{document.querySelector('[data-tab="set"]').click();return true;})()`);
    await sleep(350);
    const standalone = await evaluate(`({ready:${standaloneReady > 0},bannerHidden:document.querySelector('#install-banner').hidden,installText:document.querySelector('#view').textContent.includes('安装到手机桌面'),transit:!!document.querySelector('#transit-card')})`);
    check('安装成 App 后隐藏安装提示', standalone.ready && standalone.bannerHidden && standalone.installText === false && standalone.transit, standalone);
    check('浏览器无脚本报错', errors.length === 0, errors);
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
