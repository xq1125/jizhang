/* ---------------- 渲染入口 ---------------- */
function renderAcctBar() {
  const bar = $('#acct-bar');
  if (!bar) return;
  bar.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 18px 2px;max-width:520px;margin:0 auto;justify-content:flex-start;text-align:left;';
  const my = state.profile || {};
  bar.innerHTML = `<span class="qt-ava sm" id="qt-me">${avaHtml(my.avatar)}</span>
    <div class="qt-line"><b>${esc(my.name || '我')}</b><span>${esc(my.sign || '点这里写签名')}</span></div>
    <button class="mini qt-edit" id="qt-edit">✏️</button>`;
  const go = () => editMyProfile();
  bar.querySelector('#qt-me').onclick = go;
  bar.querySelector('#qt-edit').onclick = go;
}
function render() {
  renderAcctBar();
  renderInstallBanner();
  const bareTab = state.tab === 'share' || state.tab === 'set';
  const mainEl = $('#view');
  if (mainEl) mainEl.classList.toggle('share-mode', state.tab === 'share');
  const tb = document.querySelector('.topbar');
  if (tb) tb.style.display = bareTab ? 'none' : '';
  const lr = $('#ledger-row');
  if (lr) lr.style.display = bareTab ? 'none' : '';
  const heroEl = document.querySelector('.hero');
  if (heroEl) heroEl.style.display = (bareTab || (state.tab === 'add' && state.showForm)) ? 'none' : '';
  renderHeader();
  renderLedgers();
  document.querySelectorAll('.tab').forEach((t) => {
    const on = t.dataset.tab === state.tab || (state.tab === 'list' && t.dataset.tab === 'stats');
    t.classList.toggle('on', on);
  });
  if (state.tab === 'add') renderAdd();
  else if (state.tab === 'list') renderList();
  else if (state.tab === 'stats') renderStats();
  else if (state.tab === 'share') renderShare();
  else renderSettings();
}

/* 年月双列选择器：点标题"2026年9月 ▾"弹出 */
function openMonthPicker() {
  if (!hasCalendarView()) return;
  const ms = monthList();
  if (!ms.length) return;
  const minY = Number(ms[0].slice(0, 4));
  const maxY = Number(ms[ms.length - 1].slice(0, 4));
  let selY = Number(state.month.slice(0, 4));
  let selM = Number(state.month.slice(5, 7));
  const mask = document.createElement('div');
  mask.className = 'sheet-mask';
  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  mask.appendChild(sheet);
  document.body.appendChild(mask);
  requestAnimationFrame(() => mask.classList.add('show'));
  const close = () => {
    mask.classList.remove('show');
    setTimeout(() => mask.remove(), 200);
  };
  mask.onclick = (e) => { if (e.target === mask) close(); };
  const draw = () => {
    let yh = '';
    for (let y = minY; y <= maxY; y++) yh += `<div class="mp-item${y === selY ? ' on' : ''}" data-y="${y}">${y}年</div>`;
    let mh = '';
    for (let m = 1; m <= 12; m++) mh += `<div class="mp-item${m === selM ? ' on' : ''}" data-m="${m}">${m}月</div>`;
    sheet.innerHTML = `<div class="sheet-title">选择年月 · 直达记账</div>
      <div class="mp-body"><div class="mp-col">${yh}</div><div class="mp-col">${mh}</div></div>
      <div class="sheet-foot"><button class="mini" id="mp-cancel">取消</button>
      <button class="sheet-ok" id="mp-ok">跳到 ${selY}年${selM}月</button></div>`;
    sheet.querySelectorAll('[data-y]').forEach((el) => {
      el.onclick = () => { selY = Number(el.dataset.y); sfx('tap'); draw(); };
    });
    sheet.querySelectorAll('[data-m]').forEach((el) => {
      el.onclick = () => { selM = Number(el.dataset.m); sfx('tap'); draw(); };
    });
    sheet.querySelector('#mp-cancel').onclick = close;
    sheet.querySelector('#mp-ok').onclick = () => {
      state.month = `${selY}-${pad2(selM)}`;
      state.dayFilter = null;
      close();
      sfx('tap');
      buzz(10);
      reload();
    };
    const on = sheet.querySelector('.mp-item.on');
    if (on) on.scrollIntoView({ block: 'center' });
  };
  draw();
}

