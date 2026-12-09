/* ---------------- 账本切换 ---------------- */
function renderLedgers() {
  const el = $('#ledger-row');
  if (!el) return;
  const cur = state.ledgers.find((L) => L.id === state.ledgerId);
  const inGroup = cur ? virtualIds(cur) : null;
  const plain = state.ledgers.filter((L) => (L.id === 'main' || (!isTravel(L) && !isOffline(L) && !isOthers(L))) && !L.id.startsWith('grp-') && !L.builtin);
  let chips = plain.map((L) => `
    <button class="lchip ${L.id === state.ledgerId ? 'on' : ''}" data-ledger="${esc(L.id)}">${esc(L.icon)} ${esc(L.name)}</button>`).join('');
  const curChip = inGroup ? `<button class="lchip on" data-ledger="${esc(cur.id)}">${esc(cur.icon)} ${esc(cur.name)}</button>` : '';
  for (const G of managedGroups()) {
    chips += `<button class="lchip ${(state.ledgerId === G.id || inGroup === G.id) ? 'on' : ''}" data-ledger="${esc(G.id)}">${esc(G.icon)} ${esc(G.name)}</button>`;
    if (inGroup === G.id) chips += curChip;
  }
  chips += `<button class="lchip lchip-add" id="btn-add-ledger">＋ 新分类</button>`;
  chips += `<button class="lchip lchip-add" id="btn-manage-groups">⚙️ 管理</button>`;
  el.innerHTML = chips;
  el.querySelectorAll('[data-ledger]').forEach((b) => {
    b.onclick = () => {
      if (b.classList.contains('del-armed')) { disarmChip(b); return; }
      sfx('tap'); buzz(8); navLedger(b.dataset.ledger);
    };
    const lid = b.dataset.ledger;
    const deletable = lid !== 'main';
    if (deletable) {
      attachLongPress(b, () => {
        if (b.classList.contains('del-armed')) {
          disarmChip(b);
          if (lid.startsWith('grp-') || BUILTIN_GROUPS.some((g) => g.id === lid)) deleteGroup(lid);
          else deleteLedger(lid);
          return;
        }
        el.querySelectorAll('.lchip.del-armed').forEach(disarmChip);
        b.dataset.orig = b.textContent;
        b.classList.add('del-armed');
        b.textContent = '✕ 删除';
        buzz(15);
        sfx('tap');
      });
    }
  });
  el.querySelector('#btn-add-ledger').onclick = addNewGroup;
  el.querySelector('#btn-manage-groups').onclick = openManageGroups;
}
function disarmChip(b) {
  if (b.dataset.orig) b.textContent = b.dataset.orig;
  b.classList.remove('del-armed');
}
function managedGroups() {
  return state.allLedgers
    .filter((L) => !L.deleted && (L.builtin || L.id.startsWith('grp-')))
    .sort((a, b) => (a.ord ?? 99) - (b.ord ?? 99));
}
function saveGroupsMeta() {
  persist();
  reload();
  scheduleSync();
}
function openManageGroups() {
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
    const groups = managedGroups();
    let html = `<div class="sheet-title">管理分类 · 点图标换图 · 点✏️改名 · 长按排序</div><div class="sheet-list">`;
    groups.forEach((G, i) => {
      html += `<div class="sheet-item mg-row" data-mgrid="${esc(G.id)}">
        <span class="mg-icon" data-mgicon="${esc(G.id)}">${esc(G.icon)}</span>
        <span class="mg-name">${esc(G.name)}</span>
        <span class="mg-ops">
          <button class="mini mg-move" data-mgup="${esc(G.id)}" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="mini mg-move" data-mgdn="${esc(G.id)}" ${i === groups.length - 1 ? 'disabled' : ''}>↓</button>
          <button class="mini" data-mgren="${esc(G.id)}">✏️</button>
          <button class="mini danger" data-mgdel="${esc(G.id)}">🗑</button>
        </span></div>`;
    });
    html += `</div><button class="sheet-cancel" id="mg-close">关闭</button>`;
    sheet.innerHTML = html;
    sheet.querySelector('#mg-close').onclick = close;
    sheet.querySelectorAll('[data-mgicon]').forEach((el) => {
      el.onclick = (e) => {
        e.stopPropagation();
        const G = state.allLedgers.find((x) => x.id === el.dataset.mgicon && !x.deleted);
        if (!G) return;
        pickIcon(G.icon, (icon) => { G.icon = icon; G.updatedAt = Date.now(); saveGroupsMeta(); draw(); });
      };
    });
    sheet.querySelectorAll('[data-mgren]').forEach((el) => {
      el.onclick = async (e) => {
        e.stopPropagation();
        const G = state.allLedgers.find((x) => x.id === el.dataset.mgren && !x.deleted);
        if (!G) return;
        const name = await askInput('分类名称：', G.name, 10);
        if (name !== null && name.trim()) {
          G.name = name.trim().slice(0, 10);
          G.updatedAt = Date.now();
          saveGroupsMeta();
          draw();
          toast('已改名');
        }
      };
    });
    sheet.querySelectorAll('[data-mgdel]').forEach((el) => {
      el.onclick = (e) => { e.stopPropagation(); deleteGroup(el.dataset.mgdel); draw(); };
    });
    const move = (id, dir) => {
      const gs = managedGroups();
      const i = gs.findIndex((x) => x.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= gs.length) return;
      const a = gs[i].ord ?? i; const b = gs[j].ord ?? j;
      gs[i].ord = b; gs[j].ord = a;
      gs[i].updatedAt = Date.now(); gs[j].updatedAt = Date.now();
      sfx('tap'); buzz(8);
      saveGroupsMeta();
      draw();
    };
    sheet.querySelectorAll('[data-mgup]').forEach((el) => {
      el.onclick = (e) => { e.stopPropagation(); move(el.dataset.mgup, -1); };
    });
    sheet.querySelectorAll('[data-mgdn]').forEach((el) => {
      el.onclick = (e) => { e.stopPropagation(); move(el.dataset.mgdn, 1); };
    });
    sheet.querySelectorAll('.mg-row').forEach((el) => {
      attachLongPress(el, () => {
        const on = el.classList.contains('sorting');
        sheet.querySelectorAll('.mg-row.sorting').forEach((x) => x.classList.remove('sorting'));
        if (!on) el.classList.add('sorting');
        buzz(15); sfx('tap');
      });
    });
  };
  draw();
}

async function addLedger() {
  const name = await askInput('新账本名称（如：国庆旅行、装修）：', '', 14);
  if (!name || !name.trim()) return;
  const icon = ((await askInput('选一个图标（表情，可留空）：', '🗂️', 8)) || '🗂️').trim() || '🗂️';
  openSheet('这个账本属于哪类？', [
    { id: 'travel', label: '🧳 旅游' },
    { id: 'offline', label: '🌟 线下活动' },
    { id: 'others', label: '📁 其他' },
  ], 'others', async (group) => {
    const L = { id: genId(), name: name.trim().slice(0, 12), icon: icon.slice(0, 8), updatedAt: Date.now(), createdAt: Date.now(), deleted: false };
    if (group) L.group = group;
    const after = () => {
      state.allLedgers.push(L);
      if (!persist()) return;
      state.ledgerId = L.id;
      rebuildMirrors();
      reload();
      scheduleSync();
      toast(`已创建账本「${L.name}」`);
    };
    if (group) {
      const who = await askInput('和谁一起？（可留空）', '', 20);
      if (who && who.trim()) L.who = who.trim().slice(0, 20);
      after();
    } else {
      after();
    }
  });
}

