/* 公交卡同步单元测试：用内存假 Gist 验证创建、双向合并、旧云端数据兼容和删除墓碑。 */
const JZ = require('../sync.js');

const fails = [];
function check(name, cond, extra) {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra !== undefined ? ' | ' + JSON.stringify(extra) : ''));
  if (!cond) fails.push(name);
}

const store = new Map();
let nextId = 1;
global.fetch = async (url, opts = {}) => {
  const method = (opts.method || 'GET').toUpperCase();
  const u = String(url);
  if (u.endsWith('/gists?per_page=100')) {
    return new Response(JSON.stringify(Array.from(store.values()).map((g) => ({ id: g.id, files: g.files }))), { status: 200 });
  }
  if (u.endsWith('/gists') && method === 'POST') {
    const body = JSON.parse(opts.body);
    const id = 'mock-gist-' + (nextId++);
    store.set(id, { id, ...body });
    return new Response(JSON.stringify({ id }), { status: 201 });
  }
  const m = u.match(/\/gists\/([^/?]+)$/);
  if (m) {
    const id = decodeURIComponent(m[1]);
    const g = store.get(id);
    if (!g) return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    if (method === 'GET') return new Response(JSON.stringify(g), { status: 200 });
    if (method === 'PATCH') {
      const body = JSON.parse(opts.body);
      g.files = { ...g.files, ...body.files };
      return new Response(JSON.stringify(g), { status: 200 });
    }
  }
  return new Response(JSON.stringify({ message: 'unexpected ' + method + ' ' + u }), { status: 500 });
};

const token = 'mock-token';
const base = { records: [], categories: [], ledgers: [], people: [], comments: [], recurring: [] };
const topup = (id, amount, ts, deleted = false) => ({ id, amount, date: '2026-12-29', note: '充值', updatedAt: ts, deleted });

(async () => {
  const rA = await JZ.syncNow({ token, gistId: '' }, { ...base, transitTopups: [topup('top-a', 10000, 100)] });
  check('首次同步创建账本并保留充值', rA.created && rA.transitTopups.length === 1 && rA.transitTopups[0].id === 'top-a', rA);
  const gistId = rA.gistId;

  const rB = await JZ.syncNow({ token, gistId: '' }, { ...base, transitTopups: [topup('top-b', 5000, 200)] });
  check('第二台设备自动找到同一账本', rB.gistId === gistId, rB.gistId);
  check('第二台设备合并两台设备的充值', rB.transitTopups.length === 2 && rB.transitTopups.some((x) => x.id === 'top-a') && rB.transitTopups.some((x) => x.id === 'top-b'), rB.transitTopups);

  const rA2 = await JZ.syncNow({ token, gistId }, { ...base, transitTopups: rA.transitTopups });
  check('第一台设备拿到第二台设备的充值', rA2.transitTopups.some((x) => x.id === 'top-b'), rA2.transitTopups);

  const legacy = { ...base, version: 2 };
  store.get(gistId).files['jizhang-ledger.json'].content = JSON.stringify(legacy);
  const rLegacy = await JZ.syncNow({ token, gistId }, { ...base, transitTopups: [topup('top-local', 800, 300)] });
  check('旧版云端数据没有 transitTopups 时仍能同步', rLegacy.transitTopups.length === 1 && rLegacy.transitTopups[0].id === 'top-local', rLegacy.transitTopups);
  const saved = JSON.parse(store.get(gistId).files['jizhang-ledger.json'].content);
  check('同步写回后云端包含 transitTopups', Array.isArray(saved.transitTopups) && saved.transitTopups[0].id === 'top-local', saved.transitTopups);

  const deleted = { ...rLegacy.transitTopups[0], deleted: true, updatedAt: 500 };
  const rDel = await JZ.syncNow({ token, gistId }, { ...base, transitTopups: [deleted] });
  check('充值删除标记可同步', rDel.transitTopups.length === 1 && rDel.transitTopups[0].deleted === true, rDel.transitTopups);

  console.log('RESULT', fails.length ? 'FAILED: ' + fails.join(', ') : 'OK');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error('FATAL', e.stack || e.message); process.exit(1); });
