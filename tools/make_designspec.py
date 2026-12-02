# -*- coding: utf-8 -*-
"""记账本《视觉与设计规范》展板 SVG（1920x1080）"""
import io, sys
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

W, H = 1920, 1080
INK = "#1C1D21"; GRAY = "#6b7078"; LINE = "#c9cdd6"
PUR = "#8888d0"; PDARK = "#6666a8"; PALE = "#e9e8f0"
GREEN = "#2A9E79"; RED = "#F43E4C"; BLUE = "#0B7DE1"; BLUEPALE = "#e8f2ff"
BG = "#F7F7F5"; DARK = "#1C1D21"; MICA = "#2a2c38"
P = []
def add(s): P.append(s)
def T(x, y, s, size=14, fill=INK, weight=None, anchor=None, spacing=None):
    a = ' text-anchor="%s"' % anchor if anchor else ''
    w = ' font-weight="%s"' % weight if weight else ''
    sp = ' letter-spacing="%s"' % spacing if spacing else ''
    add('<text x="%d" y="%d" font-size="%s" fill="%s"%s%s%s>%s</text>' % (x, y, size, fill, w, sp, a, s))
def R(x, y, w, h, rx, fill, stroke=None, sw=1.5, op=1):
    st = ' stroke="%s" stroke-width="%s"' % (stroke, sw) if stroke else ''
    o = ' fill-opacity="%s"' % op if op != 1 else ''
    add('<rect x="%d" y="%d" width="%d" height="%d" rx="%d" fill="%s"%s%s/>' % (x, y, w, h, rx, fill, st, o))
def C(cx, cy, r, fill, stroke=None, sw=1.5):
    st = ' stroke="%s" stroke-width="%s"' % (stroke, sw) if stroke else ''
    add('<circle cx="%d" cy="%d" r="%d" fill="%s"%s/>' % (cx, cy, r, fill, st))

add('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" font-family="Microsoft YaHei, PingFang SC, sans-serif">' % (W, H))
# 底：左浅右深
R(0, 0, 1150, H, 0, BG)
R(1150, 0, 770, H, 0, DARK)

# ===== 左上：logo + 大标题 + 黑胶囊小标（保持不变）=====
# 抽象纸鹤/米字标
add('<g transform="translate(60,52) scale(1.15)"><path d="M10 6 L34 30 L10 54 L16 60 L40 36 L64 60 L70 54 L46 30 L70 6 L64 0 L40 24 L16 0 Z" fill="%s"/></g>' % INK)
T(170, 105, "视觉与设计规范", 40, INK, "700")
# 黑胶囊 + 钱袋图标
R(880, 60, 210, 56, 28, INK)
add('<g transform="translate(902,72)"><path d="M14 4 C10 8 10 12 14 14 C6 17 2 24 4 32 C5 38 12 40 18 40 L26 40 C32 40 39 38 40 32 C42 24 38 17 30 14 C34 12 34 8 30 4 Z" fill="none" stroke="#fff" stroke-width="2.6"/><text x="22" y="33" font-size="17" fill="#fff" text-anchor="middle" font-weight="700">¥</text></g>')
T(962, 96, "视觉规范", 22, "#fff", "700")

# ===== 介绍文字 =====
T(170, 150, "外观与人群适配：圆角卡片与银河紫天然偏向女性用户，但通过黑色、银色等中性 / 偏冷色调版本，", 15, INK)
T(170, 174, "棚布光，主光斜向打亮轮廓，辅光补充层次，数据节点按收支语义染色（收入绿 / 支出红 / 选中蓝）。", 15, INK)

# ===== 五个手机页面示意 =====
def phone(x, y, w, h, title, body_fn, dark=False):
    bg = "#fff" if not dark else MICA
    fg = INK if not dark else "#e8e8f0"
    R(x, y, w, h, 22, bg, "#d5d7e0" if not dark else "#3a3c4e", 2)
    # 状态栏
    T(x + 14, y + 22, "23:30", 11, fg)
    T(x + w - 14, y + 22, "🔋 70%", 11, fg, anchor="end")
    # 账号栏
    C(x + w/2 - 46, y + 44, 10, PALE if not dark else "#3a3c5e")
    T(x + w/2 - 30, y + 49, "夏习清", 12, fg, "700")
    T(x + w/2 + 8, y + 49, "认真生活 慢慢变好", 9, GRAY)
    # 标题
    T(x + 14, y + 78, title, 15, fg, "700")
    body_fn(x, y, w, h, fg, bg)
    # tab bar
    R(x, y + h - 34, w, 34, 0, "#fafafc" if not dark else "#222433")
    for i, (ic, lb) in enumerate([("✏️", "记一笔"), ("📊", "统计"), ("👥", "共享"), ("⚙️", "设置")]):
        tx = x + w * (i + 0.5) / 4
        T(tx, y + h - 16, lb, 10, PUR if i == 0 else GRAY, anchor="middle")

