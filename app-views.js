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
  /* 全时段开关：整个列表范围扩展到记账的所有时间（含已载入归档） */
  if (state.searchAll) {
    if (state.ledgerId === VIRTUAL_GAMES) {
      recs = state.allRecords.filter((r) => !r.deleted && !r.mirror && r.catId === GAME_CAT_ID);
    } else {
      const L = state.allLedgers.find((x) => x.id === state.ledgerId && !x.deleted);
      recs = L ? recordsOfLedger(L) : state.allRecords.filter((r) => !r.deleted && !r.mirror && (r.ledgerId || 'main') === 'main');
      if (state.archiveRecords.length) {
        const ar = state.archiveRecords.filter((r) => !r.deleted && !r.mirror && (
          state.ledgerId === 'main'
            ? (r.ledgerId || 'main') === 'main'
            : ((r.ledgerId || 'main') === state.ledgerId || ((r.ledgerId || 'main') === 'main' && r.tripId === state.ledgerId))
        ));
        recs = recs.concat(ar);
      }
    }
    recs = recs.slice().sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id.localeCompare(a.id)));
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
    filterBar = `<div class="day-filter"><span>${c ? esc(c.icon) + ' ' + esc(c.name) : '分类'} · ${state.searchAll ? '全部时间' : monthLabel(state.month)}明细</span>
      <button id="clear-cat">全部 ✕</button></div>`;
  }
  if (state.search && state.search.trim()) {
    const q = state.search.trim().toLowerCase();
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
        : state.ledgerId === 'main' ? (state.searchAll ? '全部时间' : monthLabel(state.month)) + '还没有记录<br>去「记一笔」开始吧'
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
const setExpand = { ledgers: false, people: false, transit: false };

function renderStats() {
  const view = $('#view');
  const main = state.ledgerId === 'main';
  let pFrom = ''; let pTo = '';
  if (main) [pFrom, pTo] = statsPeriodRange();
  const isYear = main && state.statsMode === 'year';
  const isAll = main && state.statsMode === 'all';
  const s = main ? statsForRange(pFrom, pTo) : state.stats;
  const grpS = asGroup(state.ledgerId);
  const expCats = state.ledgerId === VIRTUAL_GAMES
    ? gameGroups().map((g) => ({ name: g.name, icon: '🎮', type: 'expense', amount: g.amount, count: g.count }))
    : grpS && grpS.kind === 'cat'
      ? catGroups(grpS).map((g) => ({ name: g.name, icon: grpS.icon, type: 'expense', amount: g.amount, count: g.count }))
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
      <div class="chart-title">${main ? (isYear || isAll ? '月度' : '每日') : '月度'}收支（<span style="color:#e5484d">■ 支出</span> / <span style="color:#30a46c">■ 收入</span>）</div>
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
    ${isAll ? `<div class="card">
      <div class="chart-title">🗓 记账以来总结${s.byMonth.length ? '（' + s.byMonth[0].month.replace('-', '年') + '月 ~ ' + s.byMonth[s.byMonth.length - 1].month.replace('-', '年') + '月）' : ''}</div>
      <div class="sum-grid">
        <div><span>总支出</span><b>¥${fmt(s.expense)}</b></div>
        <div><span>总收入</span><b>¥${fmt(s.income)}</b></div>
        <div><span>净结余</span><b>¥${fmt(s.net)}</b></div>
        <div><span>记账笔数</span><b>${s.count} 笔</b></div>
        <div><span>覆盖月份</span><b>${s.byMonth.length} 个月</b></div>
        <div><span>月均支出</span><b>¥${fmt(s.byMonth.length ? Math.round(s.expense / s.byMonth.length) : 0)}</b></div>
        <div><span>最大分类</span><b>${s.byCategory[0] ? s.byCategory[0].icon + ' ' + s.byCategory[0].name + ' ¥' + fmt(s.byCategory[0].amount) : '—'}</b></div>
        <div><span>最贵的一天</span><b>${s.topDay ? s.topDay.date.slice(5).replace('-', '月') + '日 ¥' + fmt(s.topDay.expense) : '—'}</b></div>
      </div>
      <div class="legend" style="margin-top:6px">${(() => {
        const ym = {};
        for (const b of s.byMonth) { const y = b.month.slice(0, 4); ym[y] = (ym[y] || 0) + b.expense; }
        return Object.keys(ym).sort().map((y) => `<div class="legend-line"><span class="l-name">${y} 年</span><span class="l-val">¥${fmt(ym[y])}</span></div>`).join('');
      })()}</div>
    </div>` : ''}
    ${incCats.length ? `<div class="card"><div class="chart-title">收入分类</div><div class="legend">${legend(incCats, s.income, "inc")}</div></div>` : ''}`;

  let cols;
  if (main && isAll) {
    cols = s.byMonth.map((b) => ({
      label: b.month.slice(2).replace('-', '/'),
      tipDate: b.month.replace('-', '年') + '月',
      exp: b.expense, inc: b.income,
      tick: b.month.slice(5) === '01' || b.month === s.byMonth[s.byMonth.length - 1].month,
    }));
  } else if (main && isYear) {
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