async function renameLedger(id) {
  const L = state.allLedgers.find((x) => x.id === id && !x.deleted);
  if (!L) return;
  const name = await askInput('重命名账本：', L.name, 12);
  if (!name || !name.trim()) return;
  L.name = name.trim().slice(0, 12);
  L.updatedAt = Date.now();
  persist();
  rebuildMirrors();
  reload();
  scheduleSync();
  toast('已重命名');
}

async function deleteLedger(id) {
  const L = state.allLedgers.find((x) => x.id === id && !x.deleted);
  if (!L || id === 'main') return;
  if (L.builtin) { toast('内置分组不能删除，可在"⚙️ 管理"里改名', true); return; }
  const n = state.allRecords.filter((r) => !r.deleted && (r.ledgerId || 'main') === id).length;
  if (!(await askConfirm(`删除账本「${L.name}」？其中 ${n} 条记录也会一并删除。`))) return;
  L.deleted = true;
  L.updatedAt = Date.now();
  for (const r of state.allRecords) {
    if (!r.deleted && (r.ledgerId || 'main') === id) { r.deleted = true; r.updatedAt = Date.now(); }
    if (!r.deleted && r.tripId === id) { delete r.tripId; r.updatedAt = Date.now(); }
  }
  if (state.ledgerId === id) state.ledgerId = 'main';
  persist();
  rebuildMirrors();
  reload();
  scheduleSync();
  toast('已删除账本');
}

/* ---------------- 小账本每日汇总（镜像进主账本） ---------------- */
const SYS_HUIZONG = { id: 'sys-cat-huizong', name: '活动汇总', type: 'expense', icon: '🗂️' };
const LEDGER_KEYWORDS = {
  'imp-jp': ['日本'], 'imp-cx': ['川西'], 'imp-whqd': ['青岛', '威海'], 'imp-cs': ['长沙'],
  'imp-xn': ['咸宁'], 'imp-ly': ['洛阳'], 'imp-jd': ['景德镇'], 'imp-bday': ['生日'],
  'imp-xq66': ['星邱6.6', '星邱线下6.6'], 'imp-xq1121': ['星邱11.21', '星邱线下11.21'],
};

function ledgerKeywords(L) {
  return LEDGER_KEYWORDS[L.id] || [L.name];
}

function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

/* 小账本"账本+日期"索引：当天合计与单条金额集合，用于主账本金额匹配 */
function buildLedgerDayIndex() {
  const idx = new Map();
  for (const L of state.allLedgers) {
    if (L.deleted || L.id === 'main' || L.virtual) continue;
    for (const r of recordsOfLedger(L)) {
      if (r.type !== 'expense') continue;
      const k = L.id + '|' + r.date;
      let e = idx.get(k);
      if (!e) { e = { L, total: 0, amounts: new Set() }; idx.set(k, e); }
      e.total += r.amount;
      e.amounts.add(r.amount);
    }
  }
  return idx;
}

function findLedgerLink(r) {
  if (r.noLink) return null;
  if (r.mirror && r.mirror.ledgerId) {
    const L = state.allLedgers.find((x) => x.id === r.mirror.ledgerId && !x.deleted);
    if (L) return { lid: L.id, date: r.mirror.date, label: L.icon + ' ' + L.name };
  }
  if (r.tripId && r.tripId !== state.ledgerId) {
    const L = state.allLedgers.find((x) => x.id === r.tripId && !x.deleted);
    if (L) return { lid: L.id, date: r.date, label: '🔗 ' + L.name };
  }
  if (r.linkLid && r.linkLid !== state.ledgerId) {
    const L = state.allLedgers.find((x) => x.id === r.linkLid && !x.deleted);
    if (L) return { lid: L.id, date: r.date, label: '🔗 ' + L.name };
  }
  /* 链接只认：同一天 + 金额一致（等于小账本当天合计，或等于其中某一条） */
  if (state.ledgerId === 'main' && !r.mirror && r.type === 'expense' && state.dayIdx) {
    for (const [k, e] of state.dayIdx) {
      if (!k.endsWith('|' + r.date)) continue;
      if (e.total === r.amount) return { lid: e.L.id, date: r.date, label: '🔗 ' + e.L.name + ' 合计' };
    }
    for (const [k, e] of state.dayIdx) {
      if (!k.endsWith('|' + r.date)) continue;
      if (e.amounts.has(r.amount)) return { lid: e.L.id, date: r.date, label: '🔗 ' + e.L.name + ' 同额' };
    }
  }
  return null;
}

function jumpToLedger(lid, date) {
  state.dayFilter = date || null;
  if (date) state.month = date.slice(0, 7);
  state.tab = 'list';
  state.showForm = false;
  sfx('tap');
  navLedger(lid);
}

/* 某天在其他账本（小账本）里的活动概览，用于对照跳转，不产生任何记录 */
function ledgerDaySummary(date) {
  const out = [];
  for (const L of state.allLedgers) {
    if (L.deleted || L.id === 'main' || L.id === state.ledgerId) continue;
    let cents = 0, n = 0;
    for (const r of recordsOfLedger(L)) {
      if (r.date !== date) continue;
      if (r.type === 'expense') cents += r.amount;
      n++;
    }
    if (n) out.push({ L, cents, n });
  }
  return out;
}

function xrefHtml(date) {
  return ledgerDaySummary(date).map((x) =>
    `<div class="xref" data-xref="${esc(x.L.id)}" data-xdate="${esc(date)}">${esc(x.L.icon)} ${esc(x.L.name)} 当天 ¥${fmt(x.cents)} · ${x.n} 笔 →</div>`).join('');
}

function bindXref(view) {
  view.querySelectorAll('.xref').forEach((el) => {
    el.onclick = () => { sfx('tap'); jumpToLedger(el.dataset.xref, el.dataset.xdate); };
  });
}

function ensureHuizongCat() {
  if (!state.allCategories.some((c) => c.id === SYS_HUIZONG.id)) {
    state.allCategories.push(Object.assign({}, SYS_HUIZONG, { updatedAt: Date.now(), deleted: false }));
  }
}

function rebuildMirrors() {
  // 汇总镜像功能已移除：主账本只保留你自己记的账，对照靠 xref 跳转行
  return false;
}

function clearMirrors() {
  let changed = false;
  const now = Date.now();
  for (const r of state.allRecords) {
    if (r.mirror && !r.deleted) { r.deleted = true; r.updatedAt = now; changed = true; }
  }
  if (changed) persist();
}

/* ---------------- 底部弹层选择器（替代原生 select） ---------------- */
function openSheet(title, options, curId, cb) {
  const mask = document.createElement('div');
  mask.className = 'sheet-mask';
  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  let html = `<div class="sheet-title">${esc(title)}</div><div class="sheet-list">`;
  for (const o of options) {
    html += `<div class="sheet-item${o.id === curId ? ' on' : ''}" data-sid="${esc(o.id)}">
      <span class="si-label">${esc(o.label)}</span><span class="si-radio"></span></div>`;
  }
  html += '</div><button class="sheet-cancel">取消</button>';
  sheet.innerHTML = html;
  mask.appendChild(sheet);
  document.body.appendChild(mask);
  requestAnimationFrame(() => mask.classList.add('show'));
  const close = () => {
    mask.classList.remove('show');
    setTimeout(() => mask.remove(), 200);
  };
  mask.onclick = (e) => { if (e.target === mask) close(); };
  sheet.querySelector('.sheet-cancel').onclick = close;
  sheet.querySelectorAll('.sheet-item').forEach((el) => {
    el.onclick = () => { sfx('tap'); buzz(12); close(); cb(el.dataset.sid); };
  });
}

