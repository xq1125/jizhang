'use strict';
/* 记账本前端 —— 离线优先：数据存本机 localStorage，联网时经 GitHub Gist 多设备同步 */

const $ = (s) => document.querySelector(s);
const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const PALETTE = ['#6C8CE0', '#E08A8F', '#7FBF9A', '#E8B36C', '#9B8FD6', '#6FB7D9',
  '#D68FB8', '#A3B56E', '#8C9AAE', '#E0A5A0', '#7DA6C9', '#B49AD6'];

function pad2(n) { return String(n).padStart(2, '0'); }
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function thisMonth() { return todayStr().slice(0, 7); }
function monthLabel(m) {
  const [y, mo] = m.split('-');
  return `${y}年${Number(mo)}月`;
}
function dayLabel(dateStr, withYear) {
  const d = new Date(dateStr + 'T00:00:00');
  return `${withYear ? d.getFullYear() + '年' : ''}${d.getMonth() + 1}月${d.getDate()}日 ${WEEK[d.getDay()]}`;
}
function fmt(cents) {
  return (cents / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function genId() {
  return settings.deviceId + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
}

/* ---------------- 本机存储（localStorage） ---------------- */
const LS_DATA = 'jizhang-data';
const LS_SET = 'jizhang-settings';
let settings = null;

function loadData() {
  try {
    const d = JSON.parse(localStorage.getItem(LS_DATA) || '{}');
    return {
      records: Array.isArray(d.records) ? d.records : [],
      categories: Array.isArray(d.categories) ? d.categories : [],
      ledgers: Array.isArray(d.ledgers) ? d.ledgers : [],
      people: Array.isArray(d.people) ? d.people : [],
      comments: Array.isArray(d.comments) ? d.comments : [],
      recurring: Array.isArray(d.recurring) ? d.recurring : [],
      profile: d.profile && typeof d.profile === 'object' ? d.profile : {},
    };
  } catch (e) { return { records: [], categories: [], ledgers: [], people: [], comments: [], recurring: [], profile: {} }; }
}
function persist() {
  try {
    localStorage.setItem(LS_DATA, JSON.stringify({
      records: state.allRecords, categories: state.allCategories,
      ledgers: state.allLedgers, people: state.allPeople, comments: state.allComments,
      recurring: state.allRecurring, profile: state.profile,
    }));
    return true;
  } catch (e) {
    toast('本机存储空间不足，请导出或清理数据', true);
    return false;
  }
}

function loadSettings() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(LS_SET) || '{}'); } catch (e) { /* ignore */ }
  s.token = s.token || '';
  s.gistId = s.gistId || '';
  s.deviceId = s.deviceId || ('dev-' + Math.random().toString(36).slice(2, 8));
  s.lastSync = s.lastSync || 0;
  s.lastError = s.lastError || '';
  s.mirror = !!s.mirror;
  s.sound = s.sound === undefined ? true : !!s.sound;
  s.vibrate = s.vibrate === undefined ? true : !!s.vibrate;
  s.friendGistId = s.friendGistId || '';
  s.friendName = s.friendName || '好友';
  s.friendAvatar = s.friendAvatar || '👫';
  s.backupGistId = s.backupGistId || '';
  s.lastBackupMonth = s.lastBackupMonth || '';
  s.backupAt = s.backupAt || 0;
  return s;
}
function saveSettings() { localStorage.setItem(LS_SET, JSON.stringify(settings)); }

/* ---------------- 状态 ---------------- */
const SEED_CATEGORIES = [
  ['餐饮', 'expense', '🍜'], ['交通', 'expense', '🚌'], ['购物', 'expense', '🛍️'],
  ['居住', 'expense', '🏠'], ['娱乐', 'expense', '🎮'], ['医疗', 'expense', '💊'],
  ['教育', 'expense', '📚'], ['人情', 'expense', '🎁'], ['数码', 'expense', '📱'],
  ['其他', 'expense', '📦'],
  ['工资', 'income', '💰'], ['奖金', 'income', '🧧'], ['兼职', 'income', '🛠️'],
  ['理财', 'income', '📈'], ['报销', 'income', '🧾'], ['其他', 'income', '💵'],
];

const state = {
  month: thisMonth(),
  tab: 'add',
  ledgerId: 'main',
  dayFilter: null,
  selDate: todayStr(),
  showForm: false,
  gameSel: null,
  statsMode: 'month',
  statsMonth: todayStr().slice(0, 7),
  statsYear: new Date().getFullYear(),
  period: 'm0',
  catFilter: null,
  search: '',
  searchAll: false,
  dayIdx: null,
  multiSel: false,
  selected: new Set(),
  allRecords: [],
  allCategories: [],
  allLedgers: [],
  allPeople: [],
  allComments: [],
  allRecurring: [],
  profile: {},
  records: [],
  categories: [],
  ledgers: [],
  stats: null,
  form: { type: 'expense', categoryId: null, amount: '', note: '', date: todayStr(), editingId: null },
};

function reload() {
  const d = loadData();
  state.allRecords = d.records;
  state.allCategories = d.categories;
  state.allLedgers = d.ledgers;
  state.allPeople = d.people;
  state.allComments = d.comments;
  state.allRecurring = d.recurring;
  state.profile = d.profile;
  state.ledgers = state.allLedgers.filter((L) => !L.deleted);
  if (state.ledgerId !== VIRTUAL_GAMES && state.ledgerId !== VIRTUAL_TRAVELS && state.ledgerId !== VIRTUAL_OFFLINE
    && state.ledgerId !== VIRTUAL_OTHERS
    && !state.ledgers.some((L) => L.id === state.ledgerId)) state.ledgerId = 'main';
  state.categories = state.allCategories.filter((c) => !c.deleted);
  state.dayIdx = buildLedgerDayIndex();
  const month = state.month, lid = state.ledgerId;
  if (lid === VIRTUAL_GAMES) {
    state.records = state.allRecords
      .filter((r) => !r.deleted && (r.ledgerId || 'main') === 'main' && r.catId === GAME_CAT_ID && r.type === 'expense')
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id.localeCompare(a.id)));
  } else if (lid.startsWith('grp-')) {
    const G = state.allLedgers.find((x) => x.id === lid && !x.deleted);
    let rs = [];
    if (G && G.kind === 'cat') {
      rs = state.allRecords.filter((r) => !r.deleted && !r.mirror && (r.ledgerId || 'main') === 'main' && r.catId === G.catId && r.type === 'expense');
    } else if (G) {
      for (const m of state.allLedgers) {
        if (!m.deleted && m.group === G.id) rs = rs.concat(recordsOfLedger(m));
      }
    }
    state.records = rs.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id.localeCompare(a.id)));
  } else if (lid === VIRTUAL_TRAVELS || lid === VIRTUAL_OFFLINE || lid === VIRTUAL_OTHERS) {
    const pred = lid === VIRTUAL_TRAVELS ? isTravel : (lid === VIRTUAL_OFFLINE ? isOffline : isOthers);
    const tids = new Set(state.allLedgers.filter((L) => !L.deleted && pred(L)).map((L) => L.id));
    state.records = state.allRecords
      .filter((r) => !r.deleted && tids.has(r.ledgerId || 'main'))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id.localeCompare(a.id)));
  } else {
    const curL = state.allLedgers.find((L) => L.id === lid) || { id: 'main' };
    const main = lid === 'main';
    state.records = recordsOfLedger(curL)
      .filter((r) => !main || r.date.startsWith(month))
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id.localeCompare(a.id)));
  }
  computeStats();
  render();
}

function computeStats() {
  const recs = state.records;
  let income = 0, expense = 0;
  const byCat = new Map(), daily = new Map(), byMonth = new Map();
  for (const r of recs) {
    if (r.type === 'income') income += r.amount; else expense += r.amount;
    const key = r.catId + r.type;
    const b = byCat.get(key) || { name: r.catName, icon: r.catIcon, type: r.type, amount: 0, count: 0 };
    b.amount += r.amount; b.count += 1; byCat.set(key, b);
    const d = daily.get(r.date) || { date: r.date, income: 0, expense: 0 };
    d[r.type] += r.amount; daily.set(r.date, d);
    const mk = r.date.slice(0, 7);
    const mm = byMonth.get(mk) || { month: mk, income: 0, expense: 0 };
    mm[r.type] += r.amount; byMonth.set(mk, mm);
  }
  state.stats = {
    income, expense, net: income - expense,
    byCategory: Array.from(byCat.values()).sort((a, b) => b.amount - a.amount),
    daily: Array.from(daily.values()).sort((a, b) => (a.date < b.date ? -1 : 1)),
    byMonth: Array.from(byMonth.values()).sort((a, b) => (a.month < b.month ? -1 : 1)),
  };
}

/* ---------------- toast ---------------- */
let toastTimer = null;
function hideToast() { const t = $('#toast'); if (t) t.hidden = true; }
function toast(msg, isErr = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast' + (isErr ? ' err' : '');
  t.hidden = false;
  if (isErr) sfx('error');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 2400);
}
/* 带"撤销"按钮的提示，停留 3 秒 */
function toastUndo(msg, label, fn, ms = 3000) {
  const t = $('#toast');
  t.textContent = '';
  const span = document.createElement('span');
  span.textContent = msg;
  const btn = document.createElement('button');
  btn.className = 'toast-act';
  btn.textContent = label;
  btn.onclick = () => {
    try { fn(); } catch (e) { toast('撤销失败：' + e.message, true); return; }
    sfx('undo');
    buzz([12, 20, 12]);
    hideToast();
  };
  t.appendChild(span);
  t.appendChild(btn);
  t.className = 'toast';
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, ms);
}

/* ---------------- 同步 ---------------- */
let syncing = false;
let syncTimer = null;
function scheduleSync() {
  if (!settings.token) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => doSync('auto'), 4000);
}
async function doSync(kind) {
  if (!settings.token) {
    if (kind === 'manual') toast('请先在“设置”里填写 GitHub Token', true);
    updateSyncChip();
    return;
  }
  if (syncing) return;
  syncing = true;
  updateSyncChip();
  try {
    const local = { records: state.allRecords, categories: state.allCategories, ledgers: state.allLedgers };
    const res = await JZ.syncNow(settings, local);
    settings.gistId = res.gistId;
    settings.lastSync = Date.now();
    settings.lastError = '';
    saveSettings();
    state.allRecords = res.records;
    state.allCategories = res.categories;
    state.allLedgers = res.ledgers || [];
    state.allPeople = res.people || [];
    state.allComments = res.comments || [];
    state.allRecurring = res.recurring || [];
    if (res.profile) state.profile = res.profile;
    persist();
    reload();
    if (kind === 'manual') { toast(res.created ? '已创建云端账本并同步 ✓' : '同步完成 ✓'); sfx('sync'); buzz(20); }
  } catch (e) {
    settings.lastError = e.message;
    saveSettings();
    toast('同步失败：' + e.message, true);
  } finally {
    syncing = false;
    updateSyncChip();
    if (state.tab === 'set') render();
  }
}
function updateSyncChip() {
  const chip = $('#sync-chip');
  if (!chip) return;
  let cls = 'off', text = '未配置';
  if (syncing) { cls = 'busy'; text = '同步中'; }
  else if (settings.token) {
    if (settings.lastError) { cls = 'err'; text = '同步失败'; }
    else if (settings.lastSync) { cls = 'ok'; text = '已同步'; }
    else { cls = 'warn'; text = '待同步'; }
  }
  chip.className = 'sync-chip ' + cls;
  chip.querySelector('b').textContent = text;
  chip.title = settings.token
    ? (settings.lastError ? '上次同步失败：' + settings.lastError
       : settings.lastSync ? '已同步 ' + new Date(settings.lastSync).toLocaleString('zh-CN') : '等待首次同步')
    : '未配置同步（数据只存在本机）';
}

/* ---------------- 音效与震动 ---------------- */
let audioCtx = null;
function sfx(name) {
  if (!settings || !settings.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime;
    const tone = (freq, start, dur, type, gain) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0, t + start);
      g.gain.linearRampToValueAtTime(gain || 0.1, t + start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + start + dur);
      o.connect(g).connect(audioCtx.destination);
      o.start(t + start);
      o.stop(t + start + dur + 0.05);
    };
    if (name === 'coin') {
      // 收银机：机械咔哒 + 双音高"叮~"金币声
      tone(950, 0, 0.03, 'square', 0.035);
      tone(1720, 0.03, 0.3, 'sine', 0.09);
      tone(2580, 0.03, 0.34, 'sine', 0.055);
    }
    else if (name === 'save') { tone(660, 0, 0.12); tone(880, 0.09, 0.2); }
    else if (name === 'undo') { tone(880, 0, 0.08, 'sine', 0.06); tone(520, 0.07, 0.12, 'sine', 0.06); }
    else if (name === 'key') { tone(1500, 0, 0.02, 'sine', 0.022); }
    else if (name === 'tap') { tone(1200, 0, 0.04, 'triangle', 0.045); }
    else if (name === 'delete') { tone(220, 0, 0.16, 'triangle', 0.09); tone(170, 0.08, 0.14, 'triangle', 0.07); }
    else if (name === 'error') { tone(170, 0, 0.22, 'sawtooth', 0.05); }
    else if (name === 'sync') { tone(523, 0, 0.1, 'sine', 0.07); tone(659, 0.08, 0.1, 'sine', 0.07); tone(784, 0.16, 0.18, 'sine', 0.08); }
  } catch (e) { /* ignore */ }
}
function buzz(pattern) {
  if (!settings || !settings.vibrate) return;
  try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* ignore */ }
}

/* ---------------- 数字滚动 ---------------- */
/* ---------------- 自定义弹窗（替代原生 confirm/prompt） ---------------- */
function dlgShell(msgHtml, withInput, defVal, maxLen) {
  return new Promise((resolve) => {
    const mask = document.createElement('div');
    mask.className = 'dlg-mask';
    const card = document.createElement('div');
    card.className = 'dlg-card';
    card.innerHTML = `<div class="dlg-msg">${msgHtml}</div>`
      + (withInput ? `<input class="dlg-input" maxlength="${maxLen || 30}" value="${esc(defVal || '')}">` : '')
      + `<div class="dlg-btns"><button class="dlg-cancel">取消</button><button class="dlg-ok">确定</button></div>`;
    mask.appendChild(card);
    document.body.appendChild(mask);
    requestAnimationFrame(() => mask.classList.add('show'));
    const done = (v) => {
      mask.classList.remove('show');
      setTimeout(() => mask.remove(), 200);
      resolve(v);
    };
    const inp = card.querySelector('.dlg-input');
    card.querySelector('.dlg-ok').onclick = () => { sfx('tap'); done(inp ? inp.value : true); };
    card.querySelector('.dlg-cancel').onclick = () => done(inp ? null : false);
    mask.onclick = (e) => { if (e.target === mask) done(inp ? null : false); };
    if (inp) {
      inp.focus();
      if (defVal) inp.select();
      inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); done(inp.value); } };
    }
  });
}
function askConfirm(msg) { return dlgShell(esc(msg), false); }
function askInput(title, def, maxLen) { return dlgShell(esc(title), true, def, maxLen); }

/* 全局轻震动：任何可交互元素按下都有触感反馈 */
function setupHaptics() {
  document.addEventListener('pointerdown', (e) => {
    if (!settings || !settings.vibrate) return;
    const t = e.target;
    if (t && t.closest && t.closest('button, a, .lchip, .cat, .rrow, .cal-cell, .sheet-item, .tab, .legend-item, .mp-item, .pchip, .seg-opt, .who-btn, input[type=range]')) {
      try { if (navigator.vibrate) navigator.vibrate(10); } catch (err) { /* ignore */ }
    }
  }, { passive: true });
}

