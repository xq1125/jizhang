# -*- coding: utf-8 -*-
"""低保真线框 SVG：读取真实账本（只读 raw URL），生成 5 个主要页面的灰阶线框图"""
import io, sys, json, urllib.request, collections
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

RAW = "https://gist.githubusercontent.com/xq1125/e6d3da2471360e838a88d8da7c8fcb84/raw/jizhang-ledger.json"
d = json.loads(urllib.request.urlopen(RAW, timeout=60).read().decode())
recs = [r for r in d["records"] if not r.get("deleted") and not r.get("mirror")]
ledgers = {L["id"]: L for L in d["ledgers"] if not L.get("deleted")}
cats = [c for c in d["categories"] if not c.get("deleted")]
profile = d.get("profile") or {}
recurring = [r for r in (d.get("recurring") or []) if not r.get("deleted")]
TODAY = "2026-12-02"
MONTH = TODAY[:7]

def fmt(cents):
    return "{:,.2f}".format(cents / 100)

mrecs = [r for r in recs if r["date"].startswith(MONTH) and (r.get("ledgerId") or "main") == "main"]
mexp = sum(r["amount"] for r in mrecs if r["type"] == "expense")
minc = sum(r["amount"] for r in mrecs if r["type"] == "income")
bycat = collections.Counter()
for r in mrecs:
    if r["type"] == "expense":
        bycat[r.get("catName", "?")] += r["amount"]
top5 = bycat.most_common(5)
travels = [(L, sum(r["amount"] for r in recs if r.get("tripId") == L["id"] or r.get("ledgerId") == L["id"]))
           for L in ledgers.values() if L.get("group") == "travel"]
travels.sort(key=lambda t: -t[1])
today_recs = [r for r in recs if r["date"] == TODAY and (r.get("ledgerId") or "main") == "main"]
daymap = collections.defaultdict(int)
for r in mrecs:
    daymap[int(r["date"][8:10])] += (r["amount"] if r["type"] == "expense" else -r["amount"])

# ---------- 线框绘制工具 ----------
INK = "#3a3d45"; GRAY = "#8a8f99"; BOX = "#c3c8d2"; FILL = "#eef0f4"; FILL2 = "#e2e5ea"
class W:
    def __init__(s, w=400, h=860):
        s.o = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" font-family="Microsoft YaHei, sans-serif">' % (w, h)]
        s.o.append('<rect width="%d" height="%d" fill="#fff"/>' % (w, h))
    def box(s, x, y, w, h, fill="none", rx=8, dash=False):
        da = ' stroke-dasharray="4 3"' if dash else ''
        s.o.append('<rect x="%d" y="%d" width="%d" height="%d" rx="%d" fill="%s" stroke="%s" stroke-width="1.4"%s/>' % (x, y, w, h, rx, fill, BOX, da))
    def line(s, x1, y1, x2, y2, c=BOX):
        s.o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="1.2"/>' % (x1, y1, x2, y2, c))
    def circ(s, cx, cy, r, label="", fill=FILL):
        s.o.append('<circle cx="%d" cy="%d" r="%d" fill="%s" stroke="%s" stroke-width="1.4"/>' % (cx, cy, r, fill, BOX))
        if label:
            s.o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="1.2"/>' % (cx - r * .6, cy - r * .6, cx + r * .6, cy + r * .6, GRAY))
            s.o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="1.2"/>' % (cx + r * .6, cy - r * .6, cx - r * .6, cy + r * .6, GRAY))
    def t(s, x, y, txt, size=12, c=INK, anchor="start", bold=False):
        fw = ' font-weight="700"' if bold else ''
        s.o.append('<text x="%d" y="%d" font-size="%d" fill="%s" text-anchor="%s"%s>%s</text>' % (x, y, size, c, anchor, fw, txt))
    def bar(s, x, y, w, h=8, fill=FILL2):
        s.o.append('<rect x="%d" y="%d" width="%d" height="%d" rx="4" fill="%s"/>' % (x, y, w, h, fill))
    def tabbar(s):
        s.line(0, 812, 400, 812)
        for i, lb in enumerate(["记一笔", "统计", "共享", "设置"]):
            s.circ(50 + i * 100, 832, 9)
            s.t(50 + i * 100, 852, lb, 9, GRAY, "middle")
    def top(s):
        s.circ(28, 30, 13)
        s.t(50, 27, profile.get("name", "我"), 12, INK, bold=True)
        s.t(50, 41, profile.get("sign", "")[:14], 9, GRAY)
        s.box(352, 18, 34, 24, rx=12)
        s.t(369, 34, "✎", 12, GRAY, "middle")
    def save(s, path):
        s.o.append('</svg>')
        open(path, "w", encoding="utf-8").write("\n".join(s.o))
        print("ok", path)