/* 两下式链接：第一下展开显示说明，第二下跳转 */
function bindJLinks(view) {
  view.querySelectorAll('.jlink').forEach((el) => {
    el.onclick = (e) => {
      e.stopPropagation();
      if (el.classList.contains('open')) {
        jumpToLedger(el.dataset.jump, el.dataset.jdate || null);
        return;
      }
      view.querySelectorAll('.jlink.open').forEach((x) => { x.classList.remove('open'); x.textContent = '🔗'; });
      el.classList.add('open');
      el.textContent = el.dataset.jlabel;
      sfx('tap');
    };
  });
}

function jlinkHtml(link) {
  if (!link) return '';
  return `<button class="jlink" data-jump="${esc(link.lid)}" data-jdate="${esc(link.date || '')}" data-jlabel="${esc(link.label)}">🔗</button>`;
}

/* 长按手势：550ms 触发，移动或提前抬手则取消 */
let lpFired = false;
let swipeTs = 0;
function attachLongPress(el, cb) {
  let timer = null;
  const cancel = () => { if (timer) { clearTimeout(timer); timer = null; } };
  el.addEventListener('touchstart', () => {
    cancel();
    timer = setTimeout(() => { timer = null; lpFired = true; buzz(15); sfx('tap'); cb(); }, 550);
  }, { passive: true });
  el.addEventListener('touchmove', cancel, { passive: true });
  el.addEventListener('touchend', cancel);
  el.addEventListener('touchcancel', cancel);
  el.addEventListener('mousedown', () => {
    cancel();
    timer = setTimeout(() => { timer = null; lpFired = true; cb(); }, 650);
  });
  el.addEventListener('mouseup', cancel);
  el.addEventListener('mouseleave', cancel);
}

/* 导航栈：切账本/下钻时压入历史，返回键逐级退回而不是直接退出 */
let navDepth = 0;
function navLedger(lid, gameSel) {
  state.ledgerId = lid;
  state.gameSel = gameSel || null;
  state.catFilter = null;
  state.search = '';
  reload();
  try { history.pushState({ lid: state.ledgerId, gs: state.gameSel }, ''); navDepth += 1; } catch (e) { /* ignore */ }
}
window.addEventListener('popstate', (e) => {
  navDepth = Math.max(0, navDepth - 1);
  const s = e.state;
  if (s && s.lid) {
    state.ledgerId = s.lid;
    state.gameSel = s.gs || null;
    state.showForm = false;
    reload();
  }
});
/* 荣耀/华为等系统返回手势在 Capacitor 壳里走 backButton 事件：自己弹栈，到顶才退出 */
function setupBackHandling() {
  const C = window.Capacitor;
  if (!C || !C.Plugins || !C.Plugins.App) return;
  C.Plugins.App.addListener('backButton', () => {
    if (navDepth > 0) {
      navDepth -= 1;
      history.back();
    } else if (state.tab !== 'add') {
      state.tab = 'add';
      render();
      sfx('tap');
      buzz(10);
    } else {
      C.Plugins.App.exitApp();
    }
  });
}