/* 回到前台自动补同步 + 下拉刷新 + 点状态胶囊手动同步 */
function setupSyncGestures() {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && settings.token && !syncing) {
      scheduleSync();
    }
  });
  const chip = $('#sync-chip');
  if (chip) {
    chip.style.cursor = 'pointer';
    chip.onclick = () => { sfx('tap'); doSync('manual'); };
  }
  const bar = document.createElement('div');
  bar.className = 'pull-bar';
  bar.innerHTML = '<span class="pull-ico">⟳</span><span class="pull-txt">下拉同步</span>';
  document.body.appendChild(bar);
  let startY = -1; let dy = 0; let active = false;
  const top = () => window.scrollY || document.documentElement.scrollTop || 0;
  window.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1 && top() <= 2) { startY = e.touches[0].clientY; dy = 0; active = true; }
    else active = false;
  }, { passive: true });
  window.addEventListener('touchmove', (e) => {
    if (!active) return;
    dy = e.touches[0].clientY - startY;
    if (dy <= 0) { bar.classList.remove('show'); return; }
    const p = Math.min(1, dy / 60);
    bar.classList.add('show');
    bar.style.transform = `translateY(${Math.min(dy * 0.5, 44)}px)`;
    bar.querySelector('.pull-txt').textContent = dy > 60 ? '松开立即同步' : '下拉同步';
    bar.querySelector('.pull-ico').style.transform = `rotate(${p * 360}deg)`;
    if (dy > 60 && e.cancelable) e.preventDefault();
  }, { passive: false });
  const endPull = () => {
    if (!active) return;
    active = false;
    if (dy > 60) {
      bar.classList.add('loading');
      bar.querySelector('.pull-txt').textContent = '同步中…';
      doSync('manual').finally(() => {
        bar.classList.remove('show', 'loading');
        bar.style.transform = '';
      });
    } else {
      bar.classList.remove('show');
      bar.style.transform = '';
    }
    dy = 0;
  };
  window.addEventListener('touchend', endPull);
  window.addEventListener('touchcancel', endPull);
}

function setNum(el, cents) {
  const prev = el._val == null ? cents : el._val;
  el._val = cents;
  if (prev === cents) {
    el.textContent = (cents < 0 ? '-¥' : '¥') + fmt(Math.abs(cents));
    return;
  }
  const dur = 420;
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / dur);
    const eased = 1 - Math.pow(1 - p, 3);
    const v = prev + (cents - prev) * eased;
    el.textContent = (v < 0 ? '-¥' : '¥') + fmt(Math.abs(v));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
}

/* ---------------- 顶栏 + 结余卡 ---------------- */
/* 有日历视图的账本（主账本+真实小账本）才显示月份导航 */
function hasCalendarView() {
  const lid = state.ledgerId;
  if (lid === 'main') return true;
  if (lid === VIRTUAL_GAMES || lid === VIRTUAL_TRAVELS || lid === VIRTUAL_OFFLINE || lid === VIRTUAL_OTHERS) return false;
  if (lid.startsWith('grp-')) return false;
  return !!state.allLedgers.find((L) => L.id === lid && !L.deleted);
}

/* 启动加载动画：渲染完成即淡出，兜底 8 秒强制关 */
function hideSplash() {
  const sp = document.getElementById('splash');
  if (!sp || sp.classList.contains('gone')) return;
  sp.classList.add('gone');
  setTimeout(() => sp.remove(), 400);
}
setTimeout(hideSplash, 8000);

/* ---------------- 周期统计（结余卡切换） ---------------- */
const PERIODS = [['m0', '本月'], ['m1', '上月'], ['m2', '上上月'], ['y0', '今年'], ['y1', '去年']];
function periodRange(p) {
  const now = new Date();
  if (p === 'y0') return [`${now.getFullYear()}-01-01`, `${now.getFullYear()}-12-31`];
  if (p === 'y1') return [`${now.getFullYear() - 1}-01-01`, `${now.getFullYear() - 1}-12-31`];
  const d = new Date(now.getFullYear(), now.getMonth() - Number(p.slice(1)), 1);
  const y = d.getFullYear(); const m = d.getMonth() + 1;
  const last = new Date(y, m, 0).getDate();
  return [`${y}-${pad2(m)}-01`, `${y}-${pad2(m)}-${pad2(last)}`];
}
function periodStats(p) {
  const [from, to] = periodRange(p);
  let exp = 0; let inc = 0;
  for (const r of state.allRecords) {
    if (r.deleted || r.mirror || (r.ledgerId || 'main') !== 'main') continue;
    if (r.date < from || r.date > to) continue;
    if (r.type === 'expense') exp += r.amount; else inc += r.amount;
  }
  return { expense: exp, income: inc, net: inc - exp };
}
function statsForRange(from, to) {
  const rs = state.allRecords.filter((r) => !r.deleted && !r.mirror && (r.ledgerId || 'main') === 'main' && r.date >= from && r.date <= to);
  let expense = 0; let income = 0;
  const byCat = new Map(); const byMonth = new Map(); const byDay = new Map();
  for (const r of rs) {
    if (r.type === 'expense') expense += r.amount; else income += r.amount;
    const ck = r.catId + '|' + r.type;
    const c = byCat.get(ck) || { id: r.catId, name: r.catName, icon: r.catIcon, type: r.type, amount: 0, count: 0 };
    c.amount += r.amount; c.count += 1; byCat.set(ck, c);
    const mk = r.date.slice(0, 7);
    const mm = byMonth.get(mk) || { month: mk, expense: 0, income: 0 };
    if (r.type === 'expense') mm.expense += r.amount; else mm.income += r.amount;
    byMonth.set(mk, mm);
    const dd = byDay.get(r.date) || { date: r.date, expense: 0, income: 0 };
    if (r.type === 'expense') dd.expense += r.amount; else dd.income += r.amount;
    byDay.set(r.date, dd);
  }
  return {
    expense, income, net: income - expense, count: rs.length,
    byCategory: Array.from(byCat.values()).sort((a, b) => b.amount - a.amount),
    byMonth: Array.from(byMonth.values()).sort((a, b) => (a.month < b.month ? -1 : 1)),
    daily: Array.from(byDay.values()).sort((a, b) => (a.date < b.date ? -1 : 1)),
    topDay: Array.from(byDay.values()).sort((a, b) => b.expense - a.expense)[0] || null,
  };
}

/* 统计页范围：月模式取顶部所选月份，年模式取该月所在年份 */
function statsPeriodRange() {
  if (state.statsMode === 'year') return [`${state.month.slice(0, 4)}-01-01`, `${state.month.slice(0, 4)}-12-31`];
  const y = Number(state.month.slice(0, 4));
  const m = Number(state.month.slice(5, 7));
  const last = new Date(y, m, 0).getDate();
  return [`${state.month}-01`, `${state.month}-${pad2(last)}`];
}
function pickMonthYear(initY, initM, cb) {
  const ms = monthList();
  let minY = 2024; let maxY = new Date().getFullYear();
  if (ms.length) { minY = Number(ms[0].slice(0, 4)); maxY = Math.max(maxY, Number(ms[ms.length - 1].slice(0, 4))); }
  let selY = initY; let selM = initM;
  const mask = document.createElement('div');
  mask.className = 'sheet-mask';
  const sheet = document.createElement('div');
  sheet.className = 'sheet';
  mask.appendChild(sheet);
  document.body.appendChild(mask);
  requestAnimationFrame(() => mask.classList.add('show'));
  const close = () => { mask.classList.remove('show'); setTimeout(() => mask.remove(), 200); };
  mask.onclick = (e) => { if (e.target === mask) close(); };
  const draw = () => {
    let yh = '';
    for (let y = minY; y <= maxY; y++) yh += `<div class="mp-item${y === selY ? ' on' : ''}" data-y="${y}">${y}年</div>`;
    let mh = '';
    for (let m = 1; m <= 12; m++) mh += `<div class="mp-item${m === selM ? ' on' : ''}" data-m="${m}">${m}月</div>`;
    sheet.innerHTML = `<div class="sheet-title">选择年月</div>
      <div class="mp-body"><div class="mp-col">${yh}</div><div class="mp-col">${mh}</div></div>
      <div class="sheet-foot"><button class="mini" id="mp-cancel">取消</button>
      <button class="sheet-ok" id="mp-ok">跳到 ${selY}年${selM}月</button></div>`;
    sheet.querySelectorAll('[data-y]').forEach((el) => { el.onclick = () => { selY = Number(el.dataset.y); sfx('tap'); draw(); }; });
    sheet.querySelectorAll('[data-m]').forEach((el) => { el.onclick = () => { selM = Number(el.dataset.m); sfx('tap'); draw(); }; });
    sheet.querySelector('#mp-cancel').onclick = close;
    sheet.querySelector('#mp-ok').onclick = () => { close(); sfx('tap'); buzz(10); cb(selY, selM); };
    const on = sheet.querySelector('.mp-item.on');
    if (on) on.scrollIntoView({ block: 'center' });
  };
  draw();
}
function pickYear(initY, cb) {
  const ms = monthList();
  let minY = 2024; let maxY = new Date().getFullYear();
  if (ms.length) { minY = Number(ms[0].slice(0, 4)); maxY = Math.max(maxY, Number(ms[ms.length - 1].slice(0, 4))); }
  const opts = [];
  for (let y = minY; y <= maxY; y++) opts.push({ id: String(y), label: `${y}年` });
  openSheet('选择年份', opts, String(initY), (id) => { sfx('tap'); cb(Number(id)); });
}

function renderHeader() {
  const main = state.ledgerId === 'main';
  const virtual = state.ledgerId === VIRTUAL_GAMES;
  const cal = hasCalendarView();
  $('#month-label').textContent = cal ? monthLabel(state.month) + ' ▾' : '全部时间';
  $('#month-label').style.cursor = cal ? 'pointer' : 'default';
  $('#prev-month').style.display = cal ? '' : 'none';
  $('#next-month').style.display = cal ? '' : 'none';
  $('#this-month').style.display = cal ? '' : 'none';
  const grpH = asGroup(state.ledgerId);
  const builtinH = BUILTIN_GROUPS.some((b) => b.id === state.ledgerId);
  const statsView = main && state.tab === 'stats';
  let pFrom = ''; let pTo = '';
  if (statsView) {
    [pFrom, pTo] = statsPeriodRange();
    $('.hero-k').textContent = state.statsMode === 'year' ? `${state.month.slice(0, 4)}年支出` : `${Number(state.month.slice(5, 7))}月支出`;
  } else {
    $('.hero-k').textContent = main ? '本月支出'
      : (grpH ? grpH.name + '总支出'
        : (builtinH ? groupMeta(state.ledgerId).name + '总支出' : '总支出'));
  }
  const s = statsView ? statsForRange(pFrom, pTo) : state.stats;
  setNum($('#sum-expense'), s.expense);
  setNum($('#sum-income'), s.income);
  const net = $('#sum-net');
  setNum(net, s.net);
  net.classList.toggle('neg', s.net < 0);
  updateSyncChip();
  const hw = $('#hero-who');
  if (hw) {
    if (state.tab === 'add' && hasCalendarView()) {
      hw.innerHTML = `<button class="fab-hero" id="hero-add">＋</button><div class="fab-lbl">记一笔</div>`;
      hw.hidden = false;
      hw.onclick = null;
      hw.querySelector('#hero-add').onclick = () => { sfx('tap'); buzz(12); openForm(null); };
    } else if (statsView) {
      hw.innerHTML = `<div class="seg-toggle ${state.statsMode === 'year' ? 'right' : ''}" id="hp-seg">
        <span class="seg-knob"></span>
        <button class="seg-opt ${state.statsMode === 'month' ? 'on' : ''}" data-smode="month">月份</button>
        <button class="seg-opt ${state.statsMode === 'year' ? 'on' : ''}" data-smode="year">年份</button>
      </div>`;
      hw.hidden = false;
      hw.querySelectorAll('[data-smode]').forEach((b) => {
        b.onclick = () => {
          if (state.statsMode === b.dataset.smode) return;
          state.statsMode = b.dataset.smode;
          sfx('tap');
          buzz(8);
          const seg = hw.querySelector('#hp-seg');
          seg.classList.toggle('right', state.statsMode === 'year');
          setTimeout(() => render(), 240);
        };
      });
    } else {
      const curL = state.allLedgers.find((L) => L.id === state.ledgerId && !L.deleted);
      const isSub = curL && curL.id !== 'main';
      const ids = isSub ? ledgerWhoIds(curL) : [];
      if (isSub) {
      hw.innerHTML = ids.map((id) => { const p = personById(id); return `<span class="hw-item"><span class="avatar" title="${esc(p.name)}">${avatarInner(p)}</span><span class="hw-name">${esc(p.name)}</span></span>`; }).join('')
        + `<span class="hw-ledger">${esc(curL.icon)} ${esc(curL.name)}</span>`;
      hw.onclick = () => openWhoSheet(curL);
      hw.hidden = false;
    } else {
      hw.hidden = true;
      hw.innerHTML = '';
    }
    }
  }
}

/* ---------------- 自定义分类（账本式/账条式） ---------------- */
const BUILTIN_GROUPS = [
  { id: 'virtual-travels', name: '旅游', icon: '🧳' },
  { id: 'virtual-offline', name: '线下', icon: '🌟' },
  { id: 'virtual-others', name: '其他', icon: '📁' },
  { id: 'virtual-games', name: '游戏', icon: '🎮' },
];
function groupMeta(vid) {
  const m = state.allLedgers.find((x) => x.id === vid && !x.deleted);
  if (m) return { name: m.name, icon: m.icon };
  return BUILTIN_GROUPS.find((b) => b.id === vid) || { name: vid, icon: '🗂️' };
}
function ensureBuiltinMeta() {
  let dirty = false;
  BUILTIN_GROUPS.forEach((b, i) => {
    if (!state.allLedgers.some((x) => x.id === b.id)) {
      state.allLedgers.push({ id: b.id, name: b.name, icon: b.icon, builtin: true, ord: i,
        updatedAt: Date.now(), createdAt: Date.now(), deleted: false });
      dirty = true;
    }
  });
  if (dirty) persist();
}
function customGroups() {
  return state.allLedgers.filter((L) => !L.deleted && L.id.startsWith('grp-'));
}
function asGroup(lid) {
  return lid && lid.startsWith('grp-') ? state.allLedgers.find((L) => L.id === lid && !L.deleted) : null;
}
function addNewGroup() {
  openSheet('＋ 新分类 · 选一种', [
    { id: 'ledger', label: '📒 账本式（像旅游：里面放小账本）' },
    { id: 'cat', label: '📄 账条式（像游戏：汇总主账本某分类）' },
  ], '', async (kind) => {
    const name = await askInput('分类名称（如：宠物、学习）：', '', 12);
    if (!name || !name.trim()) return;
    const icon = ((await askInput('图标（表情，可留空）：', '🗂️', 8)) || '🗂️').trim() || '🗂️';
    const G = { id: 'grp-' + genId(), name: name.trim().slice(0, 10), icon: icon.slice(0, 8),
      kind, updatedAt: Date.now(), createdAt: Date.now(), deleted: false,
      ord: Math.max(0, ...state.allLedgers.filter((x) => !x.deleted && (x.builtin || x.id.startsWith('grp-'))).map((x) => x.ord ?? 0)) + 1 };
    const finish = () => {
      state.allLedgers.push(G);
      if (!persist()) return;
      navLedger(G.id);
      scheduleSync();
      sfx('coin');
      toast(`已创建分类「${G.name}」`);
    };
    if (kind === 'cat') {
      const opts = state.categories.filter((c) => c.type === 'expense')
        .map((c) => ({ id: c.id, label: c.icon + ' ' + c.name }));
      openSheet('汇总主账本的哪个分类？', opts, '', (cid) => { G.catId = cid; finish(); });
    } else {
      finish();
    }
  });
}
async function deleteGroup(id) {
  const G = state.allLedgers.find((L) => L.id === id && !L.deleted);
  if (!G) return;
  if (!(await askConfirm(`删除分类「${G.name}」？里面的小账本会变成独立账本显示，记录不会删。`))) return;
  G.deleted = true;
  G.updatedAt = Date.now();
  const gkey = groupKeyFor(id);
  for (const L of state.allLedgers) {
    if (L.group === gkey || L.group === G.id) { delete L.group; L.updatedAt = Date.now(); }
  }
  if (state.ledgerId === id) state.ledgerId = 'main';
  persist();
  reload();
  scheduleSync();
  toast('已删除分类');
}

