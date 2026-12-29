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

/* ---------------- 数据归档 ---------------- */
function archiveCutoff() {
  const d = new Date();
  d.setMonth(d.getMonth() - 12);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-01`;
}
async function runArchive() {
  if (!settings.token) { toast('先配置 GitHub Token', true); return; }
  const cutoff = archiveCutoff();
  /* 公交卡乘车记录保留在主数据里，归档后仍能准确计算余额 */
  const old = state.allRecords.filter((r) => r.date < cutoff && !r.transitCardId);
  if (!old.length) { toast('没有超过 12 个月的数据可归档', true); return; }
  const ok = await askConfirm(`📦 归档 ${old.length} 条 12 个月前（${cutoff.slice(0, 7)} 之前）的记录\n\n主账本瘦身、日常同步更快；\n归档数据可随时"载入"，搜索全时段和年度总结仍包含它们。`);
  if (!ok) return;
  toast('归档上传中…');
  try {
    let existing = [];
    if (settings.archiveGistId) {
      try {
        const d0 = await JZ.readArchive(settings.token, settings.archiveGistId);
        existing = (d0 && d0.records) || [];
      } catch (e) { /* 读不到就重建 */ }
    }
    const map = new Map();
    for (const r of existing) map.set(r.id, r);
    for (const r of old) map.set(r.id, r);
    const merged = Array.from(map.values());
    settings.archiveGistId = await JZ.writeArchive(settings.token, settings.archiveGistId,
      JSON.stringify({ app: 'jizhang-archive', archivedAt: Date.now(), cutoff, records: merged }));
    settings.archiveCount = merged.length;
    saveSettings();
    const ids = new Set(old.map((r) => r.id));
    state.allRecords = state.allRecords.filter((r) => !ids.has(r.id));
    state.archiveRecords = merged;
    persist();
    rebuildMirrors();
    reload();
    scheduleSync();
    sfx('sync');
    buzz([15, 30, 25]);
    toast(`已归档 ${old.length} 条，主账本剩 ${state.allRecords.filter((r) => !r.deleted).length} 条`);
    renderSettings();
  } catch (e) {
    toast('归档失败：' + e.message, true);
    sfx('error');
  }
}
async function loadArchive() {
  if (!settings.archiveGistId) { toast('还没有归档过数据', true); return; }
  if (state.archiveRecords.length) { toast(`归档已载入：${state.archiveRecords.length} 条`); return; }
  toast('载入归档…');
  try {
    const d = await JZ.readArchive(settings.token, settings.archiveGistId);
    state.archiveRecords = (d && d.records) || [];
    toast(`已载入 ${state.archiveRecords.length} 条归档记录（本次会话可用）`);
    sfx('sync');
    renderSettings();
  } catch (e) {
    toast('载入失败：' + e.message, true);
    sfx('error');
  }
}

/* ---------------- 周期账单 ---------------- */
/* 把历史上"同分类+同金额"的旧记录归入周期系列（一次性统一，之后生成不重复） */
function unifyRecurring() {
  let changed = 0;
  for (const r of state.allRecurring) {
    if (r.deleted || r.merged) continue;
    for (const rec of state.allRecords) {
      if (rec.deleted || rec.recSrc) continue;
      if (rec.catId === r.catId && rec.amount === r.amount && rec.type === (r.type || 'expense')) {
        rec.recSrc = r.id;
        rec.updatedAt = Date.now();
        changed += 1;
      }
    }
    r.merged = true;
    r.updatedAt = Date.now();
  }
  if (changed) {
    persist();
    scheduleSync();
    toast(`🔁 已把 ${changed} 笔历史账单归入周期系列`);
  }
}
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
      people: state.allPeople, comments: state.allComments,
      transitTopups: state.allTransitTopups, profile: state.profile,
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
  state.allTransitTopups = JZ.mergeList(state.allTransitTopups, data.transitTopups || []);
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
    people: state.allPeople, comments: state.allComments,
    transitTopups: state.allTransitTopups, profile: state.profile,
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
    state.allTransitTopups = JZ.mergeList(state.allTransitTopups, data.transitTopups || []);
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

const APP_VER = 'v167 · 2026-12-29';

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
      ${L.id === 'main' ? '' : `${whoEnabledFor(L) ? `<button class="mini" data-who="${esc(L.id)}">同行人</button>` : ''}<button class="mini" data-ren="${esc(L.id)}">改名</button><button class="mini danger" data-del="${esc(L.id)}">删除</button>`}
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
  const recStats = {};
  for (const rec of state.allRecords) {
    if (rec.deleted || !rec.recSrc) continue;
    const s = recStats[rec.recSrc] || (recStats[rec.recSrc] = { n: 0, amt: 0 });
    s.n += 1; s.amt += rec.amount;
  }
  const recActive = state.allRecurring.filter((r) => !r.deleted);
  const recRows = recActive.map((r) => {
    const s = recStats[r.id] || { n: 0, amt: 0 };
    return `
    <div class="mrow">
      <span class="mico">${esc(r.catIcon)}</span>
      <span class="mname">${esc(r.name)}<em>¥${fmt(r.amount)} · 每月${r.day}号${r.active === false ? ' · 已暂停' : ''} · 累积 ${s.n} 笔 ¥${fmt(s.amt)}</em></span>
      <button class="mini" data-rec-toggle="${esc(r.id)}">${r.active === false ? '启用' : '暂停'}</button>
      <button class="mini danger" data-rec-del="${esc(r.id)}">删除</button>
    </div>`;
  }).join('') || '<div class="dp-empty">还没有周期账单</div>';
  initExportState();
  view.innerHTML = `
    ${transitSettingsHtml()}
    <div class="card">
      <div class="chart-title">周期账单</div>
      ${recRows}
      <button class="mini" id="btn-rec-add" style="margin-top:8px">＋ 新建周期账单</button>
    </div>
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
      <div class="chart-title">备份保险箱</div>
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
      <div class="chart-title">数据归档</div>
      <div class="set-row"><div class="set-k">归档状态</div><div class="set-v">${settings.archiveGistId ? `已归档 ${settings.archiveCount} 条${state.archiveRecords.length ? ' · 本次已载入' : ''}` : '未归档'}</div></div>
      <div style="display:flex;gap:10px;margin-top:4px">
        <button class="mini" id="btn-archive-run" style="flex:1">📦 归档12个月前</button>
        <button class="mini" id="btn-archive-load" style="flex:1">📥 载入归档</button>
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
  const archRun = view.querySelector('#btn-archive-run');
  if (archRun) archRun.onclick = () => { sfx('tap'); runArchive(); };
  const archLoad = view.querySelector('#btn-archive-load');
  if (archLoad) archLoad.onclick = () => { sfx('tap'); loadArchive(); };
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
  bindTransitSettings(view);
}