/* ---------------- 拍照识别记一笔 ---------------- */
const _loadedScripts = {};
function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    if (_loadedScripts[src]) { resolve(); return; }
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => { _loadedScripts[src] = 1; resolve(); };
    s.onerror = () => reject(new Error('脚本加载失败'));
    document.head.appendChild(s);
  });
}
function photoCapture() {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/*';
  inp.onchange = () => {
    const file = inp.files && inp.files[0];
    if (file) recognizeImage(file);
  };
  inp.style.position = 'fixed';
  inp.style.left = '-9999px';
  document.body.appendChild(inp);
  inp.click();
  inp.oncancelled = () => setTimeout(() => inp.remove(), 500);
}
let ocrWorker = null;
let ocrLastPct = -1;
function ocrLog(m) {
  if (!m || !m.status) return;
  const pct = Math.round((m.progress || 0) * 100);
  if (pct === ocrLastPct) return;
  if (m.status.indexOf('loading language') === 0) { ocrLastPct = pct; toast(`📷 引擎下载 ${pct}%（仅首次，之后秒开）`); }
  else if (m.status === 'initializing tesseract') { ocrLastPct = pct; toast('📷 引擎初始化…'); }
  else if (m.status === 'recognizing text') { ocrLastPct = pct; toast(`📷 识别中 ${pct}%`); }
}
function absUrl(p) { return new URL(p, location.href).href; }
function withTimeout(p, ms, msg) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);
}
async function getOcrWorker() {
  if (ocrWorker) return ocrWorker;
  toast('① 加载识别脚本…');
  await loadScriptOnce('vendor/tesseract.min.js');
  if (typeof Tesseract === 'undefined' || !Tesseract.createWorker) {
    throw new Error('脚本加载了但没生效（内核太旧）');
  }
  toast('② 启动 worker…');
  const opts = (blob) => ({
    workerPath: absUrl('vendor/worker.min.js'),
    corePath: absUrl('vendor/'),
    langPath: absUrl('vendor/lang'),
    workerBlobURL: blob,
    logger: ocrLog,
  });
  try {
    ocrWorker = await withTimeout(Tesseract.createWorker(['chi_sim', 'eng'], 1, opts(false)), 30000, '直连worker超时');
  } catch (e1) {
    ocrRecord({ chars: 0, cands: 0, err: '直连worker失败：' + e1.message + '，转备用模式' });
    toast('②b 备用模式启动…');
    ocrWorker = await withTimeout(Tesseract.createWorker(['chi_sim', 'eng'], 1, opts(true)), 45000, 'worker启动失败');
  }
  toast('③ 引擎就绪');
  return ocrWorker;
}
function webviewVer() {
  const m = navigator.userAgent.match(/Chrome\/(\d+)/);
  return m ? m[1] : '?';
}
function preloadOcr() {
  const go = () => { getOcrWorker().catch(() => { ocrWorker = null; }); };
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 30000 });
  else setTimeout(go, 20000);
}
function ocrRecord(entry) {
  try {
    const arr = JSON.parse(localStorage.getItem('jz-ocr-log') || '[]');
    arr.unshift(Object.assign({ t: Date.now() }, entry));
    localStorage.setItem('jz-ocr-log', JSON.stringify(arr.slice(0, 20)));
  } catch (e) { /* ignore */ }
}
async function shrinkImage(file) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const MAX = 1600;
      const scale = Math.min(1, MAX / Math.max(img.width, img.height));
      if (scale >= 1) { URL.revokeObjectURL(img.src); resolve(file); return; }
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      c.toBlob((b) => resolve(b || file), 'image/jpeg', 0.92);
    };
    img.onerror = () => resolve(file);
    img.src = URL.createObjectURL(file);
  });
}
async function recognizeImage(file) {
  ocrLastPct = -1;
  toast('📷 准备识别引擎…');
  const watchdog = setTimeout(() => {
    toast('⏱ 引擎 90 秒未就绪：首次需下载 31MB，请保持联网等待；或把截图发我代录', true);
    sfx('error');
  }, 90000);
  try {
    const worker = await getOcrWorker();
    const img = await shrinkImage(file);
    toast('📷 识别中…');
    const { data } = await worker.recognize(img);
    clearTimeout(watchdog);
    const text = (data && data.text) || '';
    const cands = countAmounts(text);
    ocrRecord({ chars: text.replace(/\s/g, '').length, cands });
    if (!text.replace(/\s/g, '').length) {
      toast('照片上没识别出文字——建议用【截图】代替拍照，或拍正对屏幕清晰图', true);
      sfx('error');
      return;
    }
    showRecognizeResult(text);
  } catch (e) {
    clearTimeout(watchdog);
    ocrWorker = null;
    ocrRecord({ chars: 0, cands: 0, err: (e && e.message) || String(e) });
    toast('识别失败：' + (e && e.message ? e.message : '请重试，或把截图发我代录'), true);
    sfx('error');
  }
}
async function testOcrEngine() {
  ocrLastPct = -1;
  toast(`🧪 启动引擎（内核 Chrome ${webviewVer()}）…`);
  try {
    await getOcrWorker();
    toast('✅ 引擎就绪，可以拍照识别了');
    sfx('sync');
  } catch (e) {
    ocrWorker = null;
    ocrRecord({ chars: 0, cands: 0, err: `测试失败：${(e && e.message) || e}｜内核${webviewVer()}` });
    toast(`❌ 引擎失败：${(e && e.message) || e}｜内核 Chrome ${webviewVer()}`, true);
    sfx('error');
  }
}
const AMT_RE = /(?:[¥￥]\s*(\d+(?:[.,]\d{1,2})?)|(\d+(?:\.\d{1,2})?)\s*元|实付[:：]?\s*[¥￥]?\s*(\d+(?:[.,]\d{1,2})?)|金额[:：]?\s*[¥￥]?\s*(\d+(?:[.,]\d{1,2})?)|合计[:：]?\s*[¥￥]?\s*(\d+(?:[.,]\d{1,2})?)|需付款[:：]?\s*[¥￥]?\s*(\d+(?:[.,]\d{1,2})?)|到手价[:：]?\s*[¥￥]?\s*(\d+(?:[.,]\d{1,2})?))/g;
/* 从识别文本提取金额候选：关键词式(¥/元/实付…) + 账单行式(行尾带小数±金额) */
function extractCands(text) {
  let clean = String(text || '').replace(/\r/g, '');
  for (let guard = 0; guard < 5 && /(\d),(\d{3})/.test(clean); guard++) {
    clean = clean.replace(/(\d),(\d{3})/g, '$1$2');
  }
  const lines = clean.split('\n').map((l) => l.trim()).filter(Boolean);
  const cands = [];
  const seen = new Set();
  const re = new RegExp(AMT_RE.source, 'g');
  let m;
  while ((m = re.exec(clean))) {
    let amt = (m[1] || m[2] || m[3] || m[4] || m[5] || m[6] || m[7] || '').replace(/,/g, '.');
    if (!amt || !/^\d+(\.\d{1,2})?$/.test(amt) || Number(amt) <= 0) continue;
    const pos = clean.slice(0, m.index).split('\n').length - 1;
    let label = '';
    for (let i = pos; i >= Math.max(0, pos - 3) && !label; i--) {
      const l = (lines[i] || '').replace(/[¥￥\d.,+-]+\s*$/, '').trim();
      if (l && l.length >= 2 && !/^[x×*]\d+$/.test(l)) label = l.slice(0, 20);
    }
    const key = amt + '|' + label;
    if (seen.has(key)) continue;
    seen.add(key);
    cands.push({ amt, label });
  }
  const decRe = /([+-]?)(\d+\.\d{1,2})\s*$/;
  lines.forEach((l, idx) => {
    const mm = l.match(decRe);
    if (!mm) return;
    const amt = mm[2];
    if (Number(amt) <= 0 || Number(amt) > 1000000) return;
    let label = l.slice(0, mm.index).replace(/[¥￥\s+\-]+$/, '').trim();
    if (label.length < 2) {
      for (let i = idx - 1; i >= Math.max(0, idx - 2) && label.length < 2; i--) {
        const p = lines[i] || '';
        if (p && !decRe.test(p) && !/^\d+$/.test(p)) label = p.trim();
      }
    }
    label = label.slice(0, 20);
    const key = amt + '|' + label;
    if (seen.has(key)) return;
    seen.add(key);
    cands.push({ amt, label });
  });
  const dateRe = /(?:(20\d{2})[-/年])?(\d{1,2})[-/月](\d{1,2})日?(?:\s*\d{1,2}:\d{2})?/;
  const relRe = /(今天|昨天|前天|刚刚)/;
  cands.forEach((c) => {
    const li = lines.findIndex((l) => l.indexOf(c.amt) >= 0);
    const start = li >= 0 ? li : 0;
    const end = Math.min(lines.length, start + 4);
    const findDate = (from, to, step) => {
      for (let i = from; step > 0 ? i < to : i > to; i += step) {
        const rm = (lines[i] || '').match(relRe);
        if (rm) {
          const off = rm[1] === '昨天' ? 1 : rm[1] === '前天' ? 2 : 0;
          const d = new Date();
          d.setDate(d.getDate() - off);
          return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
        }
        const dm = (lines[i] || '').match(dateRe);
        if (dm) {
          let y = dm[1] ? Number(dm[1]) : new Date().getFullYear();
          let ds = `${y}-${pad2(Number(dm[2]))}-${pad2(Number(dm[3]))}`;
          if (ds > todayStr()) { y -= 1; ds = `${y}-${pad2(Number(dm[2]))}-${pad2(Number(dm[3]))}`; }
          return ds;
        }
      }
      return '';
    };
    c.date = findDate(start, end, 1) || (li >= 0 ? findDate(li - 1, Math.max(-1, li - 4), -1) : '');
  });
  return cands;
}
function countAmounts(text) {
  return extractCands(text).length;
}
function showRecognizeResult(text) {
  const clean = String(text || '').replace(/\r/g, '');
  const lines = clean.split('\n').map((l) => l.trim()).filter(Boolean);
  const cands = extractCands(clean);
  if (!cands.length) {
    const opts = lines.slice(0, 12).map((l, i) => ({ id: 'line' + i, label: l.slice(0, 24) }));
    openSheet('没识别到金额，这是识别出的文字（可选一条手动记）', opts.concat([{ id: '__manual', label: '✏️ 手动填写' }]), '', (id) => {
      openForm(null);
      if (id !== '__manual') {
        const idx = Number(id.replace('line', ''));
        state.form.note = (lines[idx] || '').slice(0, 30);
      }
      render();
    });
    return;
  }
  state.ocrBatch = { cands, done: [], current: null };
  openOcrPick();
}
function openOcrPick() {
  const b = state.ocrBatch;
  if (!b) return;
  const rest = b.cands.filter((c) => b.done.indexOf(c) < 0);
  if (!rest.length) { state.ocrBatch = null; return; }
  const opts = rest.map((c) => ({
    id: c.amt + '|' + (c.date || ''),
    label: `¥${c.amt}${c.date ? '　' + c.date.slice(5) : ''}${c.label ? '　' + c.label.slice(0, 12) : ''}`,
  }));
  opts.push({ id: '__skip', label: '✅ 剩下的不记了' });
  openSheet(`识别到 ${rest.length} 笔，逐条记账`, opts, '', (id) => {
    if (id === '__skip') { state.ocrBatch = null; return; }
    const c = rest.find((x) => x.amt + '|' + (x.date || '') === id);
    if (!c) return;
    askConfirm(`📷 识别结果\n\n¥${c.amt}${c.date ? '\n日期：' + c.date : ''}${c.label ? '\n词条：' + c.label : ''}\n\n确认用它记账？`).then((ok) => {
      if (!ok) { openOcrPick(); return; }
      openForm(null);
      state.form.amount = c.amt;
      if (c.label) state.form.note = c.label;
      if (c.date) state.form.date = c.date;
      state.ocrBatch.current = c;
      render();
      sfx('tap');
      buzz(12);
    });
  });
}