def body_ledger(x, y, w, h, fg, bg):
    rows = [("🚌 交通", "-¥5.35"), ("🚌 交通", "-¥7.26"), ("🚌 交通", "-¥10.47"), ("🧺 周边", "-¥199.00")]
    for i, (a, b) in enumerate(rows):
        yy = y + 100 + i * 26
        T(x + 16, yy, a, 12, fg); T(x + w - 16, yy, b, 12, RED if "-" in b else GREEN, anchor="end")
    R(x + 12, y + 214, w - 24, 150, 14, PALE if bg == "#fff" else "#31334a")
    T(x + 26, y + 240, "移动到哪个账本", 12, GRAY)
    for i, it in enumerate(["📁 主账本", "🇯🇵 日本", "🌟 蚕丛线下6.4", "🌟 蚕丛线下11.21", "📍 江西景德镇"]):
        yy = y + 264 + i * 20
        T(x + 26, yy, it, 11, fg)
        C(x + w - 30, yy - 4, 5, "none", GRAY, 1.2)
    R(x + 12, y + 372, w - 24, 30, 15, "#eeeef4" if bg == "#fff" else "#3a3c52")
    T(x + w/2, y + 391, "取消", 12, GRAY, anchor="middle")

def body_stats(x, y, w, h, fg, bg):
    rows = [("🍚 干饭", "¥373.45", "4%"), ("📚 学习", "¥239.92", "2%"), ("🎁 学习", "¥90.82", "1%"), ("🎬 娱乐", "¥74.33", "1%"), ("❤️ 捐款", "¥50.00", "0%"), ("🎡 游戏", "¥17.00", "1%")]
    for i, (a, b, c) in enumerate(rows):
        yy = y + 100 + i * 24
        T(x + 16, yy, a, 12, fg); T(x + w - 40, yy, b, 12, fg, anchor="end"); T(x + w - 16, yy, c, 10, GRAY, anchor="end")
    # 柱状图
    R(x + 12, y + 252, w - 24, 130, 12, "#fafafc" if bg == "#fff" else "#31334a")
    import math
    for d in range(1, 29):
        v = abs(math.sin(d * 1.7)) * 70 + (30 if d == 7 else 0)
        bx = x + 22 + d * ((w - 44) / 29)
        add('<rect x="%.1f" y="%.1f" width="3" height="%.1f" fill="%s"/>' % (bx, y + 372 - v, v, RED if d != 7 else "#111"))
    R(x + 60, y + 268, 110, 22, 11, INK)
    T(x + 115, y + 283, "11月7日 支出 ¥295.41", 10, "#fff", anchor="middle")

def body_cal(x, y, w, h, fg, bg):
    T(x + 16, y + 100, "本月支出", 11, GRAY)
    T(x + 16, y + 134, "¥ 10,000.78", 26, fg, "800")
    T(x + 16, y + 156, "收入 ¥0.00   结余 -¥10,000.78", 10, GRAY)
    R(x + 12, y + 170, w - 24, 190, 14, "#fafafc" if bg == "#fff" else "#31334a")
    T(x + 24, y + 190, "日历总览 · 点某天看当天（左右滑换月）", 10, GRAY)
    wd = "日一二三四五六"
    for i, c in enumerate(wd):
        T(x + 30 + i * ((w - 60) / 7), y + 212, c, 10, GRAY, anchor="middle")
    day = 2
    for k in range(1, 31):
        row = (day + k - 2) // 7
        col = (day + k - 2) % 7
        cx = x + 30 + int((col + 0.5) * ((w - 60) / 7))
        cy = y + 236 + row * 22
        if k == 25:
            R(cx - 12, cy - 13, 24, 20, 6, BLUEPALE, BLUE, 1.5)
        T(cx, cy, str(k), 10, INK if bg == "#fff" else "#ddd", anchor="middle")
    R(x + 12, y + 372, w - 24, 60, 14, PALE if bg == "#fff" else "#31334a")
    T(x + 24, y + 396, "11月25日 周三", 12, fg, "700")
    T(x + 24, y + 416, "这天还没有记录", 10, GRAY)

