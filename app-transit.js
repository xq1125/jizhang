/* ---------------- 公交卡 ---------------- */
/* 充值只进入公交卡流水，不进总账；乘车扣款记成主账本的一笔普通支出。
   余额 = 有效充值合计 - 有效乘车扣款合计，因此删除/修改记录后余额会自动跟着变。 */
const TRANSIT_CARD_ID = 'default';

function transitMoney(cents) {
  return (cents < 0 ? '-¥' : '¥') + fmt(Math.abs(cents));
}

function transitTopupRows() {
  return (state.allTransitTopups || []).filter((t) => !t.deleted);
}

function transitRideRows() {
  return state.allRecords.filter((r) => !r.deleted && r.type === 'expense'
    && r.transitCardId === TRANSIT_CARD_ID);
}

function transitBalance() {
  let cents = 0;
  for (const t of transitTopupRows()) cents += t.amount;
  for (const r of transitRideRows()) cents -= r.amount;
  return cents;
}

function transitHistoryRows() {
  const rows = [];
  for (const t of transitTopupRows()) {
    rows.push({ id: t.id, kind: 'topup', amount: t.amount, date: t.date,
      note: t.note || '公交卡充值', updatedAt: t.updatedAt || 0 });
  }
  for (const r of transitRideRows()) {
    rows.push({ id: r.id, kind: 'ride', amount: r.amount, date: r.date,
      note: r.note || '公交卡乘车', updatedAt: r.updatedAt || 0 });
  }
  return rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1
    : (b.updatedAt || 0) - (a.updatedAt || 0)));
}

function transitSettingsHtml() {
  const bal = transitBalance();
  const rows = transitHistoryRows();
  return `<div class="card transit-card" id="transit-card">
    <div class="chart-title">🚌 公交卡</div>
    <div class="transit-balance">
      <span class="transit-balance-k">当前余额</span>
      <b class="transit-balance-v${bal < 0 ? ' neg' : ''}" id="transit-balance">${transitMoney(bal)}</b>
    </div>
    <div class="transit-actions">
      <button class="btn-primary" id="btn-transit-topup">＋ 充值</button>
      <button class="btn-ghost" id="btn-transit-ride">🚌 乘车扣款</button>
    </div>
    <div class="set-help transit-help">充值只记录在公交卡流水，不计入总账；乘车时再按实际扣款金额计入当天的支出。</div>
    <button class="transit-history-btn" id="btn-transit-history">
      <span class="th-left"><b>公交卡流水</b><em>${rows.length ? `共 ${rows.length} 笔` : '暂无记录'}</em></span>
      <span class="th-right">查看全部 ›</span>
    </button>
  </div>`;
}

function transitExpenseCategory() {
  const cats = state.categories.filter((c) => c.type === 'expense' && c.id !== SYS_HUIZONG.id);
  return cats.find((c) => /交通|出行|公交|地铁/.test(c.name || '')) || cats[0] || null;
}

function ensureTransitExpenseCategory() {
  let cat = transitExpenseCategory();
  if (cat) return cat;
  cat = { id: genId(), name: '交通', type: 'expense', icon: '🚌', updatedAt: Date.now(), deleted: false };
  state.allCategories.push(cat);
  state.categories.push(cat);
  return cat;
}

function parseTransitAmount(raw) {
  let s = String(raw || '').trim();
  const calc = typeof calcExpr === 'function' ? calcExpr(s) : null;
  if (calc != null) s = String(calc);
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return cents >= 0 ? cents : null;
}