/* ---------------- 记一笔 ---------------- */
const EXPAND_LIMIT = 10;
let catsExpanded = false;

function renderAdd() {
  const view = $('#view');
  if (state.showForm) { renderForm(view); return; }
  const grpNow = asGroup(state.ledgerId);
  if (grpNow && grpNow.kind === 'cat') {
    const catName = (state.categories.find((c) => c.id === grpNow.catId) || {}).name || '';
    if (!state.gameSel) {
      const gs = catGroups(grpNow);
      view.innerHTML = `
        <div class="card">
          <div class="chart-title">${esc(grpNow.name)}账条 · 主账本「${esc(catName)}」按品牌汇总</div>
          ${gs.map((g) => brandCardHtml(g, grpNow.icon)).join('') || '<div class="dp-empty">还没有这个分类的支出</div>'}
          <button class="btn-primary" id="btn-day-add" style="margin:8px 0 2px">✏️ 记一笔（自动归入该分类）</button>
        </div>`;
      view.querySelector('#btn-day-add').onclick = () => openForm(null);
      view.querySelectorAll('[data-game]').forEach((el) => {
        el.onclick = () => { sfx('tap'); navLedger(state.ledgerId, el.dataset.game); };
      });
      return;
    }
    const rs = state.allRecords.filter((r) => !r.deleted && !r.mirror && r.catId === grpNow.catId && r.type === 'expense'
      && (grpNow.catId === GAME_CAT_ID ? gameOf(r) : noteBrand(r)) === state.gameSel);
    const rows = dayRowsHtml(rs.slice(0, 100), false, true);
    view.innerHTML = `
      <div class="card">
        <div class="chart-title">${esc(grpNow.name)}账条 · ${esc(state.gameSel)}</div>
        <div class="day-filter"><span>🏷️ ${esc(state.gameSel)}</span><button id="game-back">全部品牌 ✕</button></div>
        ${rows || '<div class="dp-empty">没有记录</div>'}
      </div>`;
    view.querySelector('#game-back').onclick = () => navLedger(state.ledgerId, null);
    view.querySelectorAll('.rrow').forEach((el) => {
      if (el.dataset.tripjump) return;
      el.onclick = () => {
        if (lpFired) { lpFired = false; return; }
        const r = rs.find((x) => x.id === el.dataset.id);
        if (r) openForm(r);
      };
    });
    return;
  }
  if (grpNow || state.ledgerId === VIRTUAL_TRAVELS || state.ledgerId === VIRTUAL_OFFLINE || state.ledgerId === VIRTUAL_OTHERS) {
    const gs = groupsOf(state.ledgerId);
    view.innerHTML = `
      <div class="card">
        <div class="chart-title">${groupTitle(state.ledgerId)}</div>
        ${gs.map(groupCardHtml).join('') || '<div class="dp-empty">还没有相关账本</div>'}
        <button class="mini" id="btn-group-add" style="margin:10px 0 4px">＋ 新增小账本</button>
      </div>`;
    view.querySelectorAll('[data-gledger]').forEach((el) => {
      el.onclick = () => {
        if (el.classList.contains('del-armed')) { el.classList.remove('del-armed'); return; }
        sfx('tap'); navLedger(el.dataset.gledger);
      };
    });
    view.querySelector('#btn-group-add').onclick = () => addLedgerToGroup(state.ledgerId);
    bindWhoButtons(view);
    bindGroupCardDelete(view);
    return;
  }
  if (state.ledgerId === VIRTUAL_GAMES) {
    const gs = gameGroups();
    view.innerHTML = `
      <div class="card">
        <div class="chart-title">游戏账本 · 实时汇总主账本的"游戏"支出</div>
        <button class="btn-primary" id="btn-day-add" style="margin:2px 0 12px">✏️ 记一笔游戏开销</button>
        ${gs.map(gameCardHtml).join('') || '<div class="dp-empty">还没有游戏开销</div>'}
      </div>`;
    view.querySelector('#btn-day-add').onclick = () => openForm(null);
    view.querySelectorAll('[data-game]').forEach((el) => {
      el.onclick = () => { sfx('tap'); state.tab = 'list'; navLedger(VIRTUAL_GAMES, el.dataset.game); };
    });
    return;
  }
  const lid = state.ledgerId;
  const dayRecs = state.records.filter((r) => r.date === state.selDate);
  let exp = 0, inc = 0;
  for (const r of dayRecs) (r.type === 'expense' ? (exp += r.amount) : (inc += r.amount));
  const rows = dayRowsHtml(dayRecs, false);
  view.innerHTML = `
    <div class="list-tools"><button class="mini" id="btn-photo">📷 拍照记</button><span class="lt-hint">订单截图/小票，识别金额一键入账</span></div>
    <div class="card cal-card">
      <div class="chart-title">日历总览 · 点某天看当天、记账（左右滑换月）</div>
      ${calendarHtml(state.selDate)}
    </div>
    <div class="card">
      <div class="dp-head">
        <div class="dp-date">${dayLabel(state.selDate)}</div>
        <div class="dp-sum">支出 ¥${fmt(exp)}${inc > 0 ? ` · 收入 ¥${fmt(inc)}` : ''}</div>
        <button class="mini" id="dp-month">全月明细 ›</button>
      </div>
      ${rows || '<div class="dp-empty">这天还没有记录</div>'}
    </div>`;
  bindXref(view);
  view.querySelectorAll('.cal-cell[data-day]').forEach((el) => {
    el.onclick = () => {
      if (Date.now() - swipeTs < 500) return;
      state.selDate = el.dataset.day; sfx('tap'); buzz(10); render();
    };
  });
  bindTripJumps(view);
  bindJLinks(view);

  /* 左右滑动切换月份 */
  const calCard = view.querySelector('.cal-card');
  if (calCard) {
    let sx = 0, sy = 0, tracking = false;
    calCard.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      sx = t.clientX; sy = t.clientY; tracking = true;
    }, { passive: true });
    calCard.addEventListener('touchend', (e) => {
      if (!tracking) return;
      tracking = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        swipeTs = Date.now();
        sfx('tap'); buzz(8);
        shiftMonth(dx < 0 ? 1 : -1);
      }
    }, { passive: true });
  }
  view.querySelector('#btn-photo').onclick = photoCapture;
  view.querySelector('#dp-month').onclick = () => { sfx('tap'); state.tab = 'list'; render(); };
  view.querySelectorAll('.rrow').forEach((el) => {
    if (el.dataset.tripjump) return;
    el.onclick = () => {
      if (lpFired) { lpFired = false; return; }
      const r = dayRecs.find((x) => x.id === el.dataset.id);
      if (!r) return;
      if (r.mirror) {
        const link = findLedgerLink(r);
        if (link) { jumpToLedger(link.lid, link.date); return; }
      }
      openForm(r);
    };
    const r0 = dayRecs.find((x) => x.id === el.dataset.id);
    if (r0 && !r0.mirror) {
      attachLongPress(el, () => deleteRecordInline(el.dataset.id));
    }
  });
}
async function deleteRecordInline(id) {
  const rec = state.allRecords.find((r) => r.id === id && !r.deleted);
  if (!rec) return;
  sfx('error');
  buzz([30, 50, 30]);
  const label = `¥${fmt(rec.amount)}（${rec.catName}${rec.note ? ' · ' + rec.note : ''}）`;
  if (!(await askConfirm(`删除这笔 ${label}？`))) return;
  if (!(await askConfirm(`再确认一次：删除 ${label} ？\n3 秒内可撤销。`))) return;
  rec.deleted = true;
  rec.updatedAt = Date.now();
  persist();
  rebuildMirrors();
  reload();
  scheduleSync();
  sfx('delete');
  buzz([25, 40, 25]);
  toastUndo('已删除', '撤销', () => {
    const r = state.allRecords.find((x) => x.id === id);
    if (r) { r.deleted = false; r.updatedAt = Date.now(); }
  });
}