BASE = r"C:\Users\zhengkaiyu01\Downloads\jizhang\低保真"
import os
os.makedirs(BASE, exist_ok=True)

# ---------- 1 记一笔（日历） ----------
w = W()
w.top()
w.t(20, 74, "‹  2026年12月 ▾  ›", 14, INK, bold=True)
w.box(300, 60, 44, 20, rx=10); w.t(322, 74, "本月", 10, GRAY, "middle")
w.box(352, 60, 40, 20, rx=10); w.t(372, 74, "已同步", 8, GRAY, "middle")
chips = ["主账本", "🧳 旅游", "🌟 线下", "📁 其他", "🎮 游戏"]
for i, c in enumerate(chips):
    x = 16 + i * 76
    w.box(x, 92, 70, 26, fill=FILL if i == 0 else "none", rx=13)
    w.t(x + 35, 109, c, 10, INK if i == 0 else GRAY, "middle")
w.box(16, 130, 368, 110, fill=FILL, rx=12)
w.t(32, 156, "本月支出", 11, GRAY)
w.t(32, 190, "¥ " + fmt(mexp), 30, INK, bold=True)
w.t(32, 214, "收入 ¥%s   结余 ¥%s" % (fmt(minc), fmt(minc - mexp)), 10, GRAY)
w.circ(348, 170, 26, "+")
w.t(348, 214, "记一笔", 10, GRAY, "middle")
w.box(16, 254, 368, 300, rx=12)
w.t(30, 276, "日历总览 · 点某天看当天（左右滑换月）", 10, GRAY)
wd = "日 一 二 三 四 五 六".split()
for i, c in enumerate(wd):
    w.t(46 + i * 52, 298, c, 10, GRAY, "middle")
first = 3  # 2026-12-01 是周二 -> 列2(0基)
for day in range(1, 32):
    col = (first + day - 1) % 7
    row = (first + day - 1) // 7
    cx = 46 + col * 52; cy = 322 + row * 44
    if day == 2:
        w.box(cx - 20, cy - 16, 40, 34, fill=FILL, rx=8)
    w.t(cx, cy, str(day), 11, INK, "middle")
    if day in daymap:
        w.t(cx, cy + 13, fmt(daymap[day]), 8, GRAY, "middle")
w.box(16, 568, 368, 230, rx=12)
w.t(30, 592, "12月2日 周二", 13, INK, bold=True)
w.t(150, 592, "支出 ¥%s" % fmt(sum(r["amount"] for r in today_recs if r["type"] == "expense")), 11, GRAY)
w.box(300, 578, 70, 22, rx=11); w.t(335, 593, "全月明细 ›", 9, GRAY, "middle")
yy = 616
for r in today_recs[:6]:
    w.circ(36, yy - 4, 11)
    w.t(56, yy - 6, "%s %s" % (r.get("catName", ""), (r.get("note") or "")[:10]), 11, INK)
    w.t(56, yy + 8, r["date"], 9, GRAY)
    w.t(370, yy, ("-¥" if r["type"] == "expense" else "+¥") + fmt(r["amount"]), 12, INK, "end", True)
    yy += 38
if not today_recs:
    w.t(200, 660, "这天还没有记录", 11, GRAY, "middle")
w.tabbar()
w.save(BASE + r"\01记一笔_日历.svg")

