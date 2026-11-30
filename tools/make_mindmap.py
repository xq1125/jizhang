# -*- coding: utf-8 -*-
"""生成记账本 APP 信息架构思维导图（黑白灰紫、透明底 SVG）"""
import io, sys
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

TREE = [
    ("✏️ 记一笔", [
        ("日历总览", ["点某天看当天", "左右滑换月", "年月直达选择器"]),
        ("当天面板", ["今日收支", "记一笔入口"]),
        ("记一笔表单", ["金额四则运算 50/2→25", "分类网格·展开收起", "备注", "关联小账本", "日期"]),
        ("📷 拍照记", ["截图 / 小票 OCR", "点识别结果一键入账"]),
        ("多选移动", ["长按记录多选", "批量改日期", "批量换账本", "批量删除"]),
    ]),
    ("📊 统计 · 明细", [
        ("月 ⇄ 年切换", ["跟随顶部所选月份", "年度总结卡"]),
        ("支出分类饼图", ["按住色块看金额", "点图例→该分类明细"]),
        ("收支柱状图", ["滑动看每天/每月"]),
        ("看明细", ["搜索备注/分类/金额", "按天分组·点日期头", "🔗 跳转小账本", "多选批量操作"]),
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
        ("小账本", ["日历·明细·统计全套", "👥 同行人头像", "长按卡片删除"]),
        ("＋ 新分类", ["📒 账本式", "📄 账条式"]),
        ("⚙️ 管理", ["点图标换图·✏️改名", "长按 ↑↓ 排序", "删除分类"]),
    ]),
    ("⚙️ 设置", [
        ("交互体验", ["音效开关", "震动开关"]),
        ("账本管理", ["同行人", "改名", "删除（展开收起）"]),
        ("分类管理", ["改名 / 换图标", "删除分组"]),
        ("同伴管理", ["编辑头像照片", "改名", "删除"]),
        ("分类回收站", ["30 天保留", "一键恢复"]),
        ("导出账单", ["选账本 + 月份范围", "CSV 文档"]),
        ("多设备同步", ["GitHub Token", "立即同步", "深度清理检查更新"]),
    ]),
]

W = 1500
PILL_X, PILL_W, PILL_H = 50, 240, 66
SPINE1 = 350          # 功能主干 x
FEAT_X = 380          # 功能文字 x
SPINE2 = 760          # 子项主干 x
SUB_X = 790           # 子项文字 x
GAP_MAIN = 70
ROW_SUB = 40

def feat_row_h(feat):
    return max(56, len(feat[1]) * ROW_SUB + 20)

y = 150  # 标题区
parts = []
for main, feats in TREE:
    block_h = sum(feat_row_h(f) for f in feats) + (len(feats) - 1) * 12
    pill_cy = y + block_h / 2
    # 主 pill
    parts.append(f'<rect x="{PILL_X}" y="{pill_cy - PILL_H/2:.0f}" width="{PILL_W}" height="{PILL_H}" rx="33" fill="#e9e8f0" stroke="#8888d0" stroke-width="2.5"/>')
    parts.append(f'<text x="{PILL_X + PILL_W/2:.0f}" y="{pill_cy:.0f}" font-size="26" font-weight="700" fill="#1b1d21" text-anchor="middle" dominant-baseline="middle">{main}</text>')
    # pill → 主干
    parts.append(f'<path d="M {PILL_X+PILL_W} {pill_cy:.0f} H {SPINE1}" stroke="#8888d0" stroke-width="2.5" fill="none"/>')
    # 功能列表
    fy = y
    centers = []
    for name, subs in feats:
        h = feat_row_h((name, subs))
        cy = fy + h / 2
        centers.append(cy)
        parts.append(f'<text x="{FEAT_X}" y="{cy:.0f}" font-size="22" font-weight="600" fill="#1b1d21" dominant-baseline="middle">{name}</text>')
        if subs:
            sy0 = fy + 10 + ROW_SUB / 2
            sy1 = fy + h - 10 - ROW_SUB / 2
            parts.append(f'<path d="M {SPINE2} {sy0:.0f} V {sy1:.0f}" stroke="#c9cdd6" stroke-width="2" fill="none"/>')
            parts.append(f'<path d="M {SPINE1+40} {cy:.0f} H {SPINE2}" stroke="#c9cdd6" stroke-width="2" fill="none"/>')
            for i, s in enumerate(subs):
                syy = fy + 10 + ROW_SUB / 2 + i * ROW_SUB
                parts.append(f'<path d="M {SPINE2} {syy:.0f} H {SUB_X-12}" stroke="#c9cdd6" stroke-width="2" fill="none"/>')
                parts.append(f'<text x="{SUB_X}" y="{syy:.0f}" font-size="18" fill="#6b7078" dominant-baseline="middle">{s}</text>')
        else:
            parts.append(f'<path d="M {SPINE1+40} {cy:.0f} H {SPINE1+90}" stroke="#c9cdd6" stroke-width="2" fill="none"/>')
        fy += h + 12
    # 功能主干竖线
    parts.append(f'<path d="M {SPINE1} {centers[0]:.0f} V {centers[-1]:.0f}" stroke="#8888d0" stroke-width="2.5" fill="none"/>')
    for cy in centers:
        parts.append(f'<path d="M {SPINE1} {cy:.0f} H {FEAT_X-14}" stroke="#8888d0" stroke-width="2.5" fill="none"/>')
    y = fy + GAP_MAIN

H = int(y + 40)
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" font-family="Microsoft YaHei, PingFang SC, sans-serif">
  <text x="50" y="80" font-size="44" font-weight="800" fill="#1b1d21">记账本 · APP 信息架构</text>
  <rect x="52" y="96" width="220" height="8" rx="4" fill="#8888d0"/>
  <text x="290" y="104" font-size="18" fill="#6b7078">五大模块 → 功能 → 子项</text>
  {''.join(parts)}
</svg>'''

out = r"C:\Users\zhengkaiyu01\Downloads\jizhang\记账本信息架构思维导图.svg"
with open(out, "w", encoding="utf-8") as f:
    f.write(svg)
print("SVG:", out, "尺寸:", W, "x", H)