/* 打开表单时的默认分类：近90天最常用（与网格第一个格子一致） */
function topFreqCatId(type) {
  const cut = new Date();
  cut.setDate(cut.getDate() - 90);
  const cutStr = `${cut.getFullYear()}-${pad2(cut.getMonth() + 1)}-${pad2(cut.getDate())}`;
  const freq = {};
  for (const r of state.allRecords) {
    if (r.deleted || r.date < cutStr || r.type !== type) continue;
    freq[r.catId] = (freq[r.catId] || 0) + 1;
  }
  const cats = state.categories.filter((c) => c.type === type && c.id !== SYS_HUIZONG.id);
  if (!cats.length) return null;
  cats.sort((a, b) => (freq[b.id] || 0) - (freq[a.id] || 0));
  return cats[0].id;
}
function openForm(rec) {
  state.showForm = true;
  catsExpanded = false;
  if (rec) {
    state.form = {
      type: rec.type, categoryId: rec.catId, amount: String(rec.amount / 100),
      note: rec.note || '', date: rec.date, editingId: rec.id, game: '',
      link: rec.tripId || '', linkable: (rec.ledgerId || 'main') === 'main',
    };
  } else if (state.ledgerId === VIRTUAL_GAMES) {
    state.form = {
      type: 'expense', categoryId: GAME_CAT_ID, amount: '', note: '', date: todayStr(), editingId: null,
      game: state.gameSel && state.gameSel !== '未标注' ? state.gameSel : '', link: '', linkable: false,
    };
  } else if (state.ledgerId.startsWith('grp-')) {
    const G = asGroup(state.ledgerId);
    state.form = { type: 'expense', categoryId: G && G.kind === 'cat' ? G.catId : null, amount: '', note: '', date: todayStr(), editingId: null, game: '', link: '', linkable: false };
  } else {
    state.form = { type: 'expense', categoryId: topFreqCatId('expense'), amount: '', note: '', date: state.selDate, editingId: null, game: '', link: '', linkable: state.ledgerId === 'main' };
  }
  render();
}

/* 四则运算：50/2 → 25（仅数字与运算符，安全求值） */
function calcExpr(s) {
  s = String(s || '').trim();
  if (s.length > 24 || !/[+\-*/]/.test(s)) return null;
  if (!/^[\d.+\-*/() ]+$/.test(s)) return null;
  try {
    const v = Function('"use strict";return (' + s + ')')();
    if (typeof v === 'number' && isFinite(v) && v > 0) return Math.round(v * 100) / 100;
  } catch (e) { /* ignore */ }
  return null;
}

