# -*- coding: utf-8 -*-
"""生成记账本架构框架图（竖版分层，黑白灰紫，透明底 SVG）"""
import io, sys
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

W, H = 1600, 2060
INK = "#1b1d21"; GRAY = "#6b7078"; LINE = "#c9cdd6"
PUR = "#8888d0"; PDARK = "#6666a8"; PALE = "#e9e8f0"; BG2 = "#f2f3f7"; BIG = "#f7f7fb"

parts = []
def add(s): parts.append(s)

def box(x, y, w, h, text, sub=None, fill=BG2, stroke=LINE, fs=20):
    add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{fill}" stroke="{stroke}" stroke-width="2"/>')
    if sub:
        add(f'<text x="{x + w/2}" y="{y + h/2 - 12}" font-size="{fs}" fill="{INK}" font-weight="600" text-anchor="middle" dominant-baseline="middle">{text}</text>')
        add(f'<text x="{x + w/2}" y="{y + h/2 + 14}" font-size="{fs-5}" fill="{GRAY}" text-anchor="middle" dominant-baseline="middle">{sub}</text>')
    else:
        add(f'<text x="{x + w/2}" y="{y + h/2}" font-size="{fs}" fill="{INK}" text-anchor="middle" dominant-baseline="middle">{text}</text>')

def cloud(cx, cy, s, text):
    d = (f'M {cx-75*s},{cy+16*s} '
         f'A {20*s},{20*s} 0 1 1 {cx-62*s},{cy-24*s} '
         f'A {28*s},{28*s} 0 1 1 {cx-8*s},{cy-34*s} '
         f'A {26*s},{26*s} 0 1 1 {cx+44*s},{cy-22*s} '
         f'A {20*s},{20*s} 0 1 1 {cx+66*s},{cy+16*s} Z')
    add(f'<path d="{d}" fill="{PALE}" stroke="{PUR}" stroke-width="2"/>')
    add(f'<text x="{cx}" y="{cy-2}" font-size="19" fill="{INK}" font-weight="600" text-anchor="middle" dominant-baseline="middle">{text}</text>')

def person(cx, cy, color, label):
    add(f'<circle cx="{cx}" cy="{cy}" r="21" fill="none" stroke="{color}" stroke-width="5"/>')
    add(f'<path d="M {cx-33} {cy+62} Q {cx} {cy+22} {cx+33} {cy+62}" fill="none" stroke="{color}" stroke-width="5"/>')
    add(f'<text x="{cx}" y="{cy+92}" font-size="19" fill="{INK}" text-anchor="middle">{label}</text>')

def label(y, text):
    add(f'<text x="30" y="{y}" font-size="25" fill="{INK}" font-weight="600">{text}</text>')

def hdiv(y):
    add(f'<line x1="250" y1="{y}" x2="1580" y2="{y}" stroke="{LINE}" stroke-width="2" stroke-dasharray="6 8"/>')

# 左侧轴
add('<line x1="250" y1="20" x2="250" y2="2040" stroke="#b9bdc5" stroke-width="2" stroke-dasharray="6 8"/>')

# L1 定位/目标层（屋顶）
label(85, "定位/目标层")
add(f'<polygon points="915,28 1560,122 270,122" fill="{PALE}" stroke="{PUR}" stroke-width="2.5"/>')
add(f'<text x="915" y="70" font-size="23" fill="{PDARK}" font-weight="700" text-anchor="middle">产品目标：一家人的记账本 —— 记得快 · 自动同步 · 和好友一起比着省</text>')
add(f'<text x="915" y="102" font-size="17" fill="{GRAY}" text-anchor="middle">手机 App + 电脑网页，每一笔都明明白白</text>')
hdiv(150)

# L2 核心用户层
label(255, "核心用户层")
person(560, 205, INK, "我（账本主人）")
person(915, 205, PDARK, "家人（爸爸 · 妈妈）")
person(1270, 205, PUR, "好友（runrun 搭子）")
hdiv(330)

# L3 核心场景层
label(425, "核心场景层")
cloud(430, 415, 1.0, "日常记账")
cloud(700, 415, 1.0, "旅游目的地账")
cloud(970, 415, 1.0, "应援 · 线下活动")
cloud(1240, 415, 0.95, "游戏开销")
cloud(1470, 415, 0.8, "共享对比")
hdiv(490)

# L4 端/服务渠道层
label(575, "端/服务渠道层")
box(290, 530, 300, 72, "手机 App（APK）")
box(620, 530, 290, 72, "电脑网页版")
box(940, 530, 290, 72, "PWA 添加到桌面")
box(1260, 530, 300, 72, "手机浏览器直开")
hdiv(640)