function openTransitForm(kind) {
  if (document.querySelector('.transit-sheet-mask')) return;
  const isTopup = kind === 'topup';
  const startBal = transitBalance();
  const mask = document.createElement('div');
  mask.className = 'sheet-mask transit-sheet-mask';
  const sheet = document.createElement('div');
  sheet.className = 'sheet transit-sheet';
  mask.appendChild(sheet);
  document.body.appendChild(mask);
  requestAnimationFrame(() => mask.classList.add('show'));
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => {
    document.removeEventListener('keydown', onKey);
    mask.classList.remove('show');
    setTimeout(() => mask.remove(), 200);
  };
  document.addEventListener('keydown', onKey);
  mask.onclick = (e) => { if (e.target === mask) close(); };

  sheet.innerHTML = `
    <div class="sheet-title">${isTopup ? '💳 公交卡充值' : '🚌 公交卡乘车扣款'}</div>
    <div class="transit-form">
      <div class="transit-form-bal">当前余额 <b>${transitMoney(startBal)}</b></div>
      <div class="amount-row transit-amount-row">
        <span class="yen">¥</span>
        <input id="transit-amount" inputmode="decimal" autocomplete="off" placeholder="输入金额" autofocus>
      </div>
      <div class="frow"><span class="fk">日期</span><input type="date" id="transit-date" value="${todayStr()}"></div>
      <div class="frow"><span class="fk">备注</span><input id="transit-note" maxlength="60" placeholder="${isTopup ? '选填，如：首次充值' : '选填，如：地铁 2 号线'}"></div>
      <div class="transit-preview" id="transit-preview">输入金额后预览${isTopup ? '充值' : '扣款'}后的余额</div>
      <div class="edit-actions">
        <button class="btn-ghost" id="transit-cancel">取消</button>
        <button class="btn-primary" id="transit-save">${isTopup ? '确认充值' : '确认扣款'}</button>
      </div>
      <div class="set-help transit-form-help">${isTopup
        ? '充值当天只记录公交卡流水，不会增加当天支出；以后乘车扣款时才计入当天总账。'
        : '这笔扣款会按上面的日期记入主账本「交通」分类，同时从公交卡余额中扣除。'}</div>
    </div>`;

  const amtEl = sheet.querySelector('#transit-amount');
  const dateEl = sheet.querySelector('#transit-date');
  const noteEl = sheet.querySelector('#transit-note');
  const preview = sheet.querySelector('#transit-preview');
  const saveBtn = sheet.querySelector('#transit-save');
  const updatePreview = () => {
    const cents = parseTransitAmount(amtEl.value);
    if (cents == null) {
      preview.textContent = `当前余额 ${transitMoney(startBal)} · 输入金额后预览`;
      preview.classList.remove('neg');
      return;
    }
    const after = startBal + (isTopup ? cents : -cents);
    preview.textContent = `${isTopup ? '充值' : '扣款'}后余额 ${transitMoney(after)}${after < 0 ? '（余额不足）' : ''}`;
    preview.classList.toggle('neg', after < 0);
  };
  amtEl.oninput = () => { sfx('key'); updatePreview(); };
  amtEl.onblur = () => {
    const cents = parseTransitAmount(amtEl.value);
    if (cents != null) { amtEl.value = (cents / 100).toFixed(2).replace(/\.00$/, ''); updatePreview(); }
  };
  amtEl.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); saveBtn.click(); } };
  sheet.querySelector('#transit-cancel').onclick = close;

  saveBtn.onclick = () => {
    const cents = parseTransitAmount(amtEl.value);
    if (cents == null) { toast('请输入正确的金额（0 或更大，最多两位小数）', true); amtEl.focus(); return; }
    const date = dateEl.value;
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('请选择日期', true); return; }
    const note = noteEl.value.trim().slice(0, 60);
    const now = Date.now();
    if (isTopup) {
      const rec = { id: genId(), amount: cents, date,
        note: note || '公交卡充值', updatedAt: now, deleted: false };
      state.allTransitTopups.push(rec);
      if (!persist()) { state.allTransitTopups = state.allTransitTopups.filter((x) => x.id !== rec.id); return; }
      const after = transitBalance();
      close();
      reload();
      scheduleSync();
      sfx('coin');
      buzz([15, 30, 25]);
      toastUndo(`已充值 ¥${fmt(cents)}，公交卡余额 ${transitMoney(after)}`, '撤销', () => {
        const cur = state.allTransitTopups.find((x) => x.id === rec.id);
        if (cur) { cur.deleted = true; cur.updatedAt = Date.now(); }
        persist();
        reload();
        scheduleSync();
      });
    } else {
      const cat = ensureTransitExpenseCategory();
      const rec = { id: genId(), ledgerId: 'main', type: 'expense', amount: cents,
        catId: cat.id, catName: cat.name, catIcon: cat.icon, date,
        note: note || '公交卡乘车', updatedAt: now, deleted: false, transitCardId: TRANSIT_CARD_ID };
      state.allRecords.push(rec);
      if (!persist()) { state.allRecords = state.allRecords.filter((x) => x.id !== rec.id); return; }
      const after = transitBalance();
      close();
      reload();
      scheduleSync();
      sfx('coin');
      buzz([15, 30, 25]);
      toastUndo(`已扣款 ¥${fmt(cents)}，计入 ${dayLabel(date)} 支出，余额 ${transitMoney(after)}`, '撤销', () => {
        const cur = state.allRecords.find((x) => x.id === rec.id);
        if (cur) { cur.deleted = true; cur.updatedAt = Date.now(); }
        persist();
        reload();
        scheduleSync();
      });
    }
  };
  updatePreview();
}