/* 常用备注：按所选分类分开统计该分类下的高频词条；未选分类时看全局 */
function topNotes(catId) {
  const cnt = new Map();
  for (const r of state.allRecords) {
    if (r.deleted || !r.note) continue;
    if (catId && r.catId !== catId) continue;
    const n = String(r.note).trim();
    if (!n || n.length > 12) continue;
    cnt.set(n, (cnt.get(n) || 0) + 1);
  }
  return Array.from(cnt.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map((e) => e[0]);
}

function renderForm(view) {
  const f = state.form;
  const catFreq = {};
  const freqCut = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 90);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  })();
  for (const r of state.allRecords) {
    if (r.deleted || r.date < freqCut) continue;
    catFreq[r.catId] = (catFreq[r.catId] || 0) + 1;
  }
  const cats = state.categories
    .filter((c) => c.type === f.type && c.id !== SYS_HUIZONG.id)
    .slice()
    .sort((a, b) => (catFreq[b.id] || 0) - (catFreq[a.id] || 0));
  if (f.categoryId && cats.findIndex((c) => c.id === f.categoryId) >= EXPAND_LIMIT) catsExpanded = true;
  const collapsible = cats.length > EXPAND_LIMIT;
  const shown = (collapsible && !catsExpanded) ? cats.slice(0, EXPAND_LIMIT) : cats;
  const noteChips = topNotes(f.categoryId || '');
  const editing = f.editingId != null;
  view.innerHTML = `
    <div class="card">
      <div class="form-head">
        <button class="btn-back" id="btn-back">←</button>
        <div class="fh-date">${dayLabel(f.date)}</div>
      </div>
      <div class="seg">
        <button data-type="expense" class="${f.type === 'expense' ? 'on' : ''}">支出</button>
        <button data-type="income" class="${f.type === 'income' ? 'on' : ''}">收入</button>
      </div>
      ${state.ledgerId === VIRTUAL_GAMES && !editing ? `
      <div class="frow"><span class="fk">游戏</span><button class="exp-btn" id="f-game">${esc(f.game || '选哪个游戏')} ▾</button></div>` : ''}
      <div class="amount-row">
        <span class="yen">¥</span>
        <input id="amount" inputmode="decimal" autocomplete="off" placeholder="金额或算式" value="${esc(f.amount)}" autofocus>
      </div>
      <div class="amt-hint" id="amt-hint">支持 + − × ÷ 直接写算式，例：50/2 · 18.8*3 · 100-20</div>
      <div class="cat-grid">
        ${shown.map((c) => `
          <button class="cat ${c.id === f.categoryId ? 'sel' : ''}" data-cat="${esc(c.id)}">
            <span class="cico">${esc(c.icon)}</span><span class="cname">${esc(c.name)}</span>
          </button>`).join('')}
        ${collapsible ? `
          <button class="cat cat-more" id="cat-more">
            <span class="cico">${catsExpanded ? '∧' : '∨'}</span><span class="cname">${catsExpanded ? '收起' : '展开 ' + (cats.length - EXPAND_LIMIT) + '个'}</span>
          </button>` : ''}
        <button class="cat add-cat" data-addcat="1">
          <span class="cico">⚙️</span><span class="cname">管理分类</span>
        </button>
      </div>
      <div class="frow"><span class="fk">日期</span><input type="date" id="f-date" value="${esc(f.date)}"></div>
      <div class="frow"><span class="fk">备注</span><input id="f-note" maxlength="60" placeholder="选填" value="${esc(f.note)}"></div>
      ${noteChips.length ? `<div class="note-chips">${noteChips.map((n) => `<button class="nchip" data-note="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : ''}
      ${f.linkable ? `
      <div class="frow"><span class="fk">关联</span><button class="exp-btn" id="f-link">${esc(f.link ? ((state.ledgers.find((x) => x.id === f.link) || {}).icon || '') + ' ' + ((state.ledgers.find((x) => x.id === f.link) || {}).name || '') : '不关联')} ▾</button></div>` : ''}
      ${editing ? `
        <div class="edit-actions">
          <button class="btn-ghost btn-danger" id="btn-del">删除</button>
          <button class="btn-ghost" id="btn-cancel">取消</button>
          <button class="btn-primary" id="btn-save">更新</button>
        </div>` : `
        <button class="btn-primary" id="btn-save">保存</button>`}
    </div>`;

  view.querySelector('#btn-back').onclick = () => { state.showForm = false; render(); };
  const cancelBtn = view.querySelector('#btn-cancel');
  if (cancelBtn) cancelBtn.onclick = () => { state.showForm = false; resetForm(); render(); };
  view.querySelectorAll('.seg button').forEach((b) => {
    b.onclick = () => { f.type = b.dataset.type; f.categoryId = topFreqCatId(b.dataset.type); render(); };
  });
  view.querySelectorAll('.cat[data-cat]').forEach((el) => {
    el.onclick = () => { f.categoryId = el.dataset.cat; sfx('tap'); buzz(18); render(); };
  });
  const more = view.querySelector('#cat-more');
  if (more) more.onclick = () => { catsExpanded = !catsExpanded; render(); };
  view.querySelector('[data-addcat]').onclick = () => openCatSheet(state.form.type);
  const AMT_HINT_DEFAULT = '支持 + − × ÷ 直接写算式，例：50/2 · 18.8*3 · 100-20';
  const amtEl = view.querySelector('#amount');
  const setHint = (txt, calc) => {
    const hint = view.querySelector('#amt-hint');
    if (!hint) return;
    hint.textContent = txt;
    hint.classList.toggle('calc', !!calc);
  };
  amtEl.oninput = (e) => {
    f.amount = e.target.value;
    sfx('key');
    const v = calcExpr(e.target.value);
    setHint(v != null ? `＝ ¥${v.toFixed(2)}（失焦自动应用）` : AMT_HINT_DEFAULT, v != null);
  };
  amtEl.onblur = (e) => {
    const v = calcExpr(e.target.value);
    if (v != null) {
      e.target.value = String(v);
      f.amount = e.target.value;
    }
    setHint(AMT_HINT_DEFAULT, false);
  };
  view.querySelector('#f-date').onchange = (e) => { f.date = e.target.value; };
  view.querySelector('#f-note').oninput = (e) => { f.note = e.target.value; };
  view.querySelectorAll('.nchip').forEach((b) => {
    b.onclick = () => {
      const n = b.dataset.note;
      f.note = n;
      view.querySelector('#f-note').value = n;
      sfx('tap');
      buzz(8);
    };
  });
  const fl = view.querySelector('#f-link');
  if (fl) fl.onclick = () => {
    const opts = [{ id: '', label: '不关联' }].concat(
      state.ledgers.filter((L) => L.id !== 'main' && !L.id.startsWith('grp-') && !L.builtin)
        .map((L) => ({ id: L.id, label: L.icon + ' ' + L.name })));
    openSheet('关联到哪个小账本', opts, f.link || '', (id) => {
      f.link = id;
      const L = id ? state.ledgers.find((x) => x.id === id) : null;
      fl.textContent = (L ? L.icon + ' ' + L.name : '不关联') + ' ▾';
      sfx('tap');
    });
  };
  view.querySelector('#btn-save').onclick = saveRecord;
  const fg = view.querySelector('#f-game');
  if (fg) fg.onclick = () => {
    const opts = GAMES.map((g) => ({ id: g, label: '🎮 ' + g })).concat([{ id: '__custom', label: '✏️ 其他（手动输入）' }]);
    openSheet('哪个游戏', opts, f.game, async (id) => {
      if (id === '__custom') {
        const g = await askInput('游戏名称：', '', 10);
        f.game = g && g.trim() ? g.trim().slice(0, 10) : '';
      } else {
        f.game = id;
      }
      fg.textContent = (f.game || '选哪个游戏') + ' ▾';
    });
  };
  if (editing) view.querySelector('#btn-del').onclick = deleteRecord;
}

function resetForm(keepType = true) {
  const type = keepType ? state.form.type : 'expense';
  state.form = { type, categoryId: null, amount: '', note: '', date: todayStr(), editingId: null };
}

/* ---------------- 分类管理 ---------------- */
const CAT_ICONS = ['🍜', '🚌', '🛍️', '🏠', '🎮', '💊', '📚', '🎁', '📱', '📦', '✈️', '🎬',
  '☕', '🚗', '💄', '🐾', '⚽', '🎵', '🍎', '💡', '🧾', '🏥', '🎓', '💰'];
function pickIcon(current, cb) {
  const opts = CAT_ICONS.map((e) => ({ id: e, label: e })).concat([{ id: '__custom', label: '✏️ 自定义符号' }]);
  openSheet('选图标', opts, current, async (id) => {
    if (id === '__custom') {
      const g = await askInput('输入一个表情或符号：', '', 8);
      if (g && g.trim()) cb(g.trim().slice(0, 8));
    } else {
      cb(id);
    }
  });
}

function openCatSheet(type) {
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
    const cats = state.allCategories.filter((c) => !c.deleted && c.type === type);
    let html = `<div class="sheet-title">${type === 'expense' ? '支出' : '收入'}分类管理</div><div class="sheet-list">`;
    for (const c of cats) {
      const n = state.allRecords.filter((r) => !r.deleted && r.catId === c.id).length;
      html += `<div class="sheet-item">
        <span class="si-label"><span class="cat-ico">${esc(c.icon)}</span> ${esc(c.name)} <em class="cat-cnt">${n} 条</em></span>
        <span class="cat-ops"><button class="mini" data-cedit="${esc(c.id)}">✏️</button><button class="mini danger" data-cdel="${esc(c.id)}">🗑</button></span></div>`;
    }
    html += `</div><div class="sheet-foot"><button class="mini" id="cat-add">＋ 添加分类</button><button class="sheet-ok" id="cat-done">完成</button></div>`;
    sheet.innerHTML = html;
    sheet.querySelectorAll('[data-cedit]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); editCategory(b.dataset.cedit, draw); };
    });
    sheet.querySelectorAll('[data-cdel]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); deleteCategory(b.dataset.cdel, draw); };
    });
    sheet.querySelector('#cat-add').onclick = () => addCategoryType(type, draw);
    sheet.querySelector('#cat-done').onclick = close;
  };
  draw();
}

async function editCategory(id, redraw) {
  const c = state.allCategories.find((x) => x.id === id && !x.deleted);
  if (!c) return;
  const name = await askInput('分类名称：', c.name, 20);
  if (name === null) return;
  if (name.trim()) c.name = name.trim().slice(0, 20);
  pickIcon(c.icon, (icon) => {
    c.icon = icon;
    c.updatedAt = Date.now();
    persist();
    reload();
    scheduleSync();
    if (redraw) redraw();
    sfx('tap');
    toast(`已更新「${c.name}」`);
  });
}

async function deleteCategory(id, redraw) {
  const c = state.allCategories.find((x) => x.id === id && !x.deleted);
  if (!c) return;
  const n = state.allRecords.filter((r) => !r.deleted && r.catId === id).length;
  if (n) {
    sfx('error');
    buzz([30, 50, 30]);
    if (!(await askConfirm(`⚠️ 「${c.name}」下有 ${n} 条记录！\n删除后记录仍显示该分类名，分类进垃圾箱保留 30 天。\n第一次确认：继续？`))) return;
    if (!(await askConfirm(`第二次确认：真的要删除「${c.name}」吗？\n30 天内可在 设置→分类回收站 恢复。`))) return;
    buzz([30, 50, 30]);
  } else if (!(await askConfirm(`删除分类「${c.name}」？（30 天内可在回收站恢复）`))) {
    return;
  }
  c.deleted = true;
  c.trash = true;
  c.deletedAt = Date.now();
  c.updatedAt = Date.now();
  persist();
  reload();
  scheduleSync();
  if (redraw) redraw();
  toast(n ? `已删除，${n} 条记录保留原分类名，30 天内可恢复` : '已删除，30 天内可在回收站恢复');
}