# ---------- 2 统计 ----------
w = W()
w.top()
w.box(16, 60, 368, 90, fill=FILL, rx=12)
w.t(32, 86, "2026年支出", 11, GRAY)
year_exp = sum(r["amount"] for r in recs if r["date"].startswith("2026") and r["type"] == "expense" and (r.get("ledgerId") or "main") == "main")
w.t(32, 120, "¥ " + fmt(year_exp), 26, INK, bold=True)
w.box(280, 74, 90, 26, rx=13); w.t(303, 91, "月份", 10, GRAY, "middle"); w.t(348, 91, "年份", 10, INK, "middle", True)
w.box(16, 164, 368, 300, rx=12)
w.t(30, 188, "支出分类占比（本月）", 12, INK, bold=True)
total = sum(v for _, v in top5) or 1
import math
cx, cy, rr = 130, 320, 88
acc = 0
shades = ["#d4d8e0", "#b9bfcf", "#9aa2b8", "#7d87a3", "#616d8d"]
for i, (name, v) in enumerate(top5):
    a0 = acc / total * 2 * math.pi - math.pi / 2
    acc += v
    a1 = acc / total * 2 * math.pi - math.pi / 2
    x0 = cx + rr * math.cos(a0); y0 = cy + rr * math.sin(a0)
    x1 = cx + rr * math.cos(a1); y1 = cy + rr * math.sin(a1)
    large = 1 if (a1 - a0) > math.pi else 0
    w.o.append('<path d="M%d %d L%.1f %.1f A%d %d 0 %d 1 %.1f %.1f Z" fill="%s" stroke="#fff" stroke-width="2"/>' % (cx, cy, x0, y0, rr, rr, large, x1, y1, shades[i]))
w.o.append('<circle cx="%d" cy="%d" r="46" fill="#fff"/>' % (cx, cy))
w.t(cx, cy - 2, "支出", 11, GRAY, "middle")
w.t(cx, cy + 16, "¥" + fmt(mexp), 13, INK, "middle", True)
yy = 220
for i, (name, v) in enumerate(top5):
    w.o.append('<rect x="250" y="%d" width="12" height="12" rx="3" fill="%s"/>' % (yy - 10, shades[i]))
    w.t(268, yy, "%s %s%%" % (name, round(v / total * 100)), 11, INK)
    w.t(370, yy, fmt(v), 10, GRAY, "end")
    yy += 24
w.box(16, 478, 368, 320, rx=12)
w.t(30, 502, "收支柱状图（本月每天）", 12, INK, bold=True)
days = sorted(daymap)
mx = max(abs(v) for v in daymap.values()) or 1
for i, day in enumerate(days):
    v = daymap[day]
    bh = abs(v) / mx * 200
    bx = 34 + i * (340 / max(len(days), 1))
    w.o.append('<rect x="%.0f" y="%.0f" width="8" height="%.0f" fill="%s"/>' % (bx, 780 - bh, bh, "#9aa2b8" if v > 0 else "#616d8d"))
    if i % 5 == 0:
        w.t(bx + 4, 794, str(day), 8, GRAY, "middle")
w.tabbar()
w.save(BASE + r"\02统计.svg")

# ---------- 3 明细 ----------
w = W()
w.top()
w.box(16, 60, 300, 28, rx=14, dash=True); w.t(30, 79, "🔍 搜备注/分类/金额/日期", 11, GRAY)
w.box(324, 60, 60, 28, rx=14); w.t(354, 79, "本月", 10, GRAY, "middle")
w.box(16, 96, 368, 26, rx=8, fill=FILL)
w.t(30, 113, "12月2日 周二 · 支出 ¥%s" % fmt(sum(r["amount"] for r in today_recs if r["type"] == "expense")), 11, INK, bold=True)
yy = 140
for r in today_recs[:12]:
    w.circ(36, yy - 4, 11)
    w.t(56, yy - 4, "%s %s" % (r.get("catName", ""), (r.get("note") or "")[:14]), 11, INK)
    w.t(370, yy - 4, ("-¥" if r["type"] == "expense" else "+¥") + fmt(r["amount"]), 12, INK, "end", True)
    yy += 30
m1 = [r for r in recs if r["date"] == "2026-12-01" and (r.get("ledgerId") or "main") == "main"]
w.box(16, yy + 6, 368, 26, rx=8, fill=FILL)
w.t(30, yy + 23, "12月1日 周一 · 支出 ¥%s" % fmt(sum(r["amount"] for r in m1 if r["type"] == "expense")), 11, INK, bold=True)
yy += 36
for r in m1[:10]:
    w.circ(36, yy - 4, 11)
    w.t(56, yy - 4, "%s %s" % (r.get("catName", ""), (r.get("note") or "")[:14]), 11, INK)
    w.t(370, yy - 4, "-¥" + fmt(r["amount"]), 12, INK, "end", True)
    yy += 30
w.tabbar()
w.save(BASE + r"\03明细.svg")