function groupKeyFor(lid) {
  if (lid === VIRTUAL_TRAVELS) return 'travel';
  if (lid === VIRTUAL_OFFLINE) return 'offline';
  if (lid === VIRTUAL_OTHERS) return 'others';
  return lid;
}
async function addLedgerToGroup(group) {
  const name = await askInput('新账本名称（如：国庆旅行、装修）：', '', 14);
  if (!name || !name.trim()) return;
  const icon = ((await askInput('选一个图标（表情，可留空）：', '🗂️', 8)) || '🗂️').trim() || '🗂️';
  const L = { id: genId(), name: name.trim().slice(0, 12), icon: icon.slice(0, 8),
    updatedAt: Date.now(), createdAt: Date.now(), deleted: false, group: groupKeyFor(group) };
  const who = await askInput('和谁一起？（可留空）', '', 20);
  if (who && who.trim()) L.who = who.trim().slice(0, 20);
  state.allLedgers.push(L);
  if (!persist()) return;
  navLedger(L.id);
  scheduleSync();
  sfx('coin');
  toast(`已创建账本「${L.name}」`);
}

/* ---------------- 分组虚拟账本（旅游/线下） ---------------- */
const VIRTUAL_TRAVELS = 'virtual-travels';
const VIRTUAL_OFFLINE = 'virtual-offline';
const VIRTUAL_OTHERS = 'virtual-others';
const TRAVEL_IDS = ['imp-jp', 'imp-jd', 'imp-whqd', 'imp-cs', 'imp-xn', 'imp-ly', 'imp-cx'];
const OFFLINE_IDS = ['imp-xq66', 'imp-xq1121'];
const OTHERS_IDS = ['imp-bday'];
function isTravel(L) { return L.group === 'travel'; }
function isOffline(L) { return L.group === 'offline'; }
function isOthers(L) { return L.group === 'others'; }
/* 账本的记录集合：主账本=所有主账本记录(含带标签的)；小账本=自有记录+主账本里打本账本标签的记录 */
function recordsOfLedger(L) {
  if (!L) return [];
  if (L.id === 'main') {
    return state.allRecords.filter((r) => !r.deleted && !r.mirror && (r.ledgerId || 'main') === 'main');
  }
  return state.allRecords.filter((r) => !r.deleted && !r.mirror
    && ((r.ledgerId || 'main') === L.id || ((r.ledgerId || 'main') === 'main' && r.tripId === L.id)));
}

function ledgerGroups(pred) {
  const out = [];
  for (const L of state.allLedgers) {
    if (L.deleted || !pred(L)) continue;
    let cents = 0, n = 0;
    for (const r of recordsOfLedger(L)) {
      n += 1;
      if (r.type === 'expense') cents += r.amount;
    }
    out.push({ L, cents, n });
  }
  return out.sort((a, b) => ((b.L.createdAt || b.L.updatedAt || 0) - (a.L.createdAt || a.L.updatedAt || 0)));
}
function travelGroups() { return ledgerGroups(isTravel); }
function offlineGroups() { return ledgerGroups(isOffline); }
function othersGroups() { return ledgerGroups(isOthers); }
function groupCardHtml(x) {
  const whoNames = ledgerWhoIds(x.L).map((id) => { const p = personById(id); return p ? p.name : ''; }).filter(Boolean).join('、');
  return `<div class="rrow" data-gledger="${esc(x.L.id)}">
    <span class="rico">${esc(x.L.icon)}</span>
    <span class="rmid"><div class="rname">${esc(x.L.name)}</div>
      <div class="rnote">${x.n} 笔${whoNames ? ' · 👥 ' + esc(whoNames) : ''}</div></span>
    <button class="who-btn" data-who-for="${esc(x.L.id)}" title="同行人">${whoNames ? '✏️' : '👥+'}</button>
    <button class="row-del" data-gdel="${esc(x.L.id)}" title="删除账本">✕</button>
    <span class="ramt expense">¥${fmt(x.cents)}</span>
  </div>`;
}
function bindGroupCardDelete(view) {
  view.querySelectorAll('[data-gledger]').forEach((el) => {
    attachLongPress(el, () => {
      view.querySelectorAll('.rrow.del-armed').forEach((x) => x.classList.remove('del-armed'));
      el.classList.add('del-armed');
      buzz(15);
      sfx('tap');
    });
  });
  view.querySelectorAll('[data-gdel]').forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); deleteLedger(b.dataset.gdel); };
  });
}
function bindWhoButtons(view) {
  view.querySelectorAll('[data-who-for]').forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      const L = state.allLedgers.find((x) => x.id === b.dataset.whoFor && !x.deleted);
      if (L) openWhoSheet(L);
    };
  });
}
function virtualIds(L) {
  return isTravel(L) ? VIRTUAL_TRAVELS : (isOffline(L) ? VIRTUAL_OFFLINE
    : (isOthers(L) ? VIRTUAL_OTHERS : (L.group && L.group.startsWith('grp-') ? L.group : null)));
}
function groupTitle(lid) {
  const G = asGroup(lid);
  if (G) return G.kind === 'cat' ? `${G.name}账条 · 主账本该分类的全部支出` : `${G.name}账本 · 点进去看细账`;
  const nm = groupMeta(lid).name;
  return lid === VIRTUAL_TRAVELS ? `${nm}账本 · 点目的地看细账`
    : lid === VIRTUAL_OFFLINE ? `${nm}活动账本 · 点活动看细账`
    : `${nm}账本 · 点进去看细账`;
}
function groupsOf(lid) {
  const G = asGroup(lid);
  if (G) return ledgerGroups((L) => !L.id.startsWith('grp-') && L.group === G.id);
  return lid === VIRTUAL_TRAVELS ? travelGroups() : lid === VIRTUAL_OFFLINE ? offlineGroups() : othersGroups();
}

/* ---------------- 同伴系统 ---------------- */
const PEOPLE_SEED = [['p-1', '韩佳韵', '🌸'], ['p-2', '董杰琳', '🍀'], ['p-3', 'gyff', '✨'],
  ['p-4', 'ycx', '🎈'], ['p-5', '爸爸', '🐻'], ['p-6', '妈妈', '🌷']];
const AVATAR_EMOJIS = ['🌸', '🍀', '✨', '🎈', '🐻', '🌷', '🦄', '🐱', '🐶', '⭐', '🌙', '🍒', '🐰', '🐼'];
function personById(id) {
  return state.allPeople.find((p) => p.id === id && !p.deleted) || null;
}
function avatarInner(p) {
  if (!p) return '👤';
  if (p.avatar && p.avatar.indexOf('data:') === 0) return `<img src="${p.avatar}" alt="">`;
  return esc(p.avatar || '👤');
}
function ledgerWhoIds(L) {
  if (L.whoIds && L.whoIds.length) return L.whoIds.filter((id) => personById(id));
  if (L.who) {
    const ids = [];
    for (const n of L.who.split(/[、,，\s]+/)) {
      const p = state.allPeople.find((x) => !x.deleted && x.name === n);
      if (p) ids.push(p.id);
    }
    return ids;
  }
  return [];
}

function openWhoSheet(L) {
  const sel = new Set(ledgerWhoIds(L));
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
    let html = `<div class="sheet-title">👥 ${esc(L.name)} 的同行人</div><div class="sheet-list">`;
    for (const p of state.allPeople.filter((x) => !x.deleted)) {
      html += `<div class="sheet-item${sel.has(p.id) ? ' on' : ''}" data-pid="${esc(p.id)}">
        <span class="si-label"><span class="avatar sm">${avatarInner(p)}</span> ${esc(p.name)}</span>
        <span class="si-radio${sel.has(p.id) ? ' checked' : ''}"></span></div>`;
    }
    html += `</div><div class="sheet-foot">
      <button class="mini" id="who-add">＋ 新建同伴</button>
      <button class="mini" id="who-clear">清空</button>
      <button class="sheet-ok" id="who-ok">完成</button></div>`;
    sheet.innerHTML = html;
    sheet.querySelectorAll('[data-pid]').forEach((el) => {
      el.onclick = () => {
        const id = el.dataset.pid;
        if (sel.has(id)) sel.delete(id); else sel.add(id);
        sfx('tap');
        draw();
      };
    });
    sheet.querySelector('#who-add').onclick = () => addPerson().then((p) => { if (p) { sel.add(p.id); draw(); } });
    sheet.querySelector('#who-clear').onclick = () => { sel.clear(); draw(); };
    sheet.querySelector('#who-ok').onclick = () => {
      L.whoIds = Array.from(sel);
      delete L.who;
      L.updatedAt = Date.now();
      persist();
      reload();
      scheduleSync();
      sfx('tap');
      close();
    };
  };
  draw();
}

async function addPerson() {
  const name = await askInput('同伴名字：', '', 12);
  if (!name || !name.trim()) return null;
  return new Promise((resolve) => {
    const opts = AVATAR_EMOJIS.map((e) => ({ id: e, label: e + '　用这个表情' })).concat([{ id: '__img', label: '📷 上传照片' }]);
    openSheet('给 ' + name.trim() + ' 选个头像', opts, '', (pick) => {
      const p = { id: genId(), name: name.trim().slice(0, 12), updatedAt: Date.now(), deleted: false };
      const finish = () => {
        p.avatar = p.avatar || '👤';
        state.allPeople.push(p);
        persist();
        scheduleSync();
        toast(`已添加同伴「${p.name}」`);
        resolve(p);
      };
      if (pick === '__img') {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'image/*';
        inp.onchange = () => {
          const file = inp.files && inp.files[0];
          if (!file) { finish(); return; }
          const img = new Image();
          img.onload = () => {
            const S = 96;
            const c = document.createElement('canvas');
            c.width = S; c.height = S;
            const cx = c.getContext('2d');
            const side = Math.min(img.width, img.height);
            cx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, S, S);
            try { p.avatar = c.toDataURL('image/jpeg', 0.75); } catch (e) { p.avatar = '📷'; }
            URL.revokeObjectURL(img.src);
            finish();
          };
          img.onerror = () => { p.avatar = '📷'; finish(); };
          img.src = URL.createObjectURL(file);
        };
        inp.style.position = 'fixed';
        inp.style.left = '-9999px';
        document.body.appendChild(inp);
        inp.click();
        inp.oncancelled = () => setTimeout(() => inp.remove(), 500);
      } else {
        p.avatar = pick || '👤';
        finish();
      }
    });
  });
}

async function editPerson(id) {
  const p = personById(id);
  if (!p) return;
  const name = await askInput('同伴名字：', p.name, 12);
  if (name !== null && name.trim()) {
    p.name = name.trim().slice(0, 12);
    p.updatedAt = Date.now();
    persist();
    reload();
    scheduleSync();
  }
  const opts = AVATAR_EMOJIS.map((e) => ({ id: e, label: e + '　用这个表情' })).concat([{ id: '__img', label: '📷 上传照片' }]);
  openSheet('换头像', opts, '', (pick) => {
    const done = () => { p.updatedAt = Date.now(); persist(); reload(); scheduleSync(); };
    if (pick === '__img') {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*';
      inp.onchange = () => {
        const file = inp.files && inp.files[0];
        if (!file) { done(); return; }
        const img = new Image();
        img.onload = () => {
          const S = 96;
          const c = document.createElement('canvas');
          c.width = S; c.height = S;
          const cx = c.getContext('2d');
          const side = Math.min(img.width, img.height);
          cx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, S, S);
          try { p.avatar = c.toDataURL('image/jpeg', 0.75); } catch (e) { /* keep old */ }
          URL.revokeObjectURL(img.src);
          done();
        };
        img.onerror = done;
        img.src = URL.createObjectURL(file);
      };
      inp.style.position = 'fixed';
      inp.style.left = '-9999px';
      document.body.appendChild(inp);
      inp.click();
      inp.oncancelled = () => setTimeout(() => inp.remove(), 500);
    } else if (pick) {
      p.avatar = pick;
      done();
    }
  });
}

async function deletePerson(id) {
  const p = personById(id);
  if (!p) return;
  if (!(await askConfirm(`删除同伴「${p.name}」？各账本的同行人里也会移除。`))) return;
  p.deleted = true;
  p.updatedAt = Date.now();
  for (const L of state.allLedgers) {
    if (L.whoIds && L.whoIds.includes(id)) {
      L.whoIds = L.whoIds.filter((x) => x !== id);
      L.updatedAt = Date.now();
    }
  }
  persist();
  reload();
  scheduleSync();
  toast('已删除同伴');
}

/* ---------------- 游戏虚拟账本 ---------------- */
const VIRTUAL_GAMES = 'virtual-games';
const GAME_CAT_ID = 'imp-cat-游戏';
const GAMES = ['王者荣耀', '蛋仔派对', '桃源深处有人家', '宝可梦', '原神', '星穹铁道', '鸣潮',
  '第五人格', '光遇', '金铲铲', '和平精英', '我的世界', '明日方舟', '阴阳师', '永劫无间', '三角洲'];
