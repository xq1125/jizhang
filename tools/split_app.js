// 把 app.js 按分区标记切成 5 个模块文件（保持原始顺序，跨文件引用都在函数体内，安全）
const fs = require('fs');
const path = require('path');
const dir = 'C:\\Users\\zhengkaiyu01\\Downloads\\jizhang';
const src = fs.readFileSync(path.join(dir, 'app.js'), 'utf8');
const lines = src.split('\n');

function findLine(marker) {
  const i = lines.findIndex((l) => l.indexOf(marker) >= 0);
  if (i < 0) throw new Error('marker not found: ' + marker);
  return i;
}

const cuts = [
  ['app-core.js', 0, findLine('/* ---------------- 账本切换')],
  ['app-nav.js', findLine('/* ---------------- 账本切换'), findLine('/* ---------------- 明细 ')],
  ['app-views.js', findLine('/* ---------------- 明细 '), findLine('/* ---------------- 导出账单')],
  ['app-data.js', findLine('/* ---------------- 导出账单'), findLine('/* ---------------- 渲染入口')],
  ['app-boot.js', findLine('/* ---------------- 渲染入口'), lines.length],
];

for (const [name, a, b] of cuts) {
  const body = lines.slice(a, b).join('\n');
  fs.writeFileSync(path.join(dir, name), body, 'utf8');
  console.log(name, (body.length / 1024).toFixed(1) + 'KB', 'lines', b - a);
}
console.log('总行数核对:', cuts.reduce((s, c) => s + (c[2] - c[1]), 0), 'vs', lines.length);
