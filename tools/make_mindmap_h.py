# -*- coding: utf-8 -*-
"""记账本信息架构思维导图·横版（两列模块块，每块 左→右 树状）"""
import io, sys
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

TREE = [
    ("✏️ 记一笔", [
        ("日历总览", ["点某天看当天", "左右滑换月", "年月直达选择器"]),
        ("当天面板", ["今日收支", "记一笔入口"]),
        ("记一笔表单", ["金额四则运算 50/2→25", "常用分类置顶·备注胶囊", "关联小账本", "日期"]),
        ("📷 拍照识别", ["截图 / 小票 OCR", "金额+日期+词条自动抓", "支付宝/微信/淘宝/滴滴", "批量逐条连记"]),
        ("🔁 周期账单", ["每月固定支出自动记", "历史账单自动归队", "累积笔数金额"]),
        ("多选移动", ["长按记录多选", "批量改日期/换账本/删除"]),
    ]),
    ("📊 统计 · 明细", [
        ("月 ⇄ 年切换", ["跟随顶部所选月份", "年度总结卡"]),
        ("支出分类饼图", ["按住色块看金额", "点图例→该分类明细"]),
        ("收支柱状图", ["滑动看每天/每月"]),
        ("看明细", ["搜索·本月/全时段开关", "按天分组·点日期头", "🔗 跳转小账本", "多选批量操作"]),
    ]),
    ("👥 共享", [
        ("账号资料条", ["头像（表情/照片）", "昵称", "个性签名"]),
        ("好友连接", ["生成共享链接互发", "粘贴保存并连接"]),
        ("中轴时间轴", ["本日 / 本周切换", "我在左 TA 在右", "时刻圆点标签"]),
        ("互动", ["长按账单贴表情", "写句话评论", "长按自己气泡撤掉"]),
        ("合计栏", ["我 / TA 金额", "⚙️ 好友设置"]),
    ]),
    ("🧳 账本体系", [
        ("主账本", ["按天合并行跳转", "关联记录自动汇入"]),
        ("分组胶囊", ["🧳 旅游", "🌟 线下", "📁 其他", "🎮 游戏"]),
        ("小账本", ["日历·明细·统计全套", "👥 同行人·仅账本式", "长按卡片删除"]),
        ("品牌账条", ["奶茶按店排行·次数金额", "游戏按作品分组", "别名自动合并", "点品牌下钻明细"]),
        ("＋ 新分类 / ⚙️ 管理", ["📒 账本式 · 📄 账条式", "改名·换图·排序", "回收站 30 天"]),
    ]),
    ("⚙️ 设置", [
        ("交互体验", ["音效开关", "震动开关·全局触感"]),
        ("备份保险箱", ["每月自动云端备份", "新备份覆盖上月", "导出/导入 JSON"]),
        ("数据归档", ["12个月前→归档Gist", "载入后搜索/年报可用"]),
        ("账本与同伴", ["账本管理·改名删除", "同伴照片头像"]),
        ("导出与诊断", ["CSV 账单", "GitHub Token", "深度清理检查更新", "拍照识别日志"]),
    ]),
]

SUB_ROW = 27
PILL_W, PILL_H = 200, 56
FEAT_X_OFF = 260      # 功能文字相对块左
SPINE1_OFF = 232
SPINE2_OFF = 560
SUB_X_OFF = 590

def block_height(feats):
    h = 0
    for i, (name, subs) in enumerate(feats):
        h += max(38, len(subs) * SUB_ROW + 8)
        if i < len(feats) - 1: h += 10
    return h

parts = []
COL_X = [60, 1150]
COL_Y = [150, 150]
col_h = [0, 0]
GAP_BLOCK = 60

for idx, (main, feats) in enumerate(TREE):
    col = 0 if idx < 3 else 1
    bx = COL_X[col]
    by = COL_Y[col] + col_h[col] + (GAP_BLOCK if col_h[col] else 0)
    bh = block_height(feats)
    col_h[col] += (GAP_BLOCK if col_h[col] else 0) + bh

    pill_cy = by + bh / 2
    parts.append(f'<rect x="{bx}" y="{pill_cy - PILL_H/2:.0f}" width="{PILL_W}" height="{PILL_H}" rx="28" fill="#e9e8f0" stroke="#8888d0" stroke-width="2.5"/>')
    parts.append(f'<text x="{bx + PILL_W/2:.0f}" y="{pill_cy:.0f}" font-size="23" font-weight="700" fill="#1b1d21" text-anchor="middle" dominant-baseline="middle">{main}</text>')

    spine1 = bx + SPINE1_OFF
    spine2 = bx + SPINE2_OFF
    fy = by
    centers = []
    for name, subs in feats:
        rh = max(38, len(subs) * SUB_ROW + 8)
        cy = fy + rh / 2
        centers.append(cy)
        parts.append(f'<text x="{bx + FEAT_X_OFF}" y="{cy:.0f}" font-size="19" font-weight="600" fill="#1b1d21" dominant-baseline="middle">{name}</text>')
        if subs:
            s0 = fy + 4 + SUB_ROW / 2
            s1 = fy + rh - 4 - SUB_ROW / 2
            parts.append(f'<path d="M {spine2} {s0:.0f} V {s1:.0f}" stroke="#c9cdd6" stroke-width="1.8" fill="none"/>')
            parts.append(f'<path d="M {spine2} {cy:.0f} H {spine2 + 22}" stroke="#c9cdd6" stroke-width="1.8" fill="none"/>')
            for i, s in enumerate(subs):
                syy = fy + 4 + SUB_ROW / 2 + i * SUB_ROW
                parts.append(f'<path d="M {spine2} {syy:.0f} H {bx + SUB_X_OFF - 10}" stroke="#c9cdd6" stroke-width="1.8" fill="none"/>')
                parts.append(f'<text x="{bx + SUB_X_OFF}" y="{syy:.0f}" font-size="15.5" fill="#6b7078" dominant-baseline="middle">{s}</text>')
        fy += rh + 10
    top = min(centers[0], pill_cy)
    bot = max(centers[-1], pill_cy)
    parts.append(f'<path d="M {spine1} {top:.0f} V {bot:.0f}" stroke="#8888d0" stroke-width="2.2" fill="none"/>')
    parts.append(f'<path d="M {bx + PILL_W} {pill_cy:.0f} H {spine1}" stroke="#8888d0" stroke-width="2.2" fill="none"/>')
    for cy in centers:
        parts.append(f'<path d="M {spine1} {cy:.0f} H {bx + FEAT_X_OFF - 12}" stroke="#8888d0" stroke-width="2.2" fill="none"/>')

H = int(max(COL_Y[0] + col_h[0], COL_Y[1] + col_h[1]) + 60)
W = 2260
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" font-family="Microsoft YaHei, PingFang SC, sans-serif">
  <text x="60" y="86" font-size="40" font-weight="800" fill="#1b1d21">记账本 · APP 信息架构</text>
  <rect x="62" y="100" width="200" height="7" rx="3.5" fill="#8888d0"/>
  <text x="286" y="108" font-size="17" fill="#6b7078">五大模块 → 功能 → 子项 · 横版</text>
  {''.join(parts)}
</svg>'''

out = r"C:\Users\zhengkaiyu01\Downloads\jizhang\记账本信息架构思维导图-横版.svg"
with open(out, "w", encoding="utf-8") as f:
    f.write(svg)
print("SVG:", out, "尺寸:", W, "x", H)