def body_cat(x, y, w, h, fg, bg):
    rows = [("🚌 交通", "-¥5.35"), ("🚌 交通", "-¥10.47"), ("🧺 周边", "-¥7.26"), ("🧺 周边", "-¥199.00")]
    for i, (a, b) in enumerate(rows):
        yy = y + 100 + i * 26
        T(x + 16, yy, a, 12, fg); T(x + w - 16, yy, b, 12, RED, anchor="end")
    R(x + 12, y + 214, w - 24, 170, 14, "#fff" if bg == "#fff" else "#31334a", LINE)
    T(x + 26, y + 240, "＋ 新分类 · 选一种", 12, fg, "700")
    R(x + 20, y + 256, 14, 14, 4, "none", GRAY, 1.2)
    T(x + 42, y + 268, "账本式（像旅游：里面放小账本）", 11, fg)
    R(x + 20, y + 284, 14, 14, 4, "none", GRAY, 1.2)
    T(x + 42, y + 296, "账条式（像游戏：汇总主账本该分类）", 11, fg)
    R(x + 12, y + 400, w - 24, 30, 15, "#eeeef4" if bg == "#fff" else "#3a3c52")
    T(x + w/2, y + 419, "取消", 12, GRAY, anchor="middle")

def body_share(x, y, w, h, fg, bg):
    T(x + 16, y + 100, "本月支出", 11, GRAY)
    T(x + 16, y + 130, "¥ 10,000.78", 24, fg, "800")
    R(x + 12, y + 146, w - 24, 250, 14, "#fafafc" if bg == "#fff" else "#31334a")
    cx = x + w / 2
    add('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="1.5"/>' % (cx, y + 160, cx, y + 386, LINE))
    items = [("左", "🍚 干饭 和朋友", "-¥26.00"), ("右", "🧋 奶茶 奶茶续命", "-¥29.00"), ("左", "❤️ 捐款 联合国", "-¥50.00"), ("右", "🎡 娱乐 看电影", "-¥158.00")]
    for i, (side, a, b) in enumerate(items):
        yy = y + 180 + i * 52
        C(cx, yy, 5, PUR)
        if side == "左":
            R(x + 16, yy - 16, w / 2 - 34, 40, 10, PALE if bg == "#fff" else "#3a3c5e")
            T(x + 26, yy - 2, a, 10, fg); T(x + 26, yy + 14, b + " · 夏习清", 10, INK if bg == "#fff" else "#fff", "700")
        else:
            R(cx + 18, yy - 16, w / 2 - 34, 40, 10, "#f0f0f4" if bg == "#fff" else "#31334a")
            T(cx + 28, yy - 2, a, 10, fg); T(cx + 28, yy + 14, b + " · runrun", 10, fg)
    R(x + 12, y + 404, w - 24, 40, 12, PALE if bg == "#fff" else "#31334a")
    T(x + 26, y + 428, "我 ¥163.90", 11, fg, "700")
    T(x + w - 26, y + 428, "TA ¥187.00", 11, fg, "700", anchor="end")

def body_mini(x, y, w, h, fg, bg):
    """深色小手机专用：内容收在 240 高度内"""
    T(x + 16, y + 96, "本月支出", 10, GRAY)
    T(x + 16, y + 122, "¥ 10,000.78", 18, fg, "800")
    rows = [("🍚 干饭", "¥373.45"), ("🧋 奶茶", "-¥29.00"), ("❤️ 捐款", "-¥50.00"), ("🎡 娱乐", "-¥158.00")]
    for i, (a, b) in enumerate(rows):
        yy = y + 146 + i * 20
        T(x + 16, yy, a, 10, fg)
        T(x + w - 16, yy, b, 10, RED if b.startswith("-") else GREEN, anchor="end")
    R(x + 12, y + 196, w - 24, 26, 13, PALE if bg == "#fff" else "#31334a")
    T(x + 24, y + 213, "🔁 周期账单 · 每月1号", 10, fg)

pw, ph, gap = 200, 470, 14
xs = 60
bodies = [
    ("账本 · 移动到账本", body_ledger),
    ("统计 · 分类与柱状", body_stats),
    ("记一笔 · 日历总览", body_cal),
    ("明细 · 新分类引导", body_cat),
    ("共享 · 双人时间轴", body_share),
]
for i, (t, fn) in enumerate(bodies):
    phone(xs + i * (pw + gap), 200, pw, ph, t, fn)