/* ---------------- 事件 ---------------- */
function shiftMonth(delta) {
  const [y, m] = state.month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  state.month = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  state.dayFilter = null;
  reload();
}

$('#prev-month').onclick = () => shiftMonth(-1);
$('#next-month').onclick = () => shiftMonth(1);
$('#month-label').onclick = openMonthPicker;
$('#this-month').onclick = () => { if (state.month !== thisMonth()) { state.month = thisMonth(); state.dayFilter = null; reload(); } };
document.querySelectorAll('.tab').forEach((t) => {
  t.onclick = () => {
    sfx('tap');
    buzz(8);
    state.tab = t.dataset.tab;
    state.showForm = false;
    state.gameSel = null;
    if (t.dataset.tab !== 'stats') state.dayFilter = null;
    state.multiSel = false;
    state.selected.clear();
    render();
  };
});
window.addEventListener('resize', () => { if (state.tab === 'stats') renderStats(); });
window.addEventListener('online', () => { if (settings.token) doSync('auto'); });

/* ---------------- 安装成 App ---------------- */
let deferredPrompt = null;
const isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
  || window.navigator.standalone === true
  || !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

function installHelpHtml() {
  return `安卓 Chrome：点右上角 ⋮ → “安装应用”或“添加到主屏幕”。<br>
    iPhone Safari：点底部“分享” → “添加到主屏幕”。<br>
    微信/QQ 里打开：先点右上角“…” → “在浏览器打开”，再按上面操作。`;
}

function promptInstallApp() {
  if (isStandalone) { toast('已经安装到手机桌面了'); return; }
  if (deferredPrompt) {
    const p = deferredPrompt;
    deferredPrompt = null;
    try {
      const promptResult = p.prompt();
      if (promptResult && typeof promptResult.catch === 'function') {
        promptResult.catch(showInstallFallback);
      }
      if (p.userChoice && typeof p.userChoice.then === 'function') {
        p.userChoice.then((r) => { if (r && r.outcome === 'accepted') toast('已开始安装 ✓'); })
          .catch(() => { /* 用户关闭安装弹窗，不报错 */ });
      }
    } catch (e) { showInstallFallback(); }
    return;
  }
  const help = document.querySelector('#ib-help') || document.querySelector('#install-help-settings');
  if (help) help.hidden = !help.hidden;
}

function showInstallFallback() {
  if (state.tab === 'set') render(); else renderInstallBanner();
  const help = document.querySelector('#ib-help') || document.querySelector('#install-help-settings');
  if (help) help.hidden = false;
}

function renderInstallBanner() {
  const banner = $('#install-banner');
  if (!banner) return;
  let dismissed = false;
  try { dismissed = localStorage.getItem('jz-install-dismissed') === '1'; } catch (e) { /* ignore */ }
  if (isStandalone || dismissed || state.tab === 'set') { banner.hidden = true; return; }
  banner.hidden = false;
  banner.innerHTML = `<span class="ib-ico">📲</span>
    <span class="ib-txt"><b>安装记账本到手机桌面</b><em>像 App 一样打开，断网也能记账</em></span>
    <button class="ib-btn" id="ib-install">${deferredPrompt ? '安装 App' : '怎么安装'}</button>
    <button class="ib-x" id="ib-close" aria-label="关闭安装提示">✕</button>
    <div class="ib-help" id="ib-help" hidden>${installHelpHtml()}</div>`;
  banner.querySelector('#ib-install').onclick = () => { sfx('tap'); promptInstallApp(); };
  banner.querySelector('#ib-close').onclick = () => {
    try { localStorage.setItem('jz-install-dismissed', '1'); } catch (e) { /* ignore */ }
    banner.hidden = true;
    sfx('tap');
  };
}

