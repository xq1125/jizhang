# -*- coding: utf-8 -*-
"""记账本产品架构图 SVG（分层：目标/用户/渠道/功能/服务/数据/底座，黑白灰紫透明底）"""
import io, sys
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

W, H = 1680, 2260
INK = "#1b1d21"; GRAY = "#6b7078"; LINE = "#c9cdd6"
PUR = "#8888d0"; PDARK = "#6666a8"; PALE = "#e9e8f0"; BG2 = "#f2f3f7"; BIG = "#f7f7fb"
P = []
def add(s): P.append(s)

def box(x, y, w, h, text, fs=19, fill=BG2, stroke=LINE, bold=False):
    add(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="11" fill="{fill}" stroke="{stroke}" stroke-width="2"/>')
    fw = ' font-weight="700"' if bold else ''
    add(f'<text x="{x + w/2}" y="{y + h/2}" font-size="{fs}" fill="{INK}" text-anchor="middle" dominant-baseline="middle"{fw}>{text}</text>')

def label(y, text):
    add(f'<text x="26" y="{y}" font-size="24" fill="{INK}" font-weight="700">{text}</text>')

def hdiv(y):
    add(f'<line x1="230" y1="{y}" x2="1650" y2="{y}" stroke="{LINE}" stroke-width="2" stroke-dasharray="6 8"/>')

add(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" font-family="Microsoft YaHei, PingFang SC, sans-serif">')
add('<line x1="230" y1="20" x2="230" y2="2240" stroke="#b9bdc5" stroke-width="2" stroke-dasharray="6 8"/>')

# 标题
add(f'<text x="26" y="60" font-size="34" fill="{INK}" font-weight="800">记账本 · 产品架构图</text>')
add(f'<text x="330" y="60" font-size="16" fill="{GRAY}">家庭账本 + GitHub 私有云同步 + 好友实时共享 · v166</text>')

# L1 产品目标（屋顶）
label(130, "产品目标层")
add(f'<polygon points="940,88 1650,168 250,168" fill="{PALE}" stroke="{PUR}" stroke-width="2.5"/>')
add(f'<text x="940" y="132" font-size="22" fill="{PDARK}" font-weight="700" text-anchor="middle">记得快 · 自动同步 · 比着省 · 数据主权在自己手里</text>')
hdiv(196)

# L2 用户层
label(268, "用户角色层")
for i, (t, c) in enumerate([("我（账本主人）", INK), ("家人（爸妈）", PDARK), ("闺蜜 runrun", PUR), ("多设备（手机+电脑）", GRAY)]):
    cx = 380 + i * 330
    add(f'<circle cx="{cx}" cy="240" r="17" fill="none" stroke="{c}" stroke-width="4"/>')
    add(f'<path d="M {cx-27} 292 Q {cx} 256 {cx+27} 292" fill="none" stroke="{c}" stroke-width="4"/>')
    add(f'<text x="{cx}" y="318" font-size="17" fill="{INK}" text-anchor="middle">{t}</text>')
hdiv(346)

# L3 渠道层
label(398, "接入渠道层")
ch = ["手机 App（APK）", "电脑网页版", "PWA 添加到桌面", "手机浏览器直开"]
for i, t in enumerate(ch):
    box(260 + i * 350, 372, 330, 56, t, fs=18)
hdiv(452)

# L4 功能层（5 大模块）
label(760, "产品功能层")
mods = [
    ("✏️ 记一笔", ["日历总览·点天即记", "两下完成+悬浮＋", "金额算式 50/2→25", "默认分类·常用置顶·备注胶囊", "拍照OCR·四平台批量", "多选批量·撤销"]),
    ("📊 统计·明细", ["月份/年份/全部三档", "饼图按住看金额", "柱状滑动看每天", "年度总结·记账以来", "全时段搜索", "图例跳分类明细"]),
    ("🧳 账本体系", ["主账本+小账本", "旅游/线下/其他/游戏", "品牌账条·奶茶排行", "别名自动归一", "分类回收站30天", "同行人·照片头像"]),
    ("👥 好友共享", ["实时双人时间轴", "本日/本周切换", "我在左·TA在右", "长按贴表情", "写句话评论", "账号资料条"]),
    ("⚙️ 系统设置", ["音效/震动独立开关", "周期账单自动生成", "备份保险箱·月度云备份", "数据归档·瘦身", "CSV导出", "同步诊断·识别日志"]),
]
for ci, (name, items) in enumerate(mods):
    x = 258 + ci * 285
    add(f'<text x="{x + 132}" y="492" font-size="20" fill="{PDARK}" font-weight="700" text-anchor="middle">{name}</text>')
    for ri, t in enumerate(items):
        box(x, 512 + ri * 62, 264, 52, t, fs=15)
hdiv(900)

# L5 服务层
label(1010, "平台服务层")
add(f'<rect x="250" y="930" width="1400" height="270" rx="16" fill="{BIG}" stroke="{PUR}" stroke-width="2.5"/>')
add(f'<text x="950" y="966" font-size="21" fill="{PDARK}" font-weight="700" text-anchor="middle">核心服务引擎</text>')
svcs = [
    ("同步引擎", ["LWW 按更新时间合并", "墓碑软删除 · 30 天", "createdAt 元数据保护", "冲突窗口二次合并"]),
    ("备份归档引擎", ["月度自动云备份", "新备份覆盖上月", "12个月前冷归档", "JSON 导出/导入"]),
    ("OCR 引擎", ["Tesseract 离线识别", "金额+日期+词条提取", "四平台账单格式适配", "闲时预载"]),
    ("交互引擎", ["音效/震动反馈体系", "长按·滑动·下拉手势", "自定义弹窗组件", "品牌别名归一"]),
]
for i, (t, subs) in enumerate(svcs):
    x = 290 + i * 345
    add(f'<rect x="{x}" y="990" width="325" height="185" rx="12" fill="{PALE}" stroke="{PUR}" stroke-width="2"/>')
    add(f'<text x="{x + 162}" y="1022" font-size="19" fill="{INK}" font-weight="700" text-anchor="middle">{t}</text>')
    for j, s in enumerate(subs):
        add(f'<text x="{x + 162}" y="{1058 + j * 30}" font-size="14.5" fill="{GRAY}" text-anchor="middle">{s}</text>')
hdiv(1230)

# L6 数据层
label(1330, "数据资产层")
add(f'<rect x="250" y="1260" width="1400" height="250" rx="16" fill="{BIG}" stroke="{PUR}" stroke-width="2.5"/>')
add(f'<text x="950" y="1296" font-size="21" fill="{PDARK}" font-weight="700" text-anchor="middle">数据与资产（三层保险）</text>')
data = [
    ("主 Gist", "账本唯一真源"), ("备份 Gist", "月度快照"), ("归档 Gist", "冷数据"),
    ("本机存储", "离线可记账"), ("历史账单", "4300+ 笔已导入"), ("资产包", "图标·文档·视频"),
]
for i, (t, s) in enumerate(data):
    x = 290 + (i % 3) * 460; y = 1320 + (i // 3) * 90
    add(f'<rect x="{x}" y="{y}" width="430" height="72" rx="11" fill="{BG2}" stroke="{LINE}" stroke-width="2"/>')
    add(f'<text x="{x + 215}" y="{y + 30}" font-size="18" fill="{INK}" font-weight="700" text-anchor="middle">{t}</text>')
    add(f'<text x="{x + 215}" y="{y + 54}" font-size="14" fill="{GRAY}" text-anchor="middle">{s}</text>')
hdiv(1540)

# L7 基础设施层
label(1640, "基础设施层")
infra = ["Cloudflare Pages", "GitHub Pages", "GitHub API", "Capacitor 壳", "Service Worker", "Tesseract.js"]
for i, t in enumerate(infra):
    box(260 + (i % 3) * 460, 1615 + (i // 3) * 80, 430, 62, t, fs=18)
hdiv(1810)

# 数据流注
label(1880, "核心数据流")
flow = ["手机/电脑记账", "localStorage 即时落库", "GitHub API 同步", "主 Gist（真源）", "好友 raw 链接互读", "实时时间轴"]
for i, t in enumerate(flow):
    x = 260 + i * 232
    box(x, 1855, 214, 56, t, fs=14.5, fill=PALE, stroke=PUR)
    if i < len(flow) - 1:
        add(f'<path d="M {x + 216} 1883 l 12 0" stroke="{PDARK}" stroke-width="2.5"/><path d="M {x + 226} 1877 l 8 6 l -8 6" fill="none" stroke="{PDARK}" stroke-width="2.5"/>')
add(f'<text x="950" y="1990" font-size="15" fill="{GRAY}" text-anchor="middle">断网：本机照常记账，恢复后自动补传 · 换机：填 Token 全量找回 · 灾难：备份 Gist / JSON 文件复活</text>')
add(f'<text x="950" y="2050" font-size="16" fill="{INK}" font-weight="700" text-anchor="middle">记账本 v166 · 一个不花钱、不广告、数据完全属于自己、还能和闺蜜比着花的家庭记账系统</text>')
add('</svg>')

out = r"C:\Users\zhengkaiyu01\Downloads\jizhang\记账本产品架构图.svg"
with open(out, "w", encoding="utf-8") as f:
    f.write("\n".join(P))
print("SVG:", out, W, "x", H)