# ---------- 4 共享 ----------
w = W()
w.top()
w.box(120, 56, 160, 30, rx=15); w.t(200, 76, "12月2日 周二", 12, INK, "middle", True)
w.box(16, 96, 60, 24, rx=12, fill=FILL); w.t(46, 112, "本日", 10, INK, "middle", True)
w.box(82, 96, 60, 24, rx=12); w.t(112, 112, "本周", 10, GRAY, "middle")
w.t(300, 112, "已连接", 10, GRAY, "middle")
w.line(200, 140, 200, 780)
yy = 170
mine = today_recs[:4]
for i, r in enumerate(mine):
    w.circ(200, yy, 5, fill="#9aa2b8")
    w.t(200, yy + 16, "12:0%d" % i, 8, GRAY, "middle")
    w.box(40, yy - 14, 140, 44, rx=10, fill=FILL)
    w.t(52, yy + 2, "%s %s" % (r.get("catIcon", ""), (r.get("note") or r.get("catName", ""))[:8]), 10, INK)
    w.t(52, yy + 18, "-¥%s · %s" % (fmt(r["amount"]), profile.get("name", "我")), 10, INK, bold=True)
    yy += 74
for i, (nm, amt) in enumerate([("奶茶 奶茶续命", 2900), ("娱乐 看电影", 15800)]):
    w.circ(200, yy, 5, fill="#c3c8d2")
    w.t(200, yy + 16, "13:0%d" % i, 8, GRAY, "middle")
    w.box(220, yy - 14, 140, 44, rx=10)
    w.t(232, yy + 2, nm, 10, GRAY)
    w.t(232, yy + 18, "-¥%s · runrun" % fmt(amt), 10, GRAY, bold=True)
    yy += 74
w.box(16, 700, 368, 44, rx=12, fill=FILL)
w.t(40, 726, "我 ¥%s" % fmt(sum(r["amount"] for r in today_recs if r["type"] == "expense")), 12, INK, bold=True)
w.t(360, 726, "TA ¥187.00", 12, GRAY, "end", True)
w.tabbar()
w.save(BASE + r"\04共享.svg")

# ---------- 5 设置 ----------
w = W()
w.top()
w.box(16, 60, 368, 120, rx=12)
w.t(30, 84, "🔁 周期账单", 12, INK, bold=True)
yy = 108
for r in recurring:
    w.circ(40, yy - 4, 10)
    w.t(58, yy - 2, "%s · 每月%s号" % (r.get("name", ""), r.get("day", 1)), 11, INK)
    w.t(370, yy - 2, "¥" + fmt(r["amount"]), 11, INK, "end", True)
    yy += 26
w.box(16, 192, 368, 120, rx=12)
w.t(30, 216, "🧳 旅游 · 小账本", 12, INK, bold=True)
yy = 240
for L, cents in travels[:4]:
    w.circ(40, yy - 4, 10)
    w.t(58, yy - 2, "%s %s" % (L.get("icon", ""), L.get("name", "")), 11, INK)
    w.t(370, yy - 2, "¥" + fmt(cents), 11, INK, "end", True)
    yy += 24
w.box(16, 324, 368, 90, rx=12)
w.t(30, 348, "☁ 备份保险箱", 12, INK, bold=True)
w.t(30, 370, "云端自动备份：每月首次打开", 10, GRAY)
w.box(30, 382, 160, 24, rx=12, fill=FILL); w.t(110, 398, "立即云端备份", 10, INK, "middle")
w.box(210, 382, 160, 24, rx=12); w.t(290, 398, "从云端恢复", 10, GRAY, "middle")
w.box(16, 426, 368, 60, rx=12)
w.t(30, 450, "📦 数据归档", 12, INK, bold=True)
w.t(30, 472, "12个月前 → 归档Gist · 可载入", 10, GRAY)
w.box(16, 498, 368, 90, rx=12)
w.t(30, 522, "🔊 交互体验", 12, INK, bold=True)
w.t(30, 546, "音效", 11, INK); w.box(330, 534, 40, 18, rx=9, fill=FILL)
w.t(30, 570, "震动", 11, INK); w.box(330, 558, 40, 18, rx=9, fill=FILL)
w.box(16, 600, 368, 60, rx=12)
w.t(30, 624, "📤 导出账单", 12, INK, bold=True)
w.t(30, 646, "选账本 + 月份范围 → CSV", 10, GRAY)
w.tabbar()
w.save(BASE + r"\05设置.svg")
print("真实数据：本月支出 ¥%s | 旅游账本 %d 个 | 今日记录 %d 笔 | 周期 %d 条" % (fmt(mexp), len(travels), len(today_recs), len(recurring)))