function installSettingsHtml() {
  if (isStandalone) {
    return `<div class="card"><div class="chart-title">📲 安装到手机桌面</div>
      <div class="set-help">已安装，正在以 App 方式运行。</div></div>`;
  }
  return `<div class="card"><div class="chart-title">📲 安装到手机桌面</div>
    <div class="set-help">像 App 一样从桌面打开，断网也能记账。</div>
    ${deferredPrompt ? '<button class="btn-primary" id="btn-install-now">安装 App</button>' : ''}
    <div class="set-help" id="install-help-settings">${installHelpHtml()}</div>
  </div>`;
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  if (state.tab === 'set') render(); else renderInstallBanner();
});
window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  if (state.tab === 'set') render(); else renderInstallBanner();
});

/* ---------------- 启动 ---------------- */
(async function boot() {
  try {
    settings = loadSettings();
    saveSettings();
    const d0 = loadData();
    state.allRecords = d0.records;
    state.allCategories = d0.categories;
    state.allLedgers = d0.ledgers;
    state.allPeople = d0.people;
    state.allComments = d0.comments;
    state.allRecurring = d0.recurring;
    state.allTransitTopups = d0.transitTopups;
    state.profile = d0.profile;
    const h = location.hash.replace('#', '');
    if (['add', 'list', 'stats', 'share', 'set'].includes(h)) state.tab = h;
    const qs = new URLSearchParams(location.search);
    const lp = qs.get('l');
    if (lp) state.ledgerId = lp;
    const mp = qs.get('m');
    if (mp && /^\d{4}-\d{2}$/.test(mp)) state.month = mp;
    const dp = qs.get('d');
    if (dp && /^\d{4}-\d{2}-\d{2}$/.test(dp)) { state.selDate = dp; state.month = dp.slice(0, 7); }
    /* 已配置同步的日常打开：本机已有分类和账本时先用本地缓存秒开，再把云端同步放到后台。
       只有首次在新设备打开（本机还没有账本骨架）才等一次同步，避免把示例分类播种进已有数据。 */
    const canBootFromCache = d0.categories.length > 0 && d0.ledgers.length > 0;
    const waitForBootSync = !!settings.token && !canBootFromCache;
    if (waitForBootSync) {
      await doSync('boot');
    }
    let dirty = false;
    if (!state.allPeople.length) {
      const nowP = Date.now();
      state.allPeople = PEOPLE_SEED.map((p) => ({ id: p[0], name: p[1], avatar: p[2], updatedAt: nowP, deleted: false }));
      dirty = true;
    }
    for (const L of state.allLedgers) {
      if (!L.whoIds && L.who) {
        const ids = ledgerWhoIds(L);
        if (ids.length) { L.whoIds = ids; dirty = true; }
      }
    }
    if (!state.allLedgers.length) {
      state.allLedgers = [{ id: 'main', name: '主账本', icon: '💼', updatedAt: Date.now(), deleted: false }];
      dirty = true;
    }
    if (!state.allCategories.length) {
      const now = Date.now();
      state.allCategories = SEED_CATEGORIES.map((c, i) => ({
        id: 'seed-' + (i + 1), name: c[0], type: c[1], icon: c[2], updatedAt: now, deleted: false,
      }));
      dirty = true;
    }
    if (dirty) persist();
    ensureBuiltinMeta();
    clearMirrors();
    reload();
    hideSplash();
    try { history.replaceState({ lid: state.ledgerId, gs: null }, ''); } catch (e) { /* ignore */ }
    setupBackHandling();
    setupSyncGestures();
    setupHaptics();
    generateRecurring();
    unifyRecurring();
    if (settings.token && !waitForBootSync) {
      // 不阻塞首屏：后台拉取云端，拿到新数据后 doSync 会自行 reload 刷新界面
      setTimeout(() => { if (!syncing) doSync('boot'); }, 0);
    }
    if (settings.token && settings.lastBackupMonth !== todayStr().slice(0, 7)) {
      setTimeout(() => runCloudBackup(false), 8000);
    }
    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
      // 部署新版本后自动刷新；首次接管不刷新，避免多余重载
      let hadController = !!navigator.serviceWorker.controller;
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController) { hadController = true; return; }
        if (reloaded) return;
        reloaded = true;
        location.reload();
      });
    }
  } catch (e) {
    toast('初始化失败：' + e.message, true);
    try { reload(); } catch (_) { /* ignore */ }
  }
})();