function bindTransitSettings(view) {
  const topupBtn = view.querySelector('#btn-transit-topup');
  if (topupBtn) topupBtn.onclick = () => { sfx('tap'); openTransitForm('topup'); };
  const rideBtn = view.querySelector('#btn-transit-ride');
  if (rideBtn) rideBtn.onclick = () => { sfx('tap'); openTransitForm('ride'); };
  const historyBtn = view.querySelector('#btn-transit-history');
  if (historyBtn) historyBtn.onclick = () => { sfx('tap'); openTransitHistory(); };
}

async function deleteTransitRecord(id, kind, redraw) {
  const rec = kind === 'topup'
    ? state.allTransitTopups.find((x) => x.id === id && !x.deleted)
    : state.allRecords.find((x) => x.id === id && !x.deleted && x.transitCardId === TRANSIT_CARD_ID);
  if (!rec) return;
  const msg = kind === 'topup'
    ? `删除这笔公交卡充值 ¥${fmt(rec.amount)}？\n删除后余额会减少 ¥${fmt(rec.amount)}。`
    : `删除这笔乘车扣款 ¥${fmt(rec.amount)}？\n删除后余额会增加 ¥${fmt(rec.amount)}，当天的支出合计也会减少。`;
  if (!(await askConfirm(msg))) return;
  rec.deleted = true;
  rec.updatedAt = Date.now();
  persist();
  reload();
  scheduleSync();
  sfx('delete');
  buzz([25, 40, 25]);
  if (redraw) redraw();
  toastUndo('已删除公交卡记录', '撤销', () => {
    const cur = kind === 'topup'
      ? state.allTransitTopups.find((x) => x.id === id)
      : state.allRecords.find((x) => x.id === id);
    if (cur) { cur.deleted = false; cur.updatedAt = Date.now(); }
    persist();
    reload();
    scheduleSync();
    if (redraw) redraw();
  });
}

function openTransitHistory() {
  if (document.querySelector('.transit-history-mask')) return;
  const mask = document.createElement('div');
  mask.className = 'sheet-mask transit-history-mask';
  const sheet = document.createElement('div');
  sheet.className = 'sheet transit-history-sheet';
  mask.appendChild(sheet);
  document.body.appendChild(mask);
  requestAnimationFrame(() => mask.classList.add('show'));
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => {
    document.removeEventListener('keydown', onKey);
    mask.classList.remove('show');
    setTimeout(() => mask.remove(), 200);
  };
  document.addEventListener('keydown', onKey);
  mask.onclick = (e) => { if (e.target === mask) close(); };
  const draw = () => {
    const rows = transitHistoryRows();
    const list = rows.map((t) => `
      <div class="transit-log ${t.kind}">
        <span class="transit-log-ico">${t.kind === 'topup' ? '＋' : '🚌'}</span>
        <span class="transit-log-mid">
          <b>${t.kind === 'topup' ? '充值' : '乘车扣款'}</b>
          <em>${esc(t.date)}${t.note ? ' · ' + esc(t.note) : ''}</em>
        </span>
        <span class="transit-log-amt ${t.kind}">${t.kind === 'topup' ? '+' : '-'}¥${fmt(t.amount)}</span>
        <button class="mini transit-log-del" data-transit-del="${esc(t.id)}" data-transit-kind="${t.kind}" title="删除这笔公交卡记录">删除</button>
      </div>`).join('') || '<div class="dp-empty">还没有公交卡记录</div>';
    sheet.innerHTML = `
      <div class="sheet-title">🚌 公交卡流水</div>
      <div class="transit-history-sum">当前余额 <b>${transitMoney(transitBalance())}</b><span>共 ${rows.length} 笔</span></div>
      <div class="transit-log-list transit-history-list">${list}</div>
      <button class="sheet-cancel" id="th-close">关闭</button>`;
    sheet.querySelector('#th-close').onclick = close;
    sheet.querySelectorAll('[data-transit-del]').forEach((b) => {
      b.onclick = async (e) => {
        e.stopPropagation();
        await deleteTransitRecord(b.dataset.transitDel, b.dataset.transitKind, () => {
          if (mask.isConnected) draw();
        });
      };
    });
  };
  draw();
}
