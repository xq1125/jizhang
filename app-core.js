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
      transitTopups: Array.isArray(d.transitTopups) ? d.transitTopups : [],
      profile: d.profile && typeof d.profile === 'object' ? d.profile : {},
    };
  } catch (e) { return { records: [], categories: [], ledgers: [], people: [], comments: [], recurring: [], transitTopups: [], profile: {} }; }
}
function persist() {
  try {
    localStorage.setItem(LS_DATA, JSON.stringify({
      records: state.allRecords, categories: state.allCategories,
      ledgers: state.allLedgers, people: state.allPeople, comments: state.allComments,
      recurring: state.allRecurring, transitTopups: state.allTransitTopups, profile: state.profile,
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
  s.archiveGistId = s.archiveGistId || '';
  s.archiveCount = s.archiveCount || 0;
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
  allTransitTopups: [],
  archiveRecords: [],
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
  state.allTransitTopups = d.transitTopups;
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
    const local = {
      records: state.allRecords, categories: state.allCategories, ledgers: state.allLedgers,
      people: state.allPeople, comments: state.allComments, recurring: state.allRecurring,
      transitTopups: state.allTransitTopups, profile: state.profile,
    };
    const res = await JZ.syncNow(settings, local);
    settings.gistId = res.gistId;
    settings.lastSync = Date.now();
    settings.lastError = '';
    saveSettings();
    /* 关键：网络等待期间用户可能又记了账——把同步结果与"当前活数据"二次合并，
       窗口期新增/修改的记录（updatedAt 更新）绝不丢失，并自动补传 */
    const mRecords = JZ.mergeList(state.allRecords, res.records);
    const mCats = JZ.mergeList(state.allCategories, res.categories);
    const mLeds = JZ.mergeList(state.allLedgers, res.ledgers || []);
    const mPpl = JZ.mergeList(state.allPeople, res.people || []);
    const mCmt = JZ.mergeList(state.allComments, res.comments || []);
    const mRec = JZ.mergeList(state.allRecurring, res.recurring || []);
    const mTopups = JZ.mergeList(state.allTransitTopups, res.transitTopups || []);
    const lateData = mRecords.length !== res.records.length || mCats.length !== res.categories.length
      || mLeds.length !== (res.ledgers || []).length || mPpl.length !== (res.people || []).length
      || mCmt.length !== (res.comments || []).length || mRec.length !== (res.recurring || []).length
      || mTopups.length !== (res.transitTopups || []).length;
    state.allRecords = mRecords;
    state.allCategories = mCats;
    state.allLedgers = mLeds;
    state.allPeople = mPpl;
    state.allComments = mCmt;
    state.allRecurring = mRec;
    state.allTransitTopups = mTopups;
    if (res.profile && (!state.profile || (res.profile.updatedAt || 0) > (state.profile.updatedAt || 0))) state.profile = res.profile;
    persist();
    reload();
    if (lateData) scheduleSync(); // 把窗口期新增的数据补传上云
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
  const src = state.archiveRecords.length ? state.allRecords.concat(state.archiveRecords) : state.allRecords;
  const rs = src.filter((r) => !r.deleted && !r.mirror && (r.ledgerId || 'main') === 'main' && r.date >= from && r.date <= to);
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

/* 统计页范围：月模式取顶部所选月份，年模式取该月所在年份，全部模式覆盖记账以来 */
function statsPeriodRange() {
  if (state.statsMode === 'all') return ['2000-01-01', '2099-12-31'];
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
    $('.hero-k').textContent = state.statsMode === 'year' ? `${state.month.slice(0, 4)}年支出` : state.statsMode === 'all' ? '记账以来支出' : `${Number(state.month.slice(5, 7))}月支出`;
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
      hw.innerHTML = `<div class="seg-toggle seg3 ${state.statsMode === 'year' ? 'right' : state.statsMode === 'all' ? 'right2' : ''}" id="hp-seg">
        <span class="seg-knob"></span>
        <button class="seg-opt ${state.statsMode === 'month' ? 'on' : ''}" data-smode="month">月份</button>
        <button class="seg-opt ${state.statsMode === 'year' ? 'on' : ''}" data-smode="year">年份</button>
        <button class="seg-opt ${state.statsMode === 'all' ? 'on' : ''}" data-smode="all">全部</button>
      </div>`;
      hw.hidden = false;
      hw.onclick = null;
      hw.querySelectorAll('[data-smode]').forEach((b) => {
        b.onclick = () => {
          if (state.statsMode === b.dataset.smode) return;
          state.statsMode = b.dataset.smode;
          sfx('tap');
          buzz(8);
          const seg = hw.querySelector('#hp-seg');
          seg.classList.toggle('right', state.statsMode === 'year');
          seg.classList.toggle('right2', state.statsMode === 'all');
          setTimeout(() => render(), 240);
        };
      });
    } else {
      const curL = state.allLedgers.find((L) => L.id === state.ledgerId && !L.deleted);
      const isSub = curL && curL.id !== 'main' && whoEnabledFor(curL);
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
      openSheet('这个分类里的小账本要"同行人"功能吗？（像旅游那样标记和谁一起）', [
        { id: 'yes', label: '👥 要（默认，适合旅行/聚会类）' },
        { id: 'no', label: '🚫 不要（适合游戏/奶茶类）' },
      ], 'yes', (wv) => {
        G.whoOn = wv === 'yes';
        finish();
      });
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
  const whoBtn = whoEnabledFor(x.L)
    ? `<button class="who-btn" data-who-for="${esc(x.L.id)}" title="同行人">${whoNames ? '✏️' : '👥+'}</button>`
    : '';
  return `<div class="rrow" data-gledger="${esc(x.L.id)}">
    <span class="rico">${esc(x.L.icon)}</span>
    <span class="rmid"><div class="rname">${esc(x.L.name)}</div>
      <div class="rnote">${x.n} 笔${whoNames ? ' · 👥 ' + esc(whoNames) : ''}</div></span>
    ${whoBtn}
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
/* 同行人功能开关：仅账本式分组的子账本与独立小账本启用；主账本/游戏/账条式分组不启用 */
function whoEnabledFor(L) {
  if (!L || L.id === 'main' || L.builtin) return false;
  const gk = L.group;
  if (!gk || gk === 'travel' || gk === 'offline' || gk === 'others') return true;
  const G = state.allLedgers.find((x) => x.id === gk && !x.deleted);
  return G ? G.whoOn !== false : true;
}
function ledgerWhoIds(L) {  if (L.whoIds && L.whoIds.length) return L.whoIds.filter((id) => personById(id));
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

/* ---------------- 通用品牌账条（奶茶等按备注店名分组） ---------------- */
const NON_BRANDS = ['通识教育超市', '无印良品', '嘉慧园', '侧门', '请姐姐喝一杯', '万象城', '阿萨姆'];
/* 同一店家的不同写法归一：短名/变体 → 正式名 */
const BRAND_ALIAS = { '李山山': '李山山茶室', '李山山茶事': '李山山茶室', 'Coco': 'CoCo都可', 'coco': 'CoCo都可', '都可': 'CoCo都可', '罐罐酸奶': '酸奶罐罐', '珍珠煲': '珠公煲', '椰子水': '三号椰' };
function noteBrand(r) {
  const n = String(r.note || '').trim();
  if (!n) return '其他';
  for (const nb of NON_BRANDS) {
    if (n.startsWith(nb)) return '其他';
  }
  const m = n.match(/^[^\s\-—/（()）,，、+]{1,8}/);
  const tok = m ? m[0] : n.slice(0, 8);
  return BRAND_ALIAS[tok] || tok;
}
function catGroups(G) {
  const m = new Map();
  for (const r of state.allRecords) {
    if (r.deleted || r.mirror || r.catId !== G.catId || r.type !== 'expense') continue;
    const key = G.catId === GAME_CAT_ID ? gameOf(r) : noteBrand(r);
    const e = m.get(key) || { name: key, amount: 0, count: 0 };
    e.amount += r.amount; e.count += 1; m.set(key, e);
  }
  return Array.from(m.values()).sort((a, b) => b.amount - a.amount || b.count - a.count);
}
function brandCardHtml(g, icon) {
  return `<div class="rrow" data-game="${esc(g.name)}">
    <span class="rico">${esc(icon)}</span>
    <span class="rmid"><div class="rname">${esc(g.name)}</div><div class="rnote">${g.count} 次</div></span>
    <span class="ramt expense">¥${fmt(g.amount)}</span>
  </div>`;
}