function gameOf(r) {
  const n = r.note || '';
  for (const g of GAMES) { if (n.includes(g)) return g; }
  return '未标注';
}
function gameGroups() {
  const m = new Map();
  for (const r of state.records) {
    const g = gameOf(r);
    const e = m.get(g) || { name: g, amount: 0, count: 0 };
    e.amount += r.amount; e.count += 1; m.set(g, e);
  }
  return Array.from(m.values()).sort((a, b) => b.amount - a.amount);
}
function gameCardHtml(g) {
  return `<div class="rrow" data-game="${esc(g.name)}">
    <span class="rico">🎮</span>
    <span class="rmid"><div class="rname">${esc(g.name)}</div><div class="rnote">${g.count} 笔</div></span>
    <span class="ramt expense">¥${fmt(g.amount)}</span>
  </div>`;
}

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
    const rows = dayRowsHtml(state.records.slice(0, 50), false);
    view.innerHTML = `
      <div class="card">
        <div class="chart-title">${esc(grpNow.name)}账条 · 主账本「${esc(catName)}」全部支出</div>
        <button class="btn-primary" id="btn-day-add" style="margin:2px 0 12px">✏️ 记一笔（自动归入该分类）</button>
        ${rows || '<div class="dp-empty">还没有这个分类的支出</div>'}
      </div>`;
    view.querySelector('#btn-day-add').onclick = () => openForm(null);
    view.querySelectorAll('.rrow').forEach((el) => {
      if (el.dataset.tripjump) return;
      el.onclick = () => {
        if (lpFired) { lpFired = false; return; }
        const r = state.records.find((x) => x.id === el.dataset.id);
        if (r) openForm(r);
      };
    });
    bindTripJumps(view);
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
    state.form = { type: 'expense', categoryId: null, amount: '', note: '', date: state.selDate, editingId: null, game: '', link: '', linkable: state.ledgerId === 'main' };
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
    b.onclick = () => { f.type = b.dataset.type; f.categoryId = null; render(); };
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
function dayRowsHtml(list, ms) {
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
    html += `<div class="rrow${picked ? ' picked' : ''}${ms && isMirror ? ' mirror-row' : ''}" data-id="${esc(r.id)}" data-mirror="${isMirror ? '1' : ''}">
      ${ms ? `<span class="selbox">${picked ? '✓' : ''}</span>` : `<span class="rico">${esc(r.catIcon)}</span>`}
      <span class="rmid"><div class="rname">${esc(r.catName)}</div>
        ${r.note ? `<div class="rnote">${esc(r.note)}</div>` : ''}</span>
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

/* ---------------- 明细 ---------------- */
let moveState = { date: '', ledger: '' };

function moveBarHtml() {
  const cur = moveState.ledger ? state.ledgers.find((L) => L.id === moveState.ledger) : null;
  const ledgerLabel = cur ? `${cur.icon} ${cur.name}` : '账本不变';
  return `<div class="move-bar">
    <span class="mb-count">已选 ${state.selected.size} 条</span>
    <input type="date" id="mb-date" value="${esc(moveState.date)}" title="新日期，不填则不改">
    <button class="mb-btn" id="mb-ledger">${esc(ledgerLabel)} ▾</button>
    <button id="mb-go">移动</button>
    <button id="mb-del" class="mb-del">删除</button>
  </div>`;
}

function applyMove() {
  const nd = moveState.date;
  const nl = moveState.ledger;
  if (!nd && !nl) { toast('先选个新日期或目标账本', true); return; }
  if (!state.selected.size) { toast('先勾选要移动的记录', true); return; }
  const now = Date.now();
  const snaps = [];
  const T = nl ? state.allLedgers.find((x) => x.id === nl) : null;
  for (const id of state.selected) {
    const r = state.allRecords.find((x) => x.id === id);
    if (!r || r.deleted || r.mirror) continue;
    snaps.push({ id: r.id, date: r.date, ledgerId: r.ledgerId || 'main', tripId: r.tripId || null });
    if (nd) r.date = nd;
    if (nl) {
      if (nl === 'main') { r.ledgerId = 'main'; delete r.tripId; }
      else { r.ledgerId = 'main'; r.tripId = nl; }
    }
    r.updatedAt = now;
  }
  persist();
  rebuildMirrors();
  state.multiSel = false;
  state.selected.clear();
  moveState = { date: '', ledger: '' };
  reload();
  scheduleSync();
  sfx('coin');
  buzz([15, 30, 25]);
  toastUndo(`已移动 ${snaps.length} 条`, '撤销', () => {
    const t = Date.now();
    for (const sp of snaps) {
      const r = state.allRecords.find((x) => x.id === sp.id);
      if (r) {
        r.date = sp.date; r.ledgerId = sp.ledgerId;
        if (sp.tripId) r.tripId = sp.tripId; else delete r.tripId;
        r.updatedAt = t;
      }
    }
    persist();
    rebuildMirrors();
    reload();
    scheduleSync();
  });
}

async function applyBatchDelete() {
  if (!state.selected.size) { toast('先勾选要删除的记录', true); return; }
  const targets = [];
  for (const id of state.selected) {
    const r = state.allRecords.find((x) => x.id === id);
    if (r && !r.deleted && !r.mirror) targets.push(r);
  }
  if (!targets.length) return;
  if (!(await askConfirm(`确定删除选中的 ${targets.length} 条记录？`))) return;
  if (targets.length > 5 && !(await askConfirm(`再次确认：真的要删除这 ${targets.length} 条记录吗？\n（删除后 3 秒内还可撤销）`))) return;
  const now = Date.now();
  targets.forEach((r) => { r.deleted = true; r.updatedAt = now; });
  persist();
  rebuildMirrors();
  state.multiSel = false;
  state.selected.clear();
  moveState = { date: '', ledger: '' };
  reload();
  scheduleSync();
  sfx('delete');
  buzz([25, 40, 25]);
  toastUndo(`已删除 ${targets.length} 条`, '撤销', () => {
    const t = Date.now();
    targets.forEach((r) => { r.deleted = false; r.updatedAt = t; });
    persist();
    rebuildMirrors();
    reload();
    scheduleSync();
  });
}

function bindListExtras(view) {
  const back = view.querySelector('#lt-back');
  if (back) back.onclick = () => { sfx('tap'); state.tab = 'stats'; render(); };
  const sb = view.querySelector('#lt-search');
  if (sb) {
    sb.onkeydown = (e) => { if (e.key === 'Enter') { state.search = sb.value; render(); } };
    sb.onblur = () => { if (state.search !== sb.value) { state.search = sb.value; render(); } };
  }
  const cc = view.querySelector('#clear-cat');
  if (cc) cc.onclick = () => { state.catFilter = null; render(); };
  const cs = view.querySelector('#clear-search');
  if (cs) cs.onclick = () => { state.search = ''; render(); };
  const sc = view.querySelector('#lt-scope');
  if (sc) sc.onclick = () => { state.searchAll = !state.searchAll; sfx('tap'); render(); };
}

function renderList() {
  const view = $('#view');
  const grpNow = asGroup(state.ledgerId);
  let recs = state.records;
  let filterBar = '';
  if ((grpNow && grpNow.kind !== 'cat') || state.ledgerId === VIRTUAL_TRAVELS || state.ledgerId === VIRTUAL_OFFLINE || state.ledgerId === VIRTUAL_OTHERS) {
    const ts = groupsOf(state.ledgerId);
    view.innerHTML = `<div class="card list-card">${ts.map(groupCardHtml).join('') || '<div class="dp-empty">还没有相关账本</div>'}<button class="mini" id="btn-group-add" style="margin:10px 0 4px">＋ 新增小账本</button></div>`;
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
  if (state.ledgerId === VIRTUAL_GAMES && !state.gameSel) {
    const gs = gameGroups();
    view.innerHTML = `<div class="card list-card">${gs.map(gameCardHtml).join('') || '<div class="dp-empty">还没有游戏开销</div>'}</div>`;
    view.querySelectorAll('[data-game]').forEach((el) => {
      el.onclick = () => { sfx('tap'); navLedger(VIRTUAL_GAMES, el.dataset.game); };
    });
    return;
  }
  if (state.ledgerId === VIRTUAL_GAMES) {
    recs = recs.filter((r) => gameOf(r) === state.gameSel);
    filterBar = `<div class="day-filter"><span>🎮 ${esc(state.gameSel)}</span><button id="game-back">全部游戏 ✕</button></div>`;
  } else if (state.dayFilter) {
    recs = recs.filter((r) => r.date === state.dayFilter);
    filterBar = `<div class="day-filter"><span>📅 ${dayLabel(state.dayFilter)}</span>
      <button id="clear-day">看全月 ✕</button></div>`;
  }
  if (state.catFilter) {
    const c = state.allCategories.find((x) => x.id === state.catFilter && !x.deleted);
    recs = recs.filter((r) => r.catId === state.catFilter);
    filterBar = `<div class="day-filter"><span>${c ? esc(c.icon) + ' ' + esc(c.name) : '分类'}${state.ledgerId === 'main' ? ' · ' + monthLabel(state.month) : ''}明细</span>
      <button id="clear-cat">全部 ✕</button></div>`;
  }
  if (state.search && state.search.trim()) {
    const q = state.search.trim().toLowerCase();
    if (state.searchAll) {
      if (state.ledgerId === VIRTUAL_GAMES) {
        recs = state.allRecords.filter((r) => !r.deleted && !r.mirror && r.catId === GAME_CAT_ID);
        if (state.gameSel) recs = recs.filter((r) => gameOf(r) === state.gameSel);
      } else {
        const L = state.allLedgers.find((x) => x.id === state.ledgerId && !x.deleted);
        recs = L ? recordsOfLedger(L) : state.allRecords.filter((r) => !r.deleted && !r.mirror && (r.ledgerId || 'main') === 'main');
      }
    }
    recs = recs.filter((r) => (((r.note || '') + ' ' + r.catName + ' ' + r.date + ' ' + (r.amount / 100)).toLowerCase().includes(q)));
    filterBar += `<div class="day-filter"><span>🔍 "${esc(state.search.trim())}"${state.searchAll ? ' · 全时段' : ''} 的结果</span><button id="clear-search">清除 ✕</button></div>`;
  }
  const ms = state.multiSel;
  const tools = `<div class="list-tools">
      <button class="mini" id="lt-back">‹ 返回</button>
      <input class="lt-search" id="lt-search" placeholder="🔍 搜备注/分类/金额/日期" value="${esc(state.search || '')}">
      <button class="mini ${state.searchAll ? 'scope-on' : ''}" id="lt-scope">${state.searchAll ? '全时段' : '本月'}</button>
      <button class="mini" id="btn-multi">${ms ? '✕ 退出多选' : '☑ 多选'}</button>
      ${ms ? '<span class="lt-hint">勾选后底部改日期/账本</span>' : '<span class="lt-hint">长按记录可多选</span>'}
    </div>`;
  if (!recs.length) {
    view.innerHTML = tools + filterBar + `<div class="empty"><span class="big">🗒️</span>${
      state.dayFilter ? '这一天没有记录'
        : state.ledgerId === 'main' ? monthLabel(state.month) + '还没有记录<br>去「记一笔」开始吧'
        : '这个账本还没有记录<br>去「记一笔」开始吧'}</div>`;
    bindClearDay(view);
    bindMultiToggle(view);
    bindListExtras(view);
    return;
  }
  const groups = new Map();
  for (const r of recs) {
    if (!groups.has(r.date)) groups.set(r.date, []);
    groups.get(r.date).push(r);
  }
  let html = tools + filterBar + '<div class="card list-card">';
  for (const [date, list] of groups) {
    let exp = 0, inc = 0;
    for (const r of list) (r.type === 'expense' ? (exp += r.amount) : (inc += r.amount));
    html += `<div class="day-group">
      <div class="day-head${ms ? ' dayhead-act' : ''}" data-dayall="${esc(date)}"><span>${dayLabel(date, state.ledgerId === VIRTUAL_GAMES && state.gameSel)}</span>
        <span class="day-total">支出 ¥${fmt(exp)}${inc > 0 ? ` · 收入 ¥${fmt(inc)}` : ''}</span></div>`;
    html += dayRowsHtml(list, ms);
    html += '</div>';
  }
  html += '</div>';
  if (ms) html += moveBarHtml();
  view.innerHTML = html;
  bindClearDay(view);
  bindMultiToggle(view);
  bindJLinks(view);
  bindTripJumps(view);
  bindListExtras(view);
  const gb = view.querySelector('#game-back');
  if (gb) gb.onclick = () => navLedger(VIRTUAL_GAMES);

  if (ms) {
    view.querySelectorAll('.rrow').forEach((el) => {
      el.onclick = () => {
        if (lpFired) { lpFired = false; return; }
        if (el.dataset.mirror) return;
        const id = el.dataset.id;
        if (state.selected.has(id)) state.selected.delete(id); else state.selected.add(id);
        render();
      };
    });
    view.querySelectorAll('.dayhead-act').forEach((el) => {
      el.onclick = () => {
        const d = el.dataset.dayall;
        const ids = state.records.filter((r) => r.date === d && !r.mirror).map((r) => r.id);
        const allOn = ids.length > 0 && ids.every((id) => state.selected.has(id));
        ids.forEach((id) => { if (allOn) state.selected.delete(id); else state.selected.add(id); });
        render();
      };
    });
    view.querySelector('#mb-date').oninput = (e) => { moveState.date = e.target.value; };
    view.querySelector('#mb-ledger').onclick = () => {
      const opts = [{ id: '', label: '账本不变' }].concat(
        state.ledgers.filter((L) => !L.id.startsWith('grp-') && !L.builtin).map((L) => ({ id: L.id, label: L.icon + ' ' + L.name })));
      openSheet('移动到哪个账本', opts, moveState.ledger, (id) => {
        moveState.ledger = id;
        const cur = id ? state.ledgers.find((L) => L.id === id) : null;
        view.querySelector('#mb-ledger').textContent = (cur ? `${cur.icon} ${cur.name}` : '账本不变') + ' ▾';
      });
    };
    view.querySelector('#mb-go').onclick = applyMove;
    view.querySelector('#mb-del').onclick = applyBatchDelete;
  } else {
    bindXref(view);
    view.querySelectorAll('.rrow').forEach((el) => {
      if (el.dataset.tripjump) return;
      el.onclick = () => {
        if (lpFired) { lpFired = false; return; }
        const r = state.records.find((x) => x.id === el.dataset.id);
        if (!r) return;
        if (r.mirror) {
          const link = findLedgerLink(r);
          if (link) { jumpToLedger(link.lid, link.date); return; }
        }
        state.selDate = r.date;
        state.tab = 'add';
        openForm(r);
      };
      const r0 = state.records.find((x) => x.id === el.dataset.id);
      if (r0 && !r0.mirror) {
        attachLongPress(el, () => {
          state.multiSel = true;
          state.selected.clear();
          state.selected.add(el.dataset.id);
          render();
        });
      }
    });
  }
}

/* ---------------- 统计 ---------------- */
function bindClearDay(view) {
  const b = view.querySelector('#clear-day');
  if (b) b.onclick = () => { state.dayFilter = null; render(); };
}

function bindMultiToggle(view) {
  const b = view.querySelector('#btn-multi');
  if (b) b.onclick = () => {
    state.multiSel = !state.multiSel;
    if (!state.multiSel) { state.selected.clear(); moveState = { date: '', ledger: '' }; }
    render();
  };
}

function fmtDay(cents) { return (cents / 100).toFixed(2); }

function calendarHtml(selectedDate) {
  const [y, m] = state.month.split('-').map(Number);
  const lead = new Date(y, m - 1, 1).getDay();
  const days = new Date(y, m, 0).getDate();
  const byDate = new Map();
  for (const r of state.records) {
    const t = byDate.get(r.date) || { exp: 0, inc: 0 };
    if (r.type === 'expense') t.exp += r.amount; else t.inc += r.amount;
    byDate.set(r.date, t);
  }
  const today = todayStr();
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<div class="cal-cell pad"></div>';
  for (let d = 1; d <= days; d++) {
    const ds = `${y}-${pad2(m)}-${pad2(d)}`;
    const t = byDate.get(ds);
    const cls = 'cal-cell' + (t ? ' has' : '') + (ds === today ? ' today' : '') + (ds === selectedDate ? ' sel' : '');
    const amt = t
      ? `<span class="ce${t.exp >= 100000 ? ' long' : ''}">${t.exp ? '-' + fmtDay(t.exp) : ''}</span><span class="ci${t.inc >= 100000 ? ' long' : ''}">${t.inc ? '+' + fmtDay(t.inc) : ''}</span>`
      : '<span class="ce"></span><span class="ci"></span>';
    cells += `<div class="${cls}" data-day="${ds}"><span class="cd">${d}</span>${amt}</div>`;
  }
  const wd = ['日', '一', '二', '三', '四', '五', '六'].map((w) => `<span class="cal-wd">${w}</span>`).join('');
  return `<div class="cal-head">${wd}</div><div class="cal-grid">${cells}</div>`;
}

function setupCanvas(canvas, w, h) {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function drawPie(ctx, slices, total, size, hi) {
  const cx = size / 2, cy = size / 2, R = size * 0.44, r = size * 0.30;
  let a = -Math.PI / 2;
  if (!slices.length) {
    ctx.fillStyle = '#f2f2ef';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.arc(cx, cy, r, 0, Math.PI * 2, true); ctx.fill();
  }
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ffffff';
  slices.forEach((sl, i) => {
    const a2 = a + (sl.value / total) * Math.PI * 2;
    const isHi = hi === i;
    const rr = isHi ? R + 4 : R;
    ctx.globalAlpha = (hi >= 0 && !isHi) ? 0.35 : 1;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, rr, a, a2);
    ctx.closePath();
    ctx.fillStyle = sl.color;
    ctx.fill();
    ctx.stroke();
    a = a2;
  });
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#1b1d21';
  ctx.textAlign = 'center';
  ctx.font = `500 ${Math.round(size * 0.072)}px sans-serif`;
  ctx.fillText('支出', cx, cy - size * 0.065);
  ctx.font = `700 ${Math.round(size * 0.088)}px sans-serif`;
  ctx.fillText('¥' + fmt(total), cx, cy + size * 0.06);
}

function drawBars(ctx, cols, W, H, hoverIdx) {
  const padL = 6, padR = 6, padT = 12, padB = 20;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const n = Math.max(1, cols.length);
  let max = 0;
  for (const c of cols) max = Math.max(max, c.exp || 0, c.inc || 0);
  if (max <= 0) max = 1;
  const slot = plotW / n;
  if (hoverIdx >= 0 && hoverIdx < cols.length) {
    ctx.fillStyle = 'rgba(136, 136, 208, 0.13)';
    ctx.fillRect(padL + slot * hoverIdx, padT - 4, slot, plotH + 4);
  }
  ctx.strokeStyle = '#f0efec';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 2; i++) {
    const y = padT + (plotH * i) / 2;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
  }
  const bw = Math.max(3, Math.min(10, slot * 0.42));
  const round = (x, y, w, h, rad) => {
    if (h <= 0) return;
    rad = Math.min(rad, w / 2, h);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + rad);
    ctx.arcTo(x, y, x + rad, y, rad);
    ctx.lineTo(x + w - rad, y);
    ctx.arcTo(x + w, y, x + w, y + rad, rad);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();
  };
  ctx.font = '9px sans-serif';
  ctx.textAlign = 'center';
  cols.forEach((c, i) => {
    const x = padL + slot * (i + 0.5);
    const eh = ((c.exp || 0) / max) * plotH;
    const ih = ((c.inc || 0) / max) * plotH;
    if (eh > 0) { ctx.fillStyle = '#e5484d'; round(x - bw - 1, padT + plotH - eh, bw, eh, 2); }
    if (ih > 0) { ctx.fillStyle = '#30a46c'; round(x + 1, padT + plotH - ih, bw, ih, 2); }
    ctx.fillStyle = '#b9bdc5';
    if (c.tick) ctx.fillText(c.label, x, H - 6);
  });
  ctx.textAlign = 'left';
  ctx.fillStyle = '#b9bdc5';
  ctx.font = '10px sans-serif';
  ctx.fillText('¥' + fmt(max), padL + 2, padT + 9);
}

const legendState = { exp: false, inc: false };
const setExpand = { ledgers: false, people: false };

function renderStats() {
  const view = $('#view');
  const main = state.ledgerId === 'main';
  let pFrom = ''; let pTo = '';
  if (main) [pFrom, pTo] = statsPeriodRange();
  const isYear = main && state.statsMode === 'year';
  const s = main ? statsForRange(pFrom, pTo) : state.stats;
  const grpS = asGroup(state.ledgerId);
  const expCats = state.ledgerId === VIRTUAL_GAMES
    ? gameGroups().map((g) => ({ name: g.name, icon: '🎮', type: 'expense', amount: g.amount, count: g.count }))
    : grpS && grpS.kind === 'cat'
      ? s.byCategory.filter((c) => c.type === 'expense')
      : grpS || state.ledgerId === VIRTUAL_TRAVELS || state.ledgerId === VIRTUAL_OFFLINE || state.ledgerId === VIRTUAL_OTHERS
        ? groupsOf(state.ledgerId).map((t) => ({ name: t.L.name, icon: t.L.icon, type: 'expense', amount: t.cents, count: t.n }))
        : s.byCategory.filter((c) => c.type === 'expense');
  const incCats = s.byCategory.filter((c) => c.type === 'income');
  /* 配色：>=3% 的分类按序取色，更小的合并为灰色"其他"，避免彩虹图 */
  const colorOf = new Map();
  const slices = [];
  let otherAmt = 0, otherN = 0;
  for (const c of expCats) {
    const frac = s.expense > 0 ? c.amount / s.expense : 0;
    if (frac >= 0.03) {
      const col = PALETTE[slices.length % PALETTE.length];
      colorOf.set(c, col);
      slices.push({ value: c.amount, color: col, label: `${c.icon} ${c.name}　¥${fmt(c.amount)} · ${Math.round(frac * 100)}%` });
    } else {
      otherAmt += c.amount; otherN++;
      colorOf.set(c, '#c9cdd6');
    }
  }
  if (otherN > 0) {
    const frac = s.expense > 0 ? otherAmt / s.expense : 0;
    slices.push({ value: otherAmt, color: '#c9cdd6', label: `📦 其他 ${otherN} 项　¥${fmt(otherAmt)} · ${Math.round(frac * 100)}%` });
  }
  incCats.forEach((c, i) => colorOf.set(c, PALETTE[i % PALETTE.length]));
  const legendRows = (cats, total) => cats.map((c) => `
    <div class="legend-item clickable" data-catjump="${esc(c.id || c.name)}">
      <div class="legend-line">
        <span class="l-name">${esc(c.icon)} ${esc(c.name)}</span>
        <span class="l-val">¥${fmt(c.amount)}</span>
        <span class="l-pct">${total > 0 ? Math.round((c.amount / total) * 100) : 0}%</span>
      </div>
      <div class="lbar"><i style="width:${total > 0 ? Math.max(2, (c.amount / total) * 100) : 0}%;background:${colorOf.get(c) || '#c9cdd6'}"></i></div>
    </div>`).join('') || '<div class="legend-line" style="color:#b9bdc5">暂无数据</div>';
  const legend = (cats, total, kind) => {
    const collapsible = cats.length > 5;
    const shown = (collapsible && !legendState[kind]) ? cats.slice(0, 5) : cats;
    let html = legendRows(shown, total);
    if (collapsible) {
      html += `<button class="legend-more" data-legend="${kind}">${legendState[kind] ? '收起 ∧' : '展开其余 ' + (cats.length - 5) + ' 个 ∨'}</button>`;
    }
    return html;
  };

  view.innerHTML = `
    <div class="card">
      <div class="chart-title st-title">支出分类占比<button class="mini" id="st-list">📋 看明细 ›</button></div>
      <div class="pie-wrap">
        <canvas id="pie"></canvas>
        <div class="legend">${legend(expCats, s.expense, "exp")}</div>
      </div>
    </div>
    <div class="card">
      <div class="chart-title">${main ? (isYear ? '月度' : '每日') : '月度'}收支（<span style="color:#e5484d">■ 支出</span> / <span style="color:#30a46c">■ 收入</span>）</div>
      <canvas id="bars"></canvas>
    </div>
    ${isYear ? `<div class="card">
      <div class="chart-title">📅 ${state.month.slice(0, 4)} 年度总结</div>
      <div class="sum-grid">
        <div><span>总支出</span><b>¥${fmt(s.expense)}</b></div>
        <div><span>总收入</span><b>¥${fmt(s.income)}</b></div>
        <div><span>净结余</span><b>¥${fmt(s.net)}</b></div>
        <div><span>记账笔数</span><b>${s.count} 笔</b></div>
        <div><span>月均支出</span><b>¥${fmt(Math.round(s.expense / 12))}</b></div>
        <div><span>最贵的一月</span><b>${s.byMonth.length ? (() => { const t = s.byMonth.slice().sort((a, b) => b.expense - a.expense)[0]; return t.month.replace('-', '年') + '月 ¥' + fmt(t.expense); })() : '—'}</b></div>
        <div><span>最大分类</span><b>${s.byCategory[0] ? s.byCategory[0].icon + ' ' + s.byCategory[0].name + ' ¥' + fmt(s.byCategory[0].amount) : '—'}</b></div>
        <div><span>最贵的一天</span><b>${s.topDay ? s.topDay.date.slice(5).replace('-', '月') + '日 ¥' + fmt(s.topDay.expense) : '—'}</b></div>
      </div>
    </div>` : ''}
    ${incCats.length ? `<div class="card"><div class="chart-title">收入分类</div><div class="legend">${legend(incCats, s.income, "inc")}</div></div>` : ''}`;

  let cols;
  if (main && isYear) {
    const ymap = {};
    for (const b of s.byMonth) ymap[b.month] = b;
    cols = [];
    for (let mm = 1; mm <= 12; mm++) {
      const k = `${state.month.slice(0, 4)}-${pad2(mm)}`;
      const b = ymap[k] || { expense: 0, income: 0 };
      cols.push({ label: String(mm), tipDate: `${state.month.slice(0, 4)}年${mm}月`, exp: b.expense, inc: b.income, tick: true });
    }
  } else if (main) {
    const [y2, m2] = state.month.split('-').map(Number);
    const days = new Date(y2, m2, 0).getDate();
    const expByDay = {}, incByDay = {};
    for (const d of s.daily) {
      const day = Number(d.date.slice(8, 10));
      expByDay[day] = d.expense; incByDay[day] = d.income;
    }
    cols = [];
    for (let d = 1; d <= days; d++) {
      cols.push({ label: String(d), tipDate: `${m2}月${d}日`, exp: expByDay[d] || 0, inc: incByDay[d] || 0, tick: d === 1 || d % 5 === 0 || d === days });
    }
  } else {
    const bm = s.byMonth;
    const step = Math.max(1, Math.ceil(bm.length / 12));
    cols = bm.map((b, i) => ({
      label: String(Number(b.month.slice(5))),
      tipDate: b.month.replace("-", "年") + "月",
      exp: b.expense, inc: b.income, tick: i % step === 0,
    }));
    if (!cols.length) cols = [{ label: '', tipDate: '', exp: 0, inc: 0, tick: false }];
  }

  const pie = view.querySelector('#pie');
  const pieSize = Math.min(260, Math.max(200, (view.clientWidth || 360) - 100));
  const pctx = setupCanvas(pie, pieSize, pieSize);
  let pieHi = -1;
  const redrawPie = () => {
    pctx.clearRect(0, 0, pieSize, pieSize);
    drawPie(pctx, slices, s.expense, pieSize, pieHi);
  };
  redrawPie();

  /* 按住色块看金额，松开消失（鼠标悬停亦可） */
  const pieTip = document.createElement('div');
  pieTip.className = 'chart-tip';
  pieTip.hidden = true;
  const pieHost = pie.parentElement;
  pieHost.style.position = 'relative';
  pieHost.appendChild(pieTip);
  const hitSlice = (clientX, clientY) => {
    const rect = pie.getBoundingClientRect();
    const x = clientX - rect.left - pieSize / 2;
    const y = clientY - rect.top - pieSize / 2;
    const dist = Math.hypot(x, y);
    if (dist > pieSize * 0.46 || dist < pieSize * 0.30 || !slices.length || s.expense <= 0) return -1;
    let ang = Math.atan2(y, x) + Math.PI / 2;
    if (ang < 0) ang += Math.PI * 2;
    let acc = 0;
    for (let i = 0; i < slices.length; i++) {
      acc += (slices[i].value / s.expense) * Math.PI * 2;
      if (ang <= acc) return i;
    }
    return slices.length - 1;
  };
  const showPie = (clientX, clientY) => {
    const i = hitSlice(clientX, clientY);
    if (i !== pieHi) { pieHi = i; redrawPie(); }
    if (i >= 0) {
      pieTip.textContent = slices[i].label;
      pieTip.style.left = (pie.offsetLeft + pieSize / 2) + 'px';
      pieTip.style.top = (pie.offsetTop + pieSize / 2 - pieSize * 0.16) + 'px';
      pieTip.hidden = false;
    } else {
      pieTip.hidden = true;
    }
  };
  const hidePie = () => {
    pieTip.hidden = true;
    if (pieHi !== -1) { pieHi = -1; redrawPie(); }
  };
  pie.addEventListener('mousedown', (e) => showPie(e.clientX, e.clientY));
  pie.addEventListener('mousemove', (e) => showPie(e.clientX, e.clientY));
  pie.addEventListener('mouseup', hidePie);
  pie.addEventListener('mouseleave', hidePie);
  /* 只有手指落在彩色圆环带上才拦截并高亮；环外空白不拦截，页面正常滚动 */
  const inRing = (clientX, clientY) => {
    const rect = pie.getBoundingClientRect();
    const x = clientX - rect.left - pieSize / 2;
    const y = clientY - rect.top - pieSize / 2;
    const dist = Math.hypot(x, y);
    return dist <= pieSize * 0.46 && dist >= pieSize * 0.30;
  };
  pie.addEventListener('touchstart', (e) => {
    if (!inRing(e.touches[0].clientX, e.touches[0].clientY)) { hidePie(); return; }
    showPie(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
  pie.addEventListener('touchmove', (e) => {
    if (!inRing(e.touches[0].clientX, e.touches[0].clientY) || !e.cancelable) { hidePie(); return; }
    e.preventDefault();
    showPie(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: false });
  pie.addEventListener('touchend', hidePie);
  pie.addEventListener('pointercancel', hidePie);

  const bars = view.querySelector('#bars');
  const W = Math.max(200, (view.clientWidth || 360) - 60);
  const bctx = setupCanvas(bars, W, 170);
  let hoverIdx = -1;
  const redraw = () => {
    bctx.clearRect(0, 0, W, 170);
    drawBars(bctx, cols, W, 170, hoverIdx);
  };
  redraw();

  /* 手指/鼠标滑动查看当天金额 */
  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  tip.hidden = true;
  const host = bars.parentElement;
  host.style.position = 'relative';
  host.appendChild(tip);
  const hideTip = () => {
    tip.hidden = true;
    if (hoverIdx !== -1) { hoverIdx = -1; redraw(); }
  };
  const moveTip = (clientX) => {
    const rect = bars.getBoundingClientRect();
    const x = clientX - rect.left;
    const slot = (rect.width - 12) / cols.length;
    const idx = Math.floor((x - 6) / slot);
    if (idx < 0 || idx >= cols.length) { hideTip(); return; }
    if (idx !== hoverIdx) { hoverIdx = idx; redraw(); }
    const c = cols[idx];
    tip.textContent = `${c.tipDate}　支出 ¥${(c.exp / 100).toFixed(2)}${c.inc ? `　收入 ¥${(c.inc / 100).toFixed(2)}` : ''}`;
    const lx = Math.min(Math.max(6 + slot * (idx + 0.5), 70), rect.width - 70);
    tip.style.left = (bars.offsetLeft + lx) + 'px';
    tip.style.top = (bars.offsetTop + 2) + 'px';
    tip.hidden = false;
  };
  bars.addEventListener('mousemove', (e) => moveTip(e.clientX));
  bars.addEventListener('mouseleave', hideTip);
  bars.addEventListener('touchstart', (e) => { e.preventDefault(); moveTip(e.touches[0].clientX); }, { passive: false });
  bars.addEventListener('touchmove', (e) => { e.preventDefault(); moveTip(e.touches[0].clientX); }, { passive: false });
  bars.addEventListener('touchend', hideTip);

  view.querySelectorAll('[data-legend]').forEach((b) => {
    b.onclick = () => { legendState[b.dataset.legend] = !legendState[b.dataset.legend]; renderStats(); };
  });
  const stList = view.querySelector('#st-list');
  if (stList) stList.onclick = () => { sfx('tap'); state.tab = 'list'; render(); };
  view.querySelectorAll('[data-catjump]').forEach((el) => {
    el.onclick = () => {
      const key = el.dataset.catjump;
      const c = state.allCategories.find((x) => (x.id === key || x.name === key) && !x.deleted);
      if (!c) return;
      sfx('tap');
      state.catFilter = c.id;
      state.search = '';
      state.dayFilter = null;
      state.tab = 'list';
      render();
    };
  });
}

/* ---------------- 好友实时共享时间轴 ---------------- */
state.shareDay = todayStr();
state.shareMode = 'day';
state.shareEdit = false;
const shareCache = { id: '', at: 0, data: null, err: '' };

function hhmm(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
async function loadShareData(force) {
  const src = settings.friendGistId;
  if (!src) return null;
  if (!force && shareCache.id === src && Date.now() - shareCache.at < 60000) return shareCache;
  try {
    let data;
    let url = '';
    const gm = src.match(/gist\.github\.com\/([^/]+)\/([0-9a-f]{6,})/i);
    if (gm) url = `https://gist.githubusercontent.com/${gm[1]}/${gm[2]}/raw/jizhang-ledger.json`;
    else if (/^https?:/i.test(src)) url = src;
    if (url) {
      const res = await fetch(url + (url.indexOf('?') >= 0 ? '&' : '?') + 't=' + Date.now());
      if (!res.ok) throw new Error('读取失败 HTTP ' + res.status);
      data = JSON.parse(await res.text());
    } else if (/^[0-9a-f]{20,}$/i.test(src)) {
      throw new Error('这是账本ID不是链接：请好友更新App后用"生成并复制我的共享链接"发 https 开头的链接给你');
    } else {
      data = await JZ.readLedgerById(src);
    }
    if (!data || !Array.isArray(data.records)) throw new Error('对方账本格式异常');
    shareCache.id = src; shareCache.at = Date.now(); shareCache.data = data; shareCache.err = '';
  } catch (e) {
    shareCache.id = src; shareCache.at = Date.now(); shareCache.err = e.message;
  }
  return shareCache;
}
function avaHtml(ava) {
  if (ava && String(ava).indexOf('data:') === 0) return `<img src="${ava}" alt="">`;
  return esc(ava || '🙂');
}
function saveProfile() {
  state.profile.updatedAt = Date.now();
  persist();
  scheduleSync();
  sfx('coin');
  toast('资料已更新，好友同步后可见');
  render();
}
function editMyProfile() {
  const pa = String(state.profile.avatar || '🙂');
  openSheet('我的资料', [
    { id: 'ava', label: '🖼️ 头像：' + (pa.indexOf('data:') === 0 ? '照片' : pa) },
    { id: 'name', label: '📝 名字：' + (state.profile.name || '未设置') },
    { id: 'sign', label: '✒️ 签名：' + (state.profile.sign || '未设置') },
  ], '', async (act) => {
    if (act === 'name') {
      const n = await askInput('我的名字：', state.profile.name || '', 12);
      if (n !== null && n.trim()) { state.profile.name = n.trim().slice(0, 12); saveProfile(); }
    } else if (act === 'sign') {
      const s = await askInput('个性签名：', state.profile.sign || '', 30);
      if (s !== null) { state.profile.sign = s.trim().slice(0, 30); saveProfile(); }
    } else if (act === 'ava') {
      const opts = AVATAR_EMOJIS.map((e) => ({ id: e, label: e + '　用这个表情' })).concat([{ id: '__img', label: '📷 上传照片' }]);
      openSheet('选个头像', opts, '', (pick) => {
        if (pick === '__img') {
          const inp = document.createElement('input');
          inp.type = 'file';
          inp.accept = 'image/*';
          inp.onchange = () => {
            const file = inp.files && inp.files[0];
            if (!file) return;
            const img = new Image();
            img.onload = () => {
              const S = 96;
              const c = document.createElement('canvas');
              c.width = S; c.height = S;
              const cx = c.getContext('2d');
              const side = Math.min(img.width, img.height);
              cx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, S, S);
              try { state.profile.avatar = c.toDataURL('image/jpeg', 0.75); } catch (e) { state.profile.avatar = '📷'; }
              URL.revokeObjectURL(img.src);
              saveProfile();
            };
            img.onerror = () => { state.profile.avatar = '📷'; saveProfile(); };
            img.src = URL.createObjectURL(file);
          };
          inp.style.position = 'fixed';
        inp.style.left = '-9999px';
        document.body.appendChild(inp);
        inp.click();
        inp.oncancelled = () => setTimeout(() => inp.remove(), 500);
        } else {
          state.profile.avatar = pick || '🙂';
          saveProfile();
        }
      });
    }
  });
}
function qqTitleHtml(fr) {
  const my = state.profile || {};
  return `<div class="card qq-title">
    <span class="qt-ava" id="qt-me">${avaHtml(my.avatar)}</span>
    <div class="qt-info"><div class="qt-name">${esc(my.name || '我')}</div><div class="qt-sign">${esc(my.sign || '点这里写签名')}</div></div>
    <button class="mini" id="qt-edit">✏️</button>
    <div class="qt-friend">
      <div class="qt-info"><div class="qt-name">${esc(fr.name)}</div><div class="qt-sign">${esc(fr.sign || '')}</div></div>
      <span class="qt-ava">${avaHtml(fr.avatar)}</span>
    </div>
  </div>`;
}
function bindQqTitle(view) {
  const go = () => editMyProfile();
  const a = view.querySelector('#qt-me');
  const b = view.querySelector('#qt-edit');
  if (a) a.onclick = go;
  if (b) b.onclick = go;
}
function renderShare() {
  const view = $('#view');
  if (!settings.friendGistId || state.shareEdit) {
    view.innerHTML = `
      <div class="card">
        <div class="chart-title">👥 好友共享时间轴</div>
        <div class="set-help">和好友互发"共享链接"（点下面的按钮生成复制），把对方的链接粘贴进来，这里就会实时显示两个人每一笔花钱的时间轴——谁买的、几点、多少钱、各自花了多少、合计多少。</div>
        <div class="frow"><span class="fk">好友链接</span><input id="fs-id" class="lt-search" placeholder="粘贴好友发来的共享链接" value="${esc(settings.friendGistId)}"></div>
        <div class="frow"><span class="fk">好友名</span><input id="fs-name" class="lt-search" placeholder="好友昵称" value="${esc(settings.friendName)}"></div>
        <div class="frow"><span class="fk">好友头像</span><input id="fs-avatar" class="lt-search" placeholder="一个表情，如 🐱" value="${esc(settings.friendAvatar)}"></div>
        <button class="mini" id="fs-mine">📋 生成并复制我的共享链接</button>
        <button class="btn-primary" id="fs-save" style="margin-top:10px">保存并连接</button>
      </div>`;
    view.querySelector('#fs-mine').onclick = async () => {
      if (!settings.gistId || !settings.token) { toast('你还没建立云端账本：先设置好 Token 并立即同步', true); return; }
      try {
        const url = await JZ.getLedgerRawUrl(settings.gistId, settings.token);
        if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast('共享链接已复制，发给好友吧'), () => askInput('我的共享链接（长按全选复制）：', url, 200));
        else askInput('我的共享链接（长按全选复制）：', url, 200);
        sfx('coin');
      } catch (e) { toast('生成失败：' + e.message, true); }
    };
    view.querySelector('#fs-save').onclick = () => {
      settings.friendGistId = view.querySelector('#fs-id').value.trim();
      settings.friendName = view.querySelector('#fs-name').value.trim() || '好友';
      settings.friendAvatar = view.querySelector('#fs-avatar').value.trim() || '👫';
      saveSettings();
      state.shareEdit = false;
      if (settings.friendGistId) { sfx('sync'); renderShare(); loadShareData(true).then(() => renderShare()); }
      else renderShare();
    };
    bindQqTitle(view);
    return;
  }
  const mode = state.shareMode || 'day';
  const day = state.shareDay;
  let from = day; let to = day; let rangeLabel = dayLabel(day);
  if (mode === 'week') {
    const d = new Date(day + 'T00:00:00');
    const dow = (d.getDay() + 6) % 7;
    const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow);
    const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    const fd = (x) => `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`;
    from = fd(mon); to = fd(sun);
    rangeLabel = `${mon.getMonth() + 1}月${mon.getDate()}日 ~ ${sun.getMonth() + 1}月${sun.getDate()}日`;
  }
  const inRange = (r) => r.date >= from && r.date <= to;
  const mine = state.allRecords.filter((r) => !r.deleted && !r.mirror && inRange(r));
  let rows = mine.map((r) => ({ r, who: 'me' }));
  let friendTotal = 0;
  let statusHtml = '';
  const cache = shareCache.id === settings.friendGistId ? shareCache : null;
  if (cache && cache.data) {
    const theirs = (cache.data.records || []).filter((r) => !r.deleted && !r.mirror && inRange(r));
    rows = rows.concat(theirs.map((r) => ({ r, who: 'friend' })));
    friendTotal = theirs.reduce((s, r) => s + (r.type === 'expense' ? r.amount : 0), 0);
    statusHtml = `<span class="tl-sync">已连接 · ${hhmm(cache.at)} 更新</span>`;
  } else if (cache && cache.err) {
    statusHtml = `<span class="tl-err">连接失败：${esc(cache.err)}</span>`;
  } else {
    statusHtml = '<span class="tl-sync">连接中…</span>';
    loadShareData(false).then(() => { if (state.tab === 'share') renderShare(); });
  }
  rows.sort((a, b) => (a.r.updatedAt || 0) - (b.r.updatedAt || 0));
  const cmts = {};
  for (const c of state.allComments) {
    if (c.deleted || !c.recId) continue;
    (cmts[c.recId] = cmts[c.recId] || []).push({ val: c.val, who: (state.profile || {}).name || '我', cid: c.id });
  }
  const fp = (cache && cache.data && cache.data.profile) || {};
  const fr = { name: fp.name || settings.friendName, avatar: fp.avatar || settings.friendAvatar, sign: fp.sign || '' };
  if (cache && cache.data && Array.isArray(cache.data.comments)) {
    for (const c of cache.data.comments) {
      if (c.deleted || !c.recId) continue;
      (cmts[c.recId] = cmts[c.recId] || []).push({ val: c.val, who: fr.name });
    }
  }
  const myTotal = mine.reduce((s, r) => s + (r.type === 'expense' ? r.amount : 0), 0);
  const items = rows.map((x) => {
    const rc = cmts[x.r.id] || [];
    const reactHtml = rc.length ? `<div class="tl2-reacts">${rc.map((m) => `<span${m.cid ? ` class="mine" data-cdel="${esc(m.cid)}" title="长按撤掉"` : ''}>${esc(m.val)}<i>${esc(m.who)}</i></span>`).join('')}</div>` : '';
    const card = `<div class="tl2-card">
      <div class="tl2-l1">${esc(x.r.catIcon)} ${esc(x.r.catName)}${x.r.note ? ` <em>${esc(x.r.note)}</em>` : ''}</div>
      <div class="tl2-l2"><b class="${x.r.type}">${x.r.type === 'expense' ? '-' : '+'}¥${fmt(x.r.amount)}</b> · ${x.who === 'me' ? esc((state.profile || {}).name || '我') : esc(fr.name)}</div>
      ${reactHtml}
    </div>`;
    const timeTxt = mode === 'week' ? `${x.r.date.slice(5).replace('-', '/')} ${hhmm(x.r.updatedAt)}` : hhmm(x.r.updatedAt);
    return `<div class="tl2-row ${x.who}">
      <div class="tl2-cell left">${x.who === 'me' ? card : ''}</div>
      <div class="tl2-axis"><span class="tl2-dot"></span><span class="tl2-time">${timeTxt}</span></div>
      <div class="tl2-cell right">${x.who === 'friend' ? card : ''}</div>
    </div>`;
  }).join('') || '<div class="dp-empty">这段时间两个人都还没记账</div>';
  view.innerHTML = `
    <div class="card">
      <div class="tl-nav">
        <button class="mini" id="tl-prev">‹</button>
        <span class="tl-day">${rangeLabel}</span>
        <button class="mini" id="tl-next">›</button>
      </div>
      <div class="tl-tools">
        <div class="seg-toggle ${mode === 'week' ? 'right' : ''}" id="tl-seg">
          <span class="seg-knob"></span>
          <button class="seg-opt ${mode === 'day' ? 'on' : ''}" data-smode="day">本日</button>
          <button class="seg-opt ${mode === 'week' ? 'on' : ''}" data-smode="week">本周</button>
        </div>
        ${statusHtml}
        <button class="mini" id="tl-refresh">⟳</button>
      </div>
    </div>
    <div class="card list-card tl2-scroll"><div class="tl2-inner">${items}</div></div>
    <div class="card tl-foot">
      <div class="tl-sum"><span>我 ${mode === 'week' ? '本周' : '今天'}</span><b>¥${fmt(myTotal)}</b></div>
      <div class="tl-sum mid"><button class="mini" id="tl-edit">⚙️</button></div>
      <div class="tl-sum"><span>${esc(fr.name)} ${mode === 'week' ? '本周' : '今天'}</span><b>¥${fmt(friendTotal)}</b></div>
    </div>`;
  const shift = (d) => {
    const dt = new Date(day + 'T00:00:00');
    dt.setDate(dt.getDate() + d * (mode === 'week' ? 7 : 1));
    state.shareDay = `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
    renderShare();
  };
  view.querySelectorAll('#tl-seg [data-smode]').forEach((b) => {
    b.onclick = () => {
      if (state.shareMode === b.dataset.smode) return;
      state.shareMode = b.dataset.smode;
      sfx('tap'); buzz(8);
      const seg = view.querySelector('#tl-seg');
      seg.classList.toggle('right', state.shareMode === 'week');
      setTimeout(() => renderShare(), 240);
    };
  });
  view.querySelector('#tl-prev').onclick = () => shift(-1);
  view.querySelector('#tl-next').onclick = () => shift(1);
  view.querySelector('#tl-refresh').onclick = () => { loadShareData(true).then(() => renderShare()); sfx('tap'); };
  view.querySelector('#tl-edit').onclick = () => { state.shareEdit = true; renderShare(); };
  bindQqTitle(view);
  view.querySelectorAll('.tl2-card').forEach((el, i) => {
    if (!rows[i]) return;
    const rid = rows[i].r.id;
    attachLongPress(el, () => {      openSheet('给这笔账贴一个', [
        { id: '😂', label: '😂 笑死' },
        { id: '👍', label: '👍 牛啊' },
        { id: '❤️', label: '❤️ 喜欢' },
        { id: '😭', label: '😭 好惨' },
        { id: '🔥', label: '🔥 火了' },
        { id: '💸', label: '💸 烧钱' },
        { id: '🤡', label: '🤡 大冤种' },
        { id: '__text', label: '✏️ 写句话' },
      ], '', async (pick) => {
        let val = pick;
        if (pick === '__text') {
          const t = await askInput('评论这句话：', '', 20);
          if (!t || !t.trim()) return;
          val = t.trim().slice(0, 20);
        }
        addShareComment(rid, val);
      });
    });
  });
  view.querySelectorAll('[data-cdel]').forEach((b) => {
    ['pointerdown', 'touchstart', 'mousedown', 'pointerup', 'touchend', 'mouseup', 'click', 'dblclick'].forEach((ev) => {
      b.addEventListener(ev, (e) => e.stopPropagation());
    });
    attachLongPress(b, async () => {
      const c = state.allComments.find((x) => x.id === b.dataset.cdel && !x.deleted);
      if (!c) return;
      if (!(await askConfirm(`撤掉你贴的「${c.val}」？`))) return;
      c.deleted = true;
      c.updatedAt = Date.now();
      persist();
      scheduleSync();
      sfx('delete');
      buzz(20);
      toast('已撤掉');
      renderShare();
    });
  });
}
function addShareComment(recId, val) {
  const c = { id: genId(), recId, val, updatedAt: Date.now() };
  state.allComments.push(c);
  persist();
  scheduleSync();
  sfx('coin');
  buzz(15);
  toast('已贴上 ' + val);
  renderShare();
}

/* ---------------- 导出账单 ---------------- */
let exportState = null;
function mLabel(m) { return m.replace('-', '年') + '月'; }
function expLedgerLabel() {
  if (exportState.ledger === 'all') return '全部账本';
  const L = state.ledgers.find((x) => x.id === exportState.ledger);
  return L ? L.icon + ' ' + L.name : '全部账本';
}
function initExportState() {
  const months = monthList();
  if (!exportState) exportState = { ledger: 'all', from: months[0], to: months[months.length - 1] };
  if (!months.includes(exportState.from)) exportState.from = months[0];
  if (!months.includes(exportState.to)) exportState.to = months[months.length - 1];
}

/* ---------------- 好友共享 ---------------- */
let shareState = { range: 'week', from: '', to: '' };
function shareRangeLabel() {
  return { week: '本周', lastweek: '上周', month: '本月', custom: shareState.from ? `${shareState.from} ~ ${shareState.to}` : '自定义' }[shareState.range] || '本周';
}
function shareRangeDates() {
  if (shareState.range === 'custom' && shareState.from && shareState.to) return [shareState.from, shareState.to];
  const now = new Date();
  const fmtD = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const dow = (now.getDay() + 6) % 7;
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow);
  if (shareState.range === 'week') return [fmtD(mon), fmtD(new Date(mon.getTime() + 6 * 864e5))];
  if (shareState.range === 'lastweek') return [fmtD(new Date(mon.getTime() - 7 * 864e5)), fmtD(new Date(mon.getTime() - 864e5))];
  return [fmtD(new Date(now.getFullYear(), now.getMonth(), 1)), fmtD(new Date(now.getFullYear(), now.getMonth() + 1, 0))];
}
function exportShare(view) {
  const [from, to] = shareRangeDates();
  const rs = state.allRecords.filter((r) => !r.deleted && !r.mirror && r.date >= from && r.date <= to)
    .map((r) => {
      const o = { id: r.id, ledgerId: r.ledgerId || 'main', type: r.type, amount: r.amount, catId: r.catId, catName: r.catName, catIcon: r.catIcon, date: r.date, note: r.note || '', updatedAt: r.updatedAt };
      if (r.tripId) o.tripId = r.tripId;
      return o;
    });
  if (!rs.length) { toast('这段时间没有记录', true); sfx('error'); return; }
  const code = 'JZ1' + btoa(unescape(encodeURIComponent(JSON.stringify({ v: 1, from, to, records: rs }))));
  view.querySelector('#shr-ta').value = code;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(code).then(
      () => toast(`共享码已复制（${rs.length} 条），发给好友吧`),
      () => toast(`共享码已生成（${rs.length} 条），长按文本框复制`));
  } else {
    toast(`共享码已生成（${rs.length} 条），长按文本框复制`);
  }
  sfx('coin');
}
function importShare(view) {
  const code = (view.querySelector('#shr-ta').value || '').trim();
  if (!code.startsWith('JZ1')) { toast('先把好友的共享码粘贴到文本框', true); sfx('error'); return; }
  let payload;
  try { payload = JSON.parse(decodeURIComponent(escape(atob(code.slice(3))))); }
  catch (e) { toast('共享码无效，检查是否复制完整', true); sfx('error'); return; }
  if (!payload || !Array.isArray(payload.records)) { toast('共享码无效', true); return; }
  let added = 0; let updated = 0;
  for (const r of payload.records) {
    if (!r || !r.id) continue;
    const cur = state.allRecords.find((x) => x.id === r.id);
    if (!cur) { state.allRecords.push(Object.assign({ deleted: false }, r)); added += 1; }
    else if ((r.updatedAt || 0) > (cur.updatedAt || 0)) { Object.assign(cur, r); updated += 1; }
  }
  if (!persist()) return;
  reload();
  scheduleSync();
  sfx('sync');
  toast(`导入完成：新增 ${added} 条${updated ? `，更新 ${updated} 条` : ''}`);
}
function monthList() {
  let min = null, max = null;
  for (const r of state.allRecords) {
    if (r.deleted) continue;
    const m = r.date.slice(0, 7);
    if (!min || m < min) min = m;
    if (!max || m > max) max = m;
  }
  const nowM = thisMonth();
  if (!min) min = nowM;
  if (!max || max < nowM) max = nowM;
  const out = [];
  let [y, mo] = min.split("-").map(Number);
  const [ey, em] = max.split("-").map(Number);
  while (y < ey || (y === ey && mo <= em)) {
    out.push(`${y}-${pad2(mo)}`);
    mo++;
    if (mo > 12) { mo = 1; y++; }
  }
  return out;
}

function csvCell(s) {
  s = String(s ?? "");
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function exportCsv() {
  const lid = exportState.ledger;
  const from = exportState.from;
  const to = exportState.to;
  if (from > to) { toast('开始时间不能晚于结束时间', true); return; }
  const ledgerName = {};
  for (const L of state.allLedgers) ledgerName[L.id] = L.name;
  const EL = lid === 'all' ? null : state.allLedgers.find((x) => x.id === lid);
  const rows = state.allRecords
    .filter((r) => !r.deleted && (lid === 'all'
      ? true
      : ((r.ledgerId || 'main') === lid || ((r.ledgerId || 'main') === 'main' && r.tripId === lid))))
    .filter((r) => r.date >= from + "-01" && r.date <= to + "-31")
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (!rows.length) { toast('所选范围内没有记录', true); return; }
  const lines = ["日期,类型,分类,支出,收入,账本,备注"];
  let exp = 0, inc = 0;
  for (const r of rows) {
    const e = r.type === "expense" ? (r.amount / 100).toFixed(2) : "";
    const i = r.type === "income" ? (r.amount / 100).toFixed(2) : "";
    if (r.type === "expense") exp += r.amount; else inc += r.amount;
    lines.push([
      r.date, r.type === "expense" ? "支出" : "收入", csvCell(r.catName),
      e, i, csvCell(ledgerName[r.ledgerId || "main"] || "主账本"), csvCell(r.note || ""),
    ].join(","));
  }
  lines.push(["合计", "", "", (exp / 100).toFixed(2), (inc / 100).toFixed(2), "", ""].join(","));
  const csv = "\ufeff" + lines.join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `记账本_${from}至${to}${lid === "all" ? "_全部账本" : "_" + (ledgerName[lid] || "")}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 8000);
  toast(`已导出 ${rows.length} 条记录`);
  sfx('coin');
  buzz([15, 30, 25]);
}