async function addCategoryType(type, redraw) {
  const name = await askInput(`新的${type === 'expense' ? '支出' : '收入'}分类名称：`, '', 20);
  if (!name || !name.trim()) return;
  pickIcon('📦', (icon) => {
    const cat = { id: genId(), name: name.trim().slice(0, 20), type, icon, updatedAt: Date.now(), deleted: false };
    state.allCategories.push(cat);
    if (!persist()) return;
    if (state.form && !state.form.categoryId) state.form.categoryId = cat.id;
    reload();
    scheduleSync();
    if (redraw) redraw();
    toast(`已添加分类「${cat.name}」`);
  });
}

async function addCategory() {
  const name = await askInput(`新的${state.form.type === 'expense' ? '支出' : '收入'}分类名称：`, '', 20);
  if (!name || !name.trim()) return;
  const icon = ((await askInput('配一个表情图标（可留空，直接确定用默认）：', '📦', 8)) || '📦').trim();
  const cat = { id: genId(), name: name.trim().slice(0, 20), type: state.form.type, icon: icon.slice(0, 8) || '📦', updatedAt: Date.now(), deleted: false };
  state.allCategories.push(cat);
  if (!persist()) return;
  state.form.categoryId = cat.id;
  reload();
  scheduleSync();
  toast(`已添加分类「${cat.name}」`);
}

function formPayload() {
  const f = state.form;
  const amount = f.amount.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) { toast('请输入正确的金额（大于0，最多两位小数）', true); return null; }
  if (!f.categoryId) { toast('请选择一个分类', true); return null; }
  if (!f.date) { toast('请选择日期', true); return null; }
  const cat = state.categories.find((c) => c.id === f.categoryId);
  if (!cat) { toast('分类不存在，请重新选择', true); return null; }
  return {
    type: f.type,
    amount: Math.round(Number(amount) * 100),
    catId: cat.id, catName: cat.name, catIcon: cat.icon,
    date: f.date, note: f.note.trim().slice(0, 200),
  };
}

function saveRecord() {
  const f = state.form;
  const data = formPayload();
  if (!data) return;
  const now = Date.now();
  const wasEdit = state.form.editingId != null;
  let undo = null;
  if (wasEdit) {
    const prev = Object.assign({}, state.allRecords.find((r) => r.id === state.form.editingId));
    const rec = Object.assign({}, prev, data, { updatedAt: now });
    if (rec.linkable !== undefined) delete rec.linkable;
    if ((rec.ledgerId || 'main') === 'main') {
      if (f.link) rec.tripId = f.link; else delete rec.tripId;
    }
    const i = state.allRecords.findIndex((r) => r.id === rec.id);
    if (i >= 0) state.allRecords[i] = rec; else state.allRecords.push(rec);
    undo = () => {
      const cur = state.allRecords.find((r) => r.id === prev.id);
      if (cur) Object.assign(cur, prev, { updatedAt: Date.now() });
    };
  } else {
    if (state.ledgerId === VIRTUAL_GAMES) {
      data.catId = GAME_CAT_ID; data.catName = '游戏'; data.catIcon = '🎮';
      if (f.game) data.note = (data.note ? f.game + ' ' + data.note : f.game);
    }
    const curL = state.allLedgers.find((L) => L.id === state.ledgerId && L.id !== 'main');
    const rec = Object.assign({ id: genId(), ledgerId: 'main', deleted: false }, data, { updatedAt: now });
    if (curL && !curL.id.startsWith('grp-')) rec.tripId = curL.id;
    else if (f.link) rec.tripId = f.link;
    state.allRecords.push(rec);
    undo = () => {
      const cur = state.allRecords.find((r) => r.id === rec.id);
      if (cur) { cur.deleted = true; cur.updatedAt = Date.now(); }
    };
  }
  sfx('coin');
  buzz([15, 30, 25]);
  if (!persist()) return;
  rebuildMirrors();
  state.showForm = false;
  state.selDate = data.date;
  resetForm();
  reload();
  scheduleSync();
  toastUndo(wasEdit ? '已更新' : '已记一笔 ✓', '撤销', undo);
  if (!wasEdit && state.ocrBatch && state.ocrBatch.current) {
    const b = state.ocrBatch;
    b.done.push(b.current);
    b.current = null;
    const rest = b.cands.filter((c) => b.done.indexOf(c) < 0);
    if (rest.length) setTimeout(() => openOcrPick(), 700);
    else { state.ocrBatch = null; setTimeout(() => toast('这批识别的账全部记完 ✓'), 700); }
  }
}

async function deleteRecord() {
  const id = state.form.editingId;
  if (id == null) return;
  if (!(await askConfirm('确定删除这条记录吗？'))) return;
  const rec = state.allRecords.find((r) => r.id === id);
  if (rec) {
    rec.deleted = true;
    rec.updatedAt = Date.now();
    persist();
  }
  sfx('delete');
  buzz([25, 40, 25]);
  resetForm();
  state.showForm = false;
  rebuildMirrors();
  reload();
  scheduleSync();
  toastUndo('已删除', '撤销', () => {
    const r = state.allRecords.find((x) => x.id === id);
    if (r) { r.deleted = false; r.updatedAt = Date.now(); }
  });
}

/* 主账本视图：凡能连到小账本的支出（标签或金额匹配），按"账本+天"合并成一行总和 */
function dayRowsHtml(list, ms, noteFirst) {
  let html = '';
  const mainView = state.ledgerId === 'main' && !ms;
  const agg = new Map();
  const linked = new Set();
  if (mainView) {
    for (const r of list) {
      if (r.mirror || r.type !== 'expense') continue;
      const lk = findLedgerLink(r);
      if (lk && lk.lid) {
        linked.add(r.id);
        const e = agg.get(lk.lid) || { cents: 0, n: 0 };
        e.cents += r.amount; e.n += 1; agg.set(lk.lid, e);
      }
    }
  }
  for (const r of list) {
    if (mainView && linked.has(r.id)) continue;
    const link = findLedgerLink(r);
    const isMirror = !!r.mirror;
    const picked = ms && state.selected.has(r.id);
    const nm = noteFirst ? (r.note || r.catName) : r.catName;
    const sub = noteFirst ? dayLabel(r.date) : (r.note ? r.note : '');
    html += `<div class="rrow${picked ? ' picked' : ''}${ms && isMirror ? ' mirror-row' : ''}" data-id="${esc(r.id)}" data-mirror="${isMirror ? '1' : ''}">
      ${ms ? `<span class="selbox">${picked ? '✓' : ''}</span>` : `<span class="rico">${esc(r.catIcon)}</span>`}
      <span class="rmid"><div class="rname">${esc(nm)}</div>
        ${sub ? `<div class="rnote">${esc(sub)}</div>` : ''}</span>
      <span class="ramt ${r.type}">${r.type === 'expense' ? '-' : '+'}¥${fmt(r.amount)}</span>
      ${!ms ? jlinkHtml(link) : ''}
    </div>`;
  }
  if (mainView) {
    for (const [lid, e] of agg) {
      const T = state.allLedgers.find((x) => x.id === lid && !x.deleted);
      if (!T) continue;
      html += `<div class="rrow" data-tripjump="${esc(lid)}" data-tripdate="${esc(list[0].date)}">
        <span class="rico">${esc(T.icon)}</span>
        <span class="rmid"><div class="rname">${esc(T.name)}</div>
          <div class="rnote">${e.n} 笔明细 ›</div></span>
        <span class="ramt expense">-¥${fmt(e.cents)}</span>
      </div>`;
    }
  }
  return html;
}

function bindTripJumps(view) {
  view.querySelectorAll('[data-tripjump]').forEach((el) => {
    el.onclick = () => { sfx('tap'); jumpToLedger(el.dataset.tripjump, el.dataset.tripdate); };
  });
}
