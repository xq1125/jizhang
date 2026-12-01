# -*- coding: utf-8 -*-
"""记账本架构框架图·横版（黑白灰紫，透明底）"""
import io, sys
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

W, H = 2400, 900
INK = "#1b1d21"; GRAY = "#6b7078"; LINE = "#c9cdd6"
PUR = "#8888d0"; PDARK = "#6666a8"; PALE = "#e9e8f0"; BG2 = "#f2f3f7"; BIG = "#f7f7fb"
parts = []
def add(s): parts.append(s)

def box(x, y, w, h, text, fs=16, fill=BG2, stroke=LINE):
    add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{stroke}" stroke-width="2"/>')
    add(f'<text x="{x + w/2}" y="{y + h/2}" font-size="{fs}" fill="{INK}" text-anchor="middle" dominant-baseline="middle">{text}</text>')

def coltitle(x, w, text):
    add(f'<text x="{x + w/2}" y="150" font-size="21" fill="{INK}" font-weight="700" text-anchor="middle">{text}</text>')

def chev(x):
    add(f'<path d="M {x} 470 l 14 14 l -14 14" stroke="{PUR}" stroke-width="3.5" fill="none" stroke-linecap="round"/>')

# 顶部目标横幅
add(f'<rect x="40" y="28" width="2320" height="72" rx="36" fill="{PALE}" stroke="{PUR}" stroke-width="2.5"/>')
add(f'<text x="1200" y="64" font-size="25" fill="{PDARK}" font-weight="700" text-anchor="middle" dominant-baseline="middle">产品目标：一家人的记账本 —— 记得快 · 自动同步 · 和好友一起比着省</text>')
add(f'<text x="1200" y="88" font-size="15" fill="{GRAY}" text-anchor="middle">定位/目标层 ｜ 手机 App + 电脑网页，每一笔都明明白白</text>')

# C1 核心用户
coltitle(40, 250, "核心用户")
for i, (name, color) in enumerate([("我（账本主人）", INK), ("家人（爸妈）", PDARK), ("好友（runrun）", PUR)]):
    cx = 165; cy = 230 + i * 190
    add(f'<circle cx="{cx}" cy="{cy}" r="20" fill="none" stroke="{color}" stroke-width="4.5"/>')
    add(f'<path d="M {cx-31} {cy+58} Q {cx} {cy+22} {cx+31} {cy+58}" fill="none" stroke="{color}" stroke-width="4.5"/>')
    add(f'<text x="{cx}" y="{cy+86}" font-size="16" fill="{INK}" text-anchor="middle">{name}</text>')
chev(300)

# C2 核心场景（云）
coltitle(320, 270, "核心场景")
def cloud(cx, cy, s, text):
    d = (f'M {cx-72*s},{cy+14*s} A {18*s},{18*s} 0 1 1 {cx-58*s},{cy-22*s} '
         f'A {26*s},{26*s} 0 1 1 {cx-8*s},{cy-30*s} A {24*s},{24*s} 0 1 1 {cx+42*s},{cy-20*s} '
         f'A {18*s},{18*s} 0 1 1 {cx+62*s},{cy+14*s} Z')
    add(f'<path d="{d}" fill="{PALE}" stroke="{PUR}" stroke-width="2"/>')
    add(f'<text x="{cx}" y="{cy-2}" font-size="{15*s:.0f}" fill="{INK}" font-weight="600" text-anchor="middle" dominant-baseline="middle">{text}</text>')
for i, t in enumerate(["日常记账", "旅游目的地账", "应援·线下活动", "游戏开销", "共享对比"]):
    cloud(455, 220 + i * 100, 0.92, t)
chev(600)

# C3 端/渠道
coltitle(620, 250, "端 / 渠道")
for i, t in enumerate(["手机 App（APK）", "电脑网页版", "PWA 添加到桌面", "手机浏览器直开"]):
    box(630, 190 + i * 92, 230, 70, t, fs=16)
chev(880)

# C4 子系统/模块（4列×5行）
coltitle(900, 680, "子系统 · 模块")
cols = [
    ("记账系统", ["记一笔·两下完成", "拍照OCR·批量", "四则运算", "周期账单", "关联小账本"]),
    ("呈现系统", ["日历总览", "全时段搜索", "统计图表", "月⇄年·年度总结", "导出·备份"]),
    ("账目系统", ["主+小账本", "分组管理", "品牌账条", "分类回收站", "同行人头像"]),
    ("共享系统", ["实时时间轴", "本日/本周", "贴表情评论", "共享链接", "账号资料条"]),
]
for ci, (name, items) in enumerate(cols):
    x = 908 + ci * 168
    add(f'<text x="{x + 76}" y="192" font-size="17" fill="{PDARK}" font-weight="700" text-anchor="middle">{name}</text>')
    for ri, t in enumerate(items):
        box(x, 210 + ri * 88, 152, 74, t, fs=13.5)
chev(1592)

# C5 中台引擎
coltitle(1610, 300, "中台引擎")
mid = [
    ("同步引擎", ["LWW 合并", "墓碑软删除", "备份·归档"]),
    ("数据模型", ["记录·分类·账本", "同伴·评论·周期", "tripId·recSrc"]),
    ("交互引擎", ["音效·震动开关", "长按·滑动手势", "自定义弹窗"]),
]
for i, (t, subs) in enumerate(mid):
    y = 190 + i * 170
    add(f'<rect x="1610" y="{y}" width="300" height="150" rx="12" fill="{PALE}" stroke="{PUR}" stroke-width="2"/>')
    add(f'<text x="1760" y="{y + 30}" font-size="18" fill="{INK}" font-weight="700" text-anchor="middle">{t}</text>')
    for j, s in enumerate(subs):
        add(f'<text x="1760" y="{y + 66 + j * 28}" font-size="14" fill="{GRAY}" text-anchor="middle">{s}</text>')
chev(1922)

# C6 数据/资产
coltitle(1940, 230, "数据 · 资产")
for i, t in enumerate(["主 Gist · 真源", "备份 Gist · 月度", "归档 Gist · 冷数据", "本机存储", "Cloudflare Pages", "GitHub Pages", "三年历史账单", "图标·文档·视频"]):
    box(1940, 176 + i * 66, 230, 56, t, fs=14)
chev(2182)

# C7 依赖
coltitle(2200, 170, "依赖")
for i, t in enumerate(["GitHub API", "Capacitor 壳", "Service Worker", "WebAudio·震动", "Tesseract OCR"]):
    box(2200, 186 + i * 72, 170, 60, t, fs=13)

add(f'<text x="1200" y="880" font-size="14" fill="{GRAY}" text-anchor="middle">记账本 v158 · 家庭账本 + GitHub 私有云同步 + 好友实时共享 + 自动备份归档 ｜ 核心用户层 → 场景层 → 渠道层 → 子系统层 → 中台层 → 数据层 → 依赖层</text>')

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" font-family="Microsoft YaHei, PingFang SC, sans-serif">\n'
       + "\n".join(parts) + "\n</svg>")
out = r"C:\Users\zhengkaiyu01\Downloads\jizhang\记账本架构框架图-横版透明.svg"
with open(out, "w", encoding="utf-8") as f:
    f.write(svg)
print("SVG:", out, W, "x", H)