/* ---------------- 周期账单 ---------------- */
function generateRecurring() {
  const month = todayStr().slice(0, 7);
  let added = 0;
  for (const r of state.allRecurring) {
    if (r.deleted || r.active === false) continue;
    if (state.allRecords.some((x) => !x.deleted && x.recSrc === r.id && x.date.slice(0, 7) === month)) continue;
    const day = Math.min(28, Math.max(1, r.day || 1));
    const date = `${month}-${pad2(day)}`;
    if (date > todayStr()) continue;
    state.allRecords.push({
      id: genId(), ledgerId: r.ledgerId || 'main', recSrc: r.id, type: r.type || 'expense',
      amount: r.amount, catId: r.catId, catName: r.catName, catIcon: r.catIcon,
      date, note: r.note || r.name, updatedAt: Date.now(), deleted: false,
    });
    added += 1;
  }
  if (added) {
    persist();
    rebuildMirrors();
    reload();
    scheduleSync();
    toast(`🔁 已自动生成 ${added} 笔周期账单`);
    sfx('coin');
  }
}
function addRecurring() {
  askInput('周期账单名称（如：房租、会员、话费）：', '', 12).then((name) => {
    if (!name || !name.trim()) return;
    askInput('每月金额（元）：', '', 10).then((amtStr) => {
      const amt = Number(amtStr);
      if (!(amt > 0)) { toast('金额无效', true); return; }
      const opts = state.categories.filter((c) => c.type === 'expense').map((c) => ({ id: c.id, label: c.icon + ' ' + c.name }));
      openSheet('归入哪个分类', opts, '', (cid) => {
        openSheet('每月几号自动生成', [1, 5, 10, 15, 25, 28].map((d) => ({ id: String(d), label: `每月 ${d} 号` })), '1', (ds) => {
          const c = state.categories.find((x) => x.id === cid);
          if (!c) return;
          state.allRecurring.push({
            id: genId(), name: name.trim().slice(0, 12), amount: Math.round(amt * 100),
            type: 'expense', catId: c.id, catName: c.name, catIcon: c.icon,
            day: Number(ds), active: true, updatedAt: Date.now(), deleted: false,
          });
          persist();
          scheduleSync();
          sfx('coin');
          buzz([15, 30, 25]);
          toast(`已添加「${name.trim()}」每月 ${ds} 号自动生成`);
          renderSettings();
        });
      });
    });
  });
}