# L5 子系统/服务模块层
label(880, "子系统/服务模块层")
cols = [
    ("记账系统", ["记一笔·两下完成", "拍照OCR·批量连记", "四则运算·备注胶囊", "周期账单自动生成", "关联小账本·合并行"]),
    ("呈现系统", ["日历总览·滑动换月", "明细·全时段搜索", "统计饼图·柱状交互", "月⇄年切换·年度总结", "导出CSV·备份JSON"]),
    ("账目系统", ["主账本 + 小账本", "分组：旅游/线下/其他", "品牌账条·奶茶/游戏", "分类回收站·30 天", "同行人·照片头像"]),
    ("共享系统", ["实时双人时间轴", "本日 / 本周切换", "贴表情·写评论", "共享链接互连", "账号资料条"]),
]
for ci, (name, items) in enumerate(cols):
    x = 300 + ci * 320
    add(f'<text x="{x + 145}" y="690" font-size="22" fill="{PDARK}" font-weight="700" text-anchor="middle">{name}</text>')
    for ri, t in enumerate(items):
        box(x, 710 + ri * 82, 290, 66, t, fs=18)
hdiv(1130)

# L6 中台服务层
label(1290, "中台服务层")
add(f'<rect x="290" y="1160" width="1290" height="250" rx="18" fill="{BIG}" stroke="{PUR}" stroke-width="2.5"/>')
add(f'<text x="935" y="1195" font-size="22" fill="{PDARK}" font-weight="700" text-anchor="middle">核心引擎</text>')
mid = [
    ("同步引擎", ["LWW 按更新时间合并", "墓碑软删除 · 30 天", "月度备份 · 数据归档"]),
    ("数据模型", ["记录 · 分类 · 账本", "同伴 · 评论 · 周期账单", "tripId · recSrc · linkLid"]),
    ("交互引擎", ["音效 / 震动独立开关", "长按多选 · 滑动换月", "自定义弹窗 · 底部弹层"]),
]
for i, (t, subs) in enumerate(mid):
    x = 330 + i * 420
    add(f'<rect x="{x}" y="1220" width="380" height="170" rx="12" fill="{PALE}" stroke="{PUR}" stroke-width="2"/>')
    add(f'<text x="{x + 190}" y="1252" font-size="20" fill="{INK}" font-weight="700" text-anchor="middle">{t}</text>')
    for j, s in enumerate(subs):
        add(f'<text x="{x + 190}" y="{1292 + j * 32}" font-size="16" fill="{GRAY}" text-anchor="middle">{s}</text>')
hdiv(1440)

# L7 数据/资产层
label(1560, "数据/资产层")
add(f'<rect x="290" y="1470" width="1290" height="230" rx="18" fill="{BIG}" stroke="{PUR}" stroke-width="2.5"/>')
add(f'<text x="935" y="1505" font-size="22" fill="{PDARK}" font-weight="700" text-anchor="middle">数据与资产</text>')
assets = [
    ("主 Gist · 账本真源", ""), ("备份 Gist · 月度快照", ""), ("归档 Gist · 冷数据", ""), ("本机存储 · 离线可记", ""),
    ("Cloudflare Pages", "主站点"), ("GitHub Pages", "备用站点"), ("三年历史账单", "4300+ 笔"), ("图标 · 文档 · 视频", "资产包"),
]
for i, (t, s) in enumerate(assets[:4]):
    box(330 + i * 320, 1530, 290, 60, t, fs=17)
for i, (t, s) in enumerate(assets[4:]):
    box(330 + i * 320, 1610, 290, 60, t, fs=17)
hdiv(1730)

# L8 基础服务/依赖层
label(1850, "基础服务/依赖层")
add(f'<rect x="290" y="1760" width="1290" height="230" rx="18" fill="{BIG}" stroke="{PUR}" stroke-width="2.5"/>')
add(f'<text x="935" y="1795" font-size="22" fill="{PDARK}" font-weight="700" text-anchor="middle">依赖与基础服务</text>')
deps = ["GitHub API", "Capacitor 壳", "Service Worker", "WebAudio · 震动", "Tesseract OCR"]
for i, t in enumerate(deps):
    box(330 + i * 250, 1830, 230, 70, t, fs=18)
add(f'<text x="935" y="1955" font-size="15" fill="{GRAY}" text-anchor="middle">记账本 v158 · 家庭账本 + GitHub 私有云同步 + 好友实时共享 + 自动备份归档</text>')

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" '
       f'font-family="Microsoft YaHei, PingFang SC, sans-serif">\n' + "\n".join(parts) + "\n</svg>")
out = r"C:\Users\zhengkaiyu01\Downloads\jizhang\记账本架构框架图-透明版.svg"
with open(out, "w", encoding="utf-8") as f:
    f.write(svg)
print("SVG:", out, W, "x", H)