# ===== 左下：字体规范（紫色块）=====
R(0, 700, 460, 380, 0, PUR)
T(40, 830, "Aa", 130, "#fff", "800")
T(40, 880, "字体规范", 22, "#fff", "700")
T(40, 916, "中文：苹方 / 微软雅黑（系统原生，零加载）", 13, "#f0f0fa")
T(40, 942, "数字金额：同族加粗 800，千分位逗号", 13, "#f0f0fa")
T(40, 968, "层级：页面标题20 · 卡片标题15 · 正文14 · 辅助12", 13, "#f0f0fa")
T(40, 994, "结余大数字 40px / 800 · 行内金额 14px / 600", 13, "#f0f0fa")

# ===== 中下：图标规范 =====
T(500, 740, "图标规范 · 分类即表情（104 枚导出资产）", 18, INK, "700")
icons = ["🍚", "🚌", "🧋", "🎮", "🎡", "🧺", "💊", "💼", "❤️", "🎁", "🧳", "🌟"]
for i, ic in enumerate(icons):
    x = 500 + (i % 6) * 62; y = 760 + (i // 6) * 62
    R(x, y, 52, 52, 14, "#fff", LINE, 1.5)
    T(x + 26, y + 34, ic, 24, INK, anchor="middle")
T(500, 916, "导航图标：线性四枚（记一笔 / 统计 / 共享 / 设置），选中染银河紫", 13, GRAY)
navs = [("✎", 0), ("▮▮", 1), ("⚇", 2), ("⚙", 3)]
for i, (g, _) in enumerate(navs):
    x = 500 + i * 62
    R(x, 930, 52, 52, 14, PALE, PUR, 1.5)
    T(x + 26, 962, g, 20, PDARK, anchor="middle")

# ===== 右侧深色板：颜色规范 =====
T(1190, 80, "颜色规范 · 银河紫主调 + 收支语义色", 20, "#e8e8f0", "700")
T(1190, 108, "浅色版为日常，深色 / 冷调版用于夜间与投影场景", 13, "#8a8d9a")
# 中央钱袋
add('<g transform="translate(1450,300) scale(2.6)"><path d="M14 4 C10 8 10 12 14 14 C6 17 2 24 4 32 C5 38 12 40 18 40 L26 40 C32 40 39 38 40 32 C42 24 38 17 30 14 C34 12 34 8 30 4 Z" fill="#F3F2EE"/><text x="22" y="34" font-size="18" fill="%s" text-anchor="middle" font-weight="700">¥</text></g>' % "#b9bdc8")
swatches = [
    ("#8888D0", "银河紫 · 主色", 1200, 170), ("#8C87D4", "辅助紫", 1720, 170),
    ("#2A9E79", "收入绿", 1200, 300), ("#F43E4C", "支出红", 1720, 300),
    ("#167DDD", "选中蓝", 1200, 430), ("#6666A8", "深紫 · 按压态", 1720, 430),
    ("#000000", "白（纸面）", 1200, 560), ("#1C1D21", "黑 · 标题/深底", 1720, 560),
    ("#F7F7F5", "浅灰底", 1200, 690), ("#F3F2EE", "米白 · 钱袋", 1720, 690),
]
for hexv, name, x, y in swatches:
    fill = "#fff" if hexv in ("#000000",) else hexv
    stroke = "#555" if hexv in ("#000000", "#1C1D21") else "none"
    C(x + 26, y + 26, 26, fill, stroke if stroke != "none" else None, 1.5)
    T(x + 62, y + 22, hexv, 14, "#dfe0ea", "700")
    T(x + 62, y + 42, name, 12, "#8a8d9a")
# 右下：深色版页面 4 台（紧凑内容）
T(1190, 790, "深色 / 冷调版页面示意", 15, "#dfe0ea", "700")
phone(1190, 810, 170, 240, "统计", body_mini, dark=True)
phone(1380, 810, 170, 240, "共享", body_mini, dark=True)
phone(1570, 810, 170, 240, "日历", body_mini, dark=True)
phone(1760, 810, 140, 240, "明细", body_mini, dark=True)
add('</svg>')

out = r"C:\Users\zhengkaiyu01\Downloads\jizhang\记账本视觉与设计规范.svg"
with open(out, "w", encoding="utf-8") as f:
    f.write("\n".join(P))
print("SVG:", out, W, "x", H)
