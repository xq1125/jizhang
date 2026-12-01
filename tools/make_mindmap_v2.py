# -*- coding: utf-8 -*-
"""记账本功能思维导图 v2：模块→功能→子项（黑白灰紫，透明底）"""
import io, sys
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

TREE = [
    ("✏️ 记一笔", [
        ("日历总览", ["点某天看当天", "左右滑换月", "年月直达选择器"]),
        ("快捷记账入口", ["结余卡悬浮＋按钮", "自动记到所选日期"]),
        ("记账表单", ["金额四则运算 50/2→25", "常用分类 Top10 自动置顶", "常用备注胶囊·按分类", "关联小账本", "支出/收入切换"]),
        ("📷 拍照识别", ["小票/账单截图 OCR", "金额+日期+词条自动抓", "支付宝/微信/淘宝/滴滴", "批量逐条连记", "开机闲时预载引擎"]),
        ("🔁 周期账单", ["每月固定支出设一次", "生成日自动入账", "历史同额账单自动归队", "累积笔数金额"]),
        ("多选批量", ["长按记录进多选", "批量改日期/换账本", "批量删除 + 3秒撤销"]),
    ]),
    ("📊 统计 · 明细", [
        ("月 ⇄ 年切换", ["跟随顶部所选月份", "年度总结卡"]),
        ("支出分类饼图", ["按住色块看金额", "点图例→该分类明细"]),
        ("收支柱状图", ["滑动看每天 / 每月"]),
        ("明细列表", ["搜索·本月/全时段开关", "按天分组·点日期头", "长按直接删除", "🔗 跳转小账本"]),
    ]),
    ("👥 共享", [
        ("账号资料条", ["头像·表情或照片", "昵称", "个性签名"]),
        ("好友连接", ["生成共享链接互发", "实时读取对方账本"]),
        ("中轴时间轴", ["本日 / 本周切换", "我在左 · TA在右", "时刻圆点标签"]),
        ("互动", ["长按账单贴表情", "写句话评论", "长按自己气泡撤掉"]),
        ("合计栏", ["我 / TA 各自金额", "⚙️ 好友设置"]),
    ]),
    ("🧳 账本体系", [
        ("主账本", ["按天合并行跳转", "关联记录自动汇入"]),
        ("分组", ["🧳 旅游", "🌟 线下", "📁 其他", "🎮 游戏"]),
        ("小账本", ["日历·明细·统计全套", "👥 同行人·仅账本式", "长按卡片删除"]),
        ("品牌账条", ["奶茶按店排行·次数金额", "游戏按作品分组", "别名自动合并", "点品牌下钻明细"]),
        ("分类管理", ["＋新分类·账本式/账条式", "改名·换图·排序", "回收站 30 天恢复"]),
    ]),
    ("⚙️ 设置", [
        ("交互体验", ["音效开关", "震动开关·全局触感"]),
        ("备份保险箱", ["每月自动云端备份", "新备份覆盖上月", "导出/导入 JSON 文件"]),
        ("数据归档", ["12个月前→归档Gist", "载入后搜索/年报仍可用"]),
        ("账本与同伴", ["账本管理·改名删除", "同伴照片头像", "分类回收站"]),
        ("导出与诊断", ["CSV 账单", "GitHub Token", "深度清理检查更新", "拍照识别日志"]),
    ]),
]

W = 1500
PILL_X, PILL_W, PILL_H = 50, 240, 66
SPINE1 = 350
FEAT_X = 380
SPINE2 = 760
SUB_X = 790
GAP_MAIN = 70
SUB_ROW = 38

def feat_row_h(subs):
    return max(52, len(subs) * SUB_ROW + 16)

parts = []
y = 150
for main, feats in TREE:
    block_h = sum(feat_row_h(f[1]) for f in feats) + (len(feats) - 1) * 10
    pill_cy = y + block_h / 2
    parts.append(f'<rect x="{PILL_X}" y="{pill_cy - PILL_H/2:.0f}" width="{PILL_W}" height="{PILL_H}" rx="33" fill="#e9e8f0" stroke="#8888d0" stroke-width="2.5"/>')
    parts.append(f'<text x="{PILL_X + PILL_W/2:.0f}" y="{pill_cy:.0f}" font-size="25" font-weight="700" fill="#1b1d21" text-anchor="middle" dominant-baseline="middle">{main}</text>')
    fy = y
    centers = []
    for name, subs in feats:
        rh = feat_row_h(subs)
        cy = fy + rh / 2
        centers.append(cy)
        parts.append(f'<text x="{FEAT_X}" y="{cy:.0f}" font-size="21" font-weight="600" fill="#1b1d21" dominant-baseline="middle">{name}</text>')
        if subs:
            s0 = fy + 8 + SUB_ROW / 2
            s1 = fy + rh - 8 - SUB_ROW / 2
            parts.append(f'<path d="M {SPINE2} {s0:.0f} V {s1:.0f}" stroke="#c9cdd6" stroke-width="2" fill="none"/>')
            parts.append(f'<path d="M {SPINE2} {cy:.0f} H {SPINE2 + 20}" stroke="#c9cdd6" stroke-width="2" fill="none"/>')
            for i, s in enumerate(subs):
                syy = fy + 8 + SUB_ROW / 2 + i * SUB_ROW
                parts.append(f'<path d="M {SPINE2} {syy:.0f} H {SUB_X - 12}" stroke="#c9cdd6" stroke-width="2" fill="none"/>')
                parts.append(f'<text x="{SUB_X}" y="{syy:.0f}" font-size="17" fill="#6b7078" dominant-baseline="middle">{s}</text>')
        fy += rh + 10
    parts.append(f'<path d="M {PILL_X + PILL_W} {pill_cy:.0f} H {SPINE1}" stroke="#8888d0" stroke-width="2.5" fill="none"/>')
    parts.append(f'<path d="M {SPINE1} {centers[0]:.0f} V {centers[-1]:.0f}" stroke="#8888d0" stroke-width="2.5" fill="none"/>')
    for cy in centers:
        parts.append(f'<path d="M {SPINE1} {cy:.0f} H {FEAT_X - 14}" stroke="#8888d0" stroke-width="2.5" fill="none"/>')
    y = fy + GAP_MAIN

H = int(y + 40)
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" font-family="Microsoft YaHei, PingFang SC, sans-serif">\n'
       f'<text x="50" y="86" font-size="42" font-weight="800" fill="#1b1d21">记账本 · 功能思维导图</text>\n'
       f'<rect x="52" y="98" width="210" height="8" rx="4" fill="#8888d0"/>\n'
       f'<text x="282" y="106" font-size="17" fill="#6b7078">五大模块 → 功能 → 子项 · v158</text>\n'
       + "\n".join(parts) + "\n</svg>")
out = r"C:\Users\zhengkaiyu01\Downloads\jizhang\记账本功能思维导图.svg"
with open(out, "w", encoding="utf-8") as f:
    f.write(svg)
print("SVG:", out, "尺寸:", W, "x", H)