/* ---------------- 备份保险箱 ---------------- */
async function runCloudBackup(manual) {
  if (!settings.token) { if (manual) toast('先配置 GitHub Token', true); return; }
  try {
    const data = {
      app: 'jizhang-backup', version: 1, exportedAt: Date.now(),
      records: state.allRecords, categories: state.allCategories, ledgers: state.allLedgers,
      people: state.allPeople, comments: state.allComments, profile: state.profile,
    };
    settings.backupGistId = await JZ.writeBackup(settings.token, settings.backupGistId, JSON.stringify(data));
    settings.lastBackupMonth = todayStr().slice(0, 7);
    settings.backupAt = Date.now();
    saveSettings();
    if (manual) { toast('☁ 云端备份完成'); sfx('sync'); buzz([15, 30, 25]); }
    else toast('☁ 本月自动云端备份已完成');
  } catch (e) {
    if (manual) toast('云端备份失败：' + e.message, true);
  }
}
async function restoreFromCloud() {
  if (!settings.token) { toast('先配置 GitHub Token', true); return; }
  toast('读取云端备份…');
  let data;
  try { data = await JZ.readBackup(settings.token, settings.backupGistId); }
  catch (e) { toast('读取备份失败：' + e.message, true); return; }
  if (!data || data.app !== 'jizhang-backup') { toast('还没有云端备份，先点"立即云端备份"', true); return; }
  const ok = await askConfirm(`从云端备份恢复（合并模式）\n\n备份时间：${new Date(data.exportedAt).toLocaleString('zh-CN')}\n备份记录：${data.records.length} 条`);
  if (!ok) return;
  state.allRecords = JZ.mergeList(state.allRecords, data.records);
  state.allCategories = JZ.mergeList(state.allCategories, data.categories || []);
  state.allLedgers = JZ.mergeList(state.allLedgers, data.ledgers || []);
  state.allPeople = JZ.mergeList(state.allPeople, data.people || []);
  state.allComments = JZ.mergeList(state.allComments, data.comments || []);
  if (!persist()) return;
  rebuildMirrors();
  reload();
  scheduleSync();
  sfx('sync');
  toast('云端备份已恢复');
}
function backupExport() {
  const data = {
    app: 'jizhang-backup', version: 1, exportedAt: Date.now(),
    records: state.allRecords, categories: state.allCategories, ledgers: state.allLedgers,
    people: state.allPeople, comments: state.allComments, profile: state.profile,
  };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `记账本备份_${todayStr()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 8000);
  toast(`备份已导出：${state.allRecords.filter((r) => !r.deleted).length} 条有效记录`);
  sfx('coin');
  buzz([15, 30, 25]);
}
function backupImport() {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.json,application/json';
  inp.style.position = 'fixed';
  inp.style.left = '-9999px';
  document.body.appendChild(inp);
  inp.onchange = async () => {
    const file = inp.files && inp.files[0];
    inp.remove();
    if (!file) return;
    let data;
    try { data = JSON.parse(await file.text()); }
    catch (e) { toast('文件解析失败，不是有效的备份 JSON', true); sfx('error'); return; }
    if (!data || data.app !== 'jizhang-backup' || !Array.isArray(data.records)) {
      toast('这不是记账本的备份文件', true);
      sfx('error');
      return;
    }
    const ok = await askConfirm(`恢复备份（合并模式，新数据优先）\n\n备份时间：${new Date(data.exportedAt).toLocaleString('zh-CN')}\n备份记录：${data.records.length} 条\n\n当前数据不会被删除，只会被更新和补全。`);
    if (!ok) return;
    state.allRecords = JZ.mergeList(state.allRecords, data.records);
    state.allCategories = JZ.mergeList(state.allCategories, data.categories || []);
    state.allLedgers = JZ.mergeList(state.allLedgers, data.ledgers || []);
    state.allPeople = JZ.mergeList(state.allPeople, data.people || []);
    state.allComments = JZ.mergeList(state.allComments, data.comments || []);
    if (data.profile && (!state.profile || (data.profile.updatedAt || 0) > (state.profile.updatedAt || 0))) state.profile = data.profile;
    if (!persist()) return;
    rebuildMirrors();
    reload();
    scheduleSync();
    sfx('sync');
    buzz([15, 30, 25]);
    toast(`恢复完成：${state.allRecords.filter((r) => !r.deleted).length} 条有效记录，已同步云端`);
  };
  inp.click();
}

const APP_VER = 'v140 · 2026-12-01';

/* ---------------- 设置 ---------------- */
function renderSettings() {
  const view = $('#view');
  const lastSync = settings.lastSync ? new Date(settings.lastSync).toLocaleString('zh-CN') : '从未';
  const ledgerAll = state.ledgers.filter((L) => !L.id.startsWith('grp-') && !L.builtin);
  const ledgerShown = setExpand.ledgers ? ledgerAll : ledgerAll.slice(0, 3);
  const ledgerRows = ledgerShown.map((L) => {
    const n = recordsOfLedger(L).length;
    return `<div class="mrow">
      <span class="mico">${esc(L.icon)}</span>
      <span class="mname">${esc(L.name)}<em>${n} 条记录${L.id === 'main' ? ' · 主账本，不可删除' : (isTravel(L) ? ' · 🧳旅游' : (isOffline(L) ? ' · 🌟线下' : (isOthers(L) ? ' · 📁其他' : '')))}${L.who ? ' · 👥' + esc(L.who) : ''}</em></span>
      ${L.id === 'main' ? '' : `<button class="mini" data-who="${esc(L.id)}">同行人</button><button class="mini" data-ren="${esc(L.id)}">改名</button><button class="mini danger" data-del="${esc(L.id)}">删除</button>`}
    </div>`;
  }).join('');
  const ledgerMore = ledgerAll.length > 3 ? `<button class="legend-more" data-sexpand="ledgers">${setExpand.ledgers ? '收起 ∧' : '展开其余 ' + (ledgerAll.length - 3) + ' 个 ∨'}</button>` : '';
  const groupRows = managedGroups().map((G) => {
    let desc;
    if (G.kind === 'cat') {
      desc = '账条式 · 汇总主账本「' + ((state.categories.find((c) => c.id === G.catId) || {}).name || '?') + '」';
    } else if (G.id === 'virtual-games') {
      desc = '账条式 · 汇总主账本「游戏」';
    } else {
      const gk = groupKeyFor(G.id);
      desc = '账本式 · 含 ' + state.ledgers.filter((L) => L.group === gk || L.group === G.id).length + ' 个小账本';
    }
    return `
    <div class="mrow">
      <span class="mico">${esc(G.icon)}</span>
      <span class="mname">${esc(G.name)}<em>${desc}</em></span>
      <button class="mini" data-gren="${esc(G.id)}">改名</button>
      <button class="mini danger" data-gdel="${esc(G.id)}">删除</button>
    </div>`;
  }).join('') || '<div class="dp-empty">还没有分类，用顶部"＋ 新分类"创建</div>';
  const peopleAll = state.allPeople.filter((p) => !p.deleted);
  const peopleShown = setExpand.people ? peopleAll : peopleAll.slice(0, 3);
  const peopleRows = peopleShown.map((p) => `
    <div class="mrow">
      <span class="mico">${avatarInner(p)}</span>
      <span class="mname">${esc(p.name)}</span>
      <button class="mini" data-pedit="${esc(p.id)}">编辑</button>
      <button class="mini danger" data-pdel="${esc(p.id)}">删除</button>
    </div>`).join('') || '<div class="dp-empty">还没有同伴，点下面新建</div>';
  const peopleMore = peopleAll.length > 3 ? `<button class="legend-more" data-sexpand="people">${setExpand.people ? '收起 ∧' : '展开其余 ' + (peopleAll.length - 3) + ' 个 ∨'}</button>` : '';
  const trashCats = state.allCategories
    .filter((x) => x.deleted && x.trash && x.deletedAt && Date.now() - x.deletedAt < 30 * 864e5)
    .sort((a, b) => b.deletedAt - a.deletedAt);
  const trashRows = trashCats.map((x) => {
    const days = Math.max(1, Math.ceil(30 - (Date.now() - x.deletedAt) / 864e5));
    const n = state.allRecords.filter((r) => !r.deleted && r.catId === x.id).length;
    return `<div class="mrow">
      <span class="mico">${esc(x.icon)}</span>
      <span class="mname">${esc(x.name)}<em>${n} 条记录 · ${days} 天后清除</em></span>
      <button class="mini" data-crest="${esc(x.id)}">恢复</button>
    </div>`;
  }).join('') || '<div class="dp-empty">回收站是空的</div>';
  let ocrLogArr = [];
  try { ocrLogArr = JSON.parse(localStorage.getItem('jz-ocr-log') || '[]'); } catch (e) { /* ignore */ }
  const ocrLogShown = setExpand.ocr ? ocrLogArr.slice(0, 10) : ocrLogArr.slice(0, 3);
  const ocrLogRows = ocrLogShown.map((e) => {
    const tm = new Date(e.t).toLocaleString('zh-CN', { hour12: false });
    const detail = e.err ? `失败：${e.err}` : (e.chars ? `文字 ${e.chars} 字 · 金额 ${e.cands} 个` : '没识别出文字');
    return `<div class="mrow"><span class="mico">📷</span><span class="mname">${tm}<em>${esc(detail)}</em></span></div>`;
  }).join('') || '<div class="dp-empty">还没有识别记录</div>';
  const ocrLogMore = ocrLogArr.length > 3 ? `<button class="legend-more" data-sexpand="ocr">${setExpand.ocr ? '收起 ∧' : '展开其余 ' + (ocrLogArr.length - 3) + ' 条 ∨'}</button>` : '';
  const recActive = state.allRecurring.filter((r) => !r.deleted);
  const recRows = recActive.map((r) => `
    <div class="mrow">
      <span class="mico">${esc(r.catIcon)}</span>
      <span class="mname">${esc(r.name)}<em>¥${fmt(r.amount)} · 每月${r.day}号${r.active === false ? ' · 已暂停' : ''}</em></span>
      <button class="mini" data-rec-toggle="${esc(r.id)}">${r.active === false ? '启用' : '暂停'}</button>
      <button class="mini danger" data-rec-del="${esc(r.id)}">删除</button>
    </div>`).join('') || '<div class="dp-empty">还没有周期账单</div>';
  initExportState();
  view.innerHTML = `
    <div class="card card-compact">
      <div class="chart-title">交互体验</div>
      <div class="frow"><span class="fk" style="width:auto;flex:1">音效</span>
        <button class="mini" id="sound-toggle">${settings.sound ? '已开启' : '已关闭'}</button></div>
      <div class="frow"><span class="fk" style="width:auto;flex:1">震动</span>
        <button class="mini" id="vibrate-toggle">${settings.vibrate ? '已开启' : '已关闭'}</button></div>
    </div>
    <div class="card">
      <div class="chart-title">账本管理</div>
      ${ledgerRows}${ledgerMore}
    </div>
    <div class="card">
      <div class="chart-title">分类管理</div>
      ${groupRows}
    </div>
    <div class="card">
      <div class="chart-title">同伴管理</div>
      ${peopleRows}${peopleMore}
      <button class="mini" id="btn-add-person" style="margin-top:8px">＋ 新建同伴（可上传照片头像）</button>
    </div>
    <div class="card">
      <div class="chart-title">分类回收站</div>
      ${trashRows}
    </div>
    <div class="card">
      <div class="chart-title">拍照识别日志（最近 10 次）</div>
      ${ocrLogRows}${ocrLogMore}
      <button class="mini" id="btn-ocr-test" style="margin-top:8px">🧪 测试识别引擎</button>
    </div>
    <div class="card">
      <div class="chart-title">导出账单</div>
      <div class="frow"><span class="fk">账本</span><button class="exp-btn" id="exp-ledger">${esc(expLedgerLabel())} ▾</button></div>
      <div class="frow"><span class="fk">从</span><button class="exp-btn" id="exp-from">${esc(mLabel(exportState.from))} ▾</button></div>
      <div class="frow"><span class="fk">到</span><button class="exp-btn" id="exp-to">${esc(mLabel(exportState.to))} ▾</button></div>
      <button class="btn-primary" id="btn-export">导出 CSV 文档</button>
      <div class="set-help">按所选账本和时间范围导出，Excel / WPS 可直接打开；文件会保存到手机或电脑的下载目录。</div>
    </div>
    <div class="card">
      <div class="chart-title">周期账单</div>
      <div class="set-help">房租、会员、话费这类每月固定支出，设置一次，每到生成日自动记账（随云端同步，两台设备只生成一次）。</div>
      ${recRows}
      <button class="mini" id="btn-rec-add" style="margin-top:8px">＋ 新建周期账单</button>
    </div>
    <div class="card">
      <div class="chart-title">备份保险箱</div>
      <div class="set-help">每月首次打开 App 自动把全部数据备份到你的第二个 GitHub 私有仓库（新备份覆盖上月，不占手机空间）。也可手动导出 JSON 文件存网盘双保险。</div>
      <div class="set-row"><div class="set-k">☁ 云端自动备份</div><div class="set-v">${settings.lastBackupMonth ? settings.backupAt ? new Date(settings.backupAt).toLocaleString('zh-CN', { hour12: false }) : '本月待备份' : '未启用'}</div></div>
      <div style="display:flex;gap:10px;margin-top:4px">
        <button class="mini" id="btn-backup-cloud" style="flex:1">☁ 立即云端备份</button>
        <button class="mini" id="btn-restore-cloud" style="flex:1">🔄 从云端恢复</button>
      </div>
      <div style="display:flex;gap:10px;margin-top:8px">
        <button class="mini" id="btn-backup-export" style="flex:1">📦 导出备份文件</button>
        <button class="mini" id="btn-backup-import" style="flex:1">📥 导入备份文件</button>
      </div>
    </div>
    <div class="card">
      <div class="chart-title">多设备同步（GitHub 私有账本）</div>
      <div class="set-row">
        <div class="set-k">GitHub Token（gist 权限）</div>
        <input id="set-token" type="password" placeholder="粘贴 Token" value="${esc(settings.token)}">
      </div>
      <div class="set-actions">
        <button class="btn-primary" id="btn-save-token">保存 Token</button>
        <button class="btn-ghost" id="btn-sync-now">立即同步</button>
      </div>
      <div class="set-status">
        <div>同步状态：<b>${settings.token ? '已配置' : '未配置（数据只存本机）'}</b></div>
        <div>上次同步：<b>${esc(lastSync)}</b></div>
        ${settings.lastError ? `<div class="err-txt">上次失败：${esc(settings.lastError)}</div>` : ''}
        <div>云端账本：${settings.gistId ? esc(settings.gistId) : '（首次同步时自动创建）'}</div>
        <div>本机设备号：${esc(settings.deviceId)}</div>
      </div>
      <div class="set-help">
        1. 打开 <a href="https://github.com/settings/tokens/new?scopes=gist&description=jizhang-app" target="_blank" rel="noopener">github.com Token 页面</a>，只勾选 <b>gist</b>，生成后复制；<br>
        2. 粘贴到上面保存，点“立即同步”；<br>
        3. 另一台设备填<b>同一个 Token</b>，会自动连上同一个云端账本。<br>
        不配置也能用：数据保存在本机，只是不跨设备。
      </div>
    </div>
    <div class="card">
      <div class="chart-title">关于</div>
      <div class="set-help">
        界面版本：<b style="color:var(--ink)">${APP_VER}</b><br>
        记账本离线版：断网、电脑关机都能记账，联网后自动同步。<br>
        数据双保险：本机一份 + GitHub 私有 Gist 一份（只有你的账号可见）。
      </div>
      <div class="set-actions">
        <button class="btn-ghost" id="btn-reload">🔄 检查更新</button>
        <button class="btn-ghost" id="btn-sound-test">🔔 试听音效</button>
      </div>
    </div>`;

  view.querySelector('#btn-save-token').onclick = async () => {
    settings.token = view.querySelector('#set-token').value.trim();
    if (settings.token) { settings.gistId = ''; settings.lastError = ''; }
    saveSettings();
    render();
    if (settings.token) { toast('Token 已保存，开始同步…'); doSync('manual'); }
  };
  view.querySelector('#btn-sync-now').onclick = () => doSync('manual');
  view.querySelector('#btn-export').onclick = exportCsv;
  const upd = (id, txt) => { view.querySelector(id).textContent = txt + ' ▾'; };
  view.querySelector('#exp-ledger').onclick = () => {
    const opts = [{ id: 'all', label: '全部账本' }].concat(
      state.ledgers.filter((L) => !L.id.startsWith('grp-') && !L.builtin).map((L) => ({ id: L.id, label: L.icon + ' ' + L.name })));
    openSheet('导出哪个账本', opts, exportState.ledger, (id) => { exportState.ledger = id; upd('#exp-ledger', expLedgerLabel()); });
  };
  view.querySelector('#exp-from').onclick = () => {
    const opts = monthList().map((m) => ({ id: m, label: mLabel(m) }));
    openSheet('开始月份', opts, exportState.from, (id) => { exportState.from = id; upd('#exp-from', mLabel(id)); });
  };
  view.querySelector('#exp-to').onclick = () => {
    const opts = monthList().map((m) => ({ id: m, label: mLabel(m) }));
    openSheet('结束月份', opts, exportState.to, (id) => { exportState.to = id; upd('#exp-to', mLabel(id)); });
  };
  const shrRange = view.querySelector('#shr-range');
  if (shrRange) shrRange.onclick = () => {
    openSheet('共享哪段时间', [
      { id: 'week', label: '📅 本周（周一至今）' },
      { id: 'lastweek', label: '📅 上周' },
      { id: 'month', label: '📅 本月' },
      { id: 'custom', label: '✏️ 自定义日期' },
    ], shareState.range, (id) => {
      if (id === 'custom') {
        const from = prompt('开始日期（如 2026-11-20）：', shareState.from || todayStr());
        if (!from || !/^\d{4}-\d{2}-\d{2}$/.test(from.trim())) return;
        const to = prompt('结束日期（如 2026-11-27）：', shareState.to || todayStr());
        if (!to || !/^\d{4}-\d{2}-\d{2}$/.test(to.trim())) return;
        shareState.from = from.trim(); shareState.to = to.trim();
      }
      shareState.range = id;
      shrRange.textContent = shareRangeLabel() + ' ▾';
    });
  };
  const shrExport = view.querySelector('#shr-export');
  if (shrExport) shrExport.onclick = () => exportShare(view);
  const shrImport = view.querySelector('#shr-import');
  if (shrImport) shrImport.onclick = () => importShare(view);
  const inst = view.querySelector('#btn-install-now');
  if (inst) inst.onclick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    try { await deferredPrompt.userChoice; } catch (e) { /* ignore */ }
    deferredPrompt = null;
    render();
  };
  const snd = view.querySelector('#sound-toggle');
  if (snd) snd.onclick = () => {
    settings.sound = !settings.sound;
    saveSettings();
    if (settings.sound) sfx('save');
    render();
  };
  const vib = view.querySelector('#vibrate-toggle');
  if (vib) vib.onclick = () => {
    settings.vibrate = !settings.vibrate;
    saveSettings();
    if (settings.vibrate) buzz([30, 40, 30]);
    render();
  };
  view.querySelector('#btn-reload').onclick = async () => {
    toast('深度清理缓存并检查更新…');
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if (window.caches) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch (e) { /* ignore */ }
    setTimeout(() => location.reload(), 400);
  };
  view.querySelector('#btn-sound-test').onclick = () => {
    if (!settings.sound) { toast('音效已关闭，先点上面的开关开启', true); return; }
    sfx('coin');
    buzz([15, 30, 25]);
    setTimeout(() => { sfx('sync'); buzz(20); }, 500);
    setTimeout(() => { sfx('undo'); buzz([12, 20, 12]); }, 1200);
  };
  view.querySelectorAll('[data-ren]').forEach((b) => { b.onclick = () => renameLedger(b.dataset.ren); });
  view.querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => deleteLedger(b.dataset.del); });
  view.querySelectorAll('[data-who]').forEach((b) => {
    b.onclick = () => {
      const L = state.allLedgers.find((x) => x.id === b.dataset.who && !x.deleted);
      if (L) openWhoSheet(L);
    };
  });
  view.querySelectorAll('[data-pedit]').forEach((b) => { b.onclick = () => editPerson(b.dataset.pedit); });
  view.querySelectorAll('[data-gdel]').forEach((b) => { b.onclick = () => deleteGroup(b.dataset.gdel); });
  view.querySelectorAll('[data-gren]').forEach((b) => {
    b.onclick = async () => {
      const G = state.allLedgers.find((x) => x.id === b.dataset.gren && !x.deleted);
      if (!G) return;
      const name = await askInput('分类名称：', G.name, 10);
      if (name !== null && name.trim()) G.name = name.trim().slice(0, 10);
      const icon = await askInput('图标（表情）：', G.icon, 8);
      if (icon !== null && icon.trim()) G.icon = icon.trim().slice(0, 8);
      G.updatedAt = Date.now();
      persist();
      reload();
      scheduleSync();
      toast('已更新分类');
    };
  });
  view.querySelectorAll('[data-pdel]').forEach((b) => { b.onclick = () => deletePerson(b.dataset.pdel); });
  const bap = view.querySelector('#btn-add-person');
  if (bap) bap.onclick = () => addPerson().then(() => render());
  view.querySelectorAll('[data-sexpand]').forEach((b) => {
    b.onclick = () => { setExpand[b.dataset.sexpand] = !setExpand[b.dataset.sexpand]; sfx('tap'); renderSettings(); };
  });
  const ocrTest = view.querySelector('#btn-ocr-test');
  if (ocrTest) ocrTest.onclick = () => { sfx('tap'); testOcrEngine(); };
  const bkExp = view.querySelector('#btn-backup-export');
  if (bkExp) bkExp.onclick = () => { sfx('tap'); backupExport(); };
  const bkImp = view.querySelector('#btn-backup-import');
  if (bkImp) bkImp.onclick = () => { sfx('tap'); backupImport(); };
  const bkCloud = view.querySelector('#btn-backup-cloud');
  if (bkCloud) bkCloud.onclick = () => { sfx('tap'); runCloudBackup(true); };
  const rsCloud = view.querySelector('#btn-restore-cloud');
  if (rsCloud) rsCloud.onclick = () => { sfx('tap'); restoreFromCloud(); };
  const recAdd = view.querySelector('#btn-rec-add');
  if (recAdd) recAdd.onclick = () => { sfx('tap'); addRecurring(); };
  view.querySelectorAll('[data-rec-toggle]').forEach((b) => {
    b.onclick = () => {
      const r = state.allRecurring.find((x) => x.id === b.dataset.recToggle && !x.deleted);
      if (!r) return;
      r.active = r.active === false;
      r.updatedAt = Date.now();
      persist();
      scheduleSync();
      sfx('tap');
      renderSettings();
    };
  });
  view.querySelectorAll('[data-rec-del]').forEach((b) => {
    b.onclick = async () => {
      const r = state.allRecurring.find((x) => x.id === b.dataset.recDel && !x.deleted);
      if (!r) return;
      if (!(await askConfirm(`删除周期账单「${r.name}」？已生成的记录不受影响。`))) return;
      r.deleted = true;
      r.updatedAt = Date.now();
      persist();
      scheduleSync();
      sfx('delete');
      renderSettings();
    };
  });
  view.querySelectorAll('[data-crest]').forEach((b) => {
    b.onclick = () => {
      const c = state.allCategories.find((x) => x.id === b.dataset.crest);
      if (!c) return;
      c.deleted = false;
      delete c.trash;
      delete c.deletedAt;
      c.updatedAt = Date.now();
      persist();
      reload();
      scheduleSync();
      sfx('coin');
      buzz(15);
      toast(`已恢复分类「${c.name}」`);
    };
  });
}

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
  const bareTab = state.tab === 'share' || state.tab === 'set';
  const mainEl = $('#view');
  if (mainEl) mainEl.classList.toggle('share-mode', state.tab === 'share');
  const tb = document.querySelector('.topbar');
  if (tb) tb.style.display = bareTab ? 'none' : '';
  const lr = $('#ledger-row');
  if (lr) lr.style.display = bareTab ? 'none' : '';
  const heroEl = document.querySelector('.hero');
  if (heroEl) heroEl.style.display = bareTab ? 'none' : '';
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

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  if (state.tab === 'set') render();
});
window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  if (state.tab === 'set') render();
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
    if (settings.token) {
      // 已配置同步：先拉云端账本，避免把示例分类播种进已有数据（防止复活）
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
    preloadOcr();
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
