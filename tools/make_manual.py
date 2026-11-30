# -*- coding: utf-8 -*-
"""生成《记账本使用说明》Word 文档"""
from docx import Document
from docx.shared import Pt, RGBColor, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn

INK = RGBColor(0x1B, 0x1D, 0x21)
PURPLE = RGBColor(0x66, 0x66, 0xA8)
GRAY = RGBColor(0x6B, 0x70, 0x78)


def set_font(run, size=10.5, bold=False, color=INK):
    run.font.name = "Calibri"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "微软雅黑")
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = color


doc = Document()
for section in doc.sections:
    section.top_margin = Cm(2)
    section.bottom_margin = Cm(2)
    section.left_margin = Cm(2.4)
    section.right_margin = Cm(2.4)


def title(text):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_font(p.add_run(text), 22, True, PURPLE)


def h1(text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(14)
    set_font(p.add_run(text), 15, True, PURPLE)


def h2(text):
    p = doc.add_paragraph()
    set_font(p.add_run(text), 12, True, INK)


def body(text):
    p = doc.add_paragraph()
    set_font(p.add_run(text), 10.5)


def bullet(text):
    p = doc.add_paragraph(style="List Bullet")
    set_font(p.add_run(text), 10.5)


def num(text):
    p = doc.add_paragraph(style="List Number")
    set_font(p.add_run(text), 10.5)


title("记账本 使用说明")
p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
set_font(p.add_run("私人账本 · 手机电脑自动同步 · v79"), 10, False, GRAY)

h1("一、怎么打开")
bullet("电脑：浏览器访问 https://jizhang-xq.pages.dev")
bullet("手机：已安装的 App 图标（内容自动联网更新，无需重装）")
bullet("备用地址：https://xq1125.github.io/jizhang/（国内网络可能打不开，优先用第一个）")
body("所有数据实时自动同步到你自己的 GitHub 私有账本（Gist），换设备只要填同一个 Token 就能全部找回。")

h1("二、界面总览：底部四个页签")
bullet("✏️ 记一笔：日历总览 + 当天面板 + 记账表单")
bullet("📋 明细：按天分组的流水列表，支持多选、批量移动、删除")
bullet("📊 统计：饼图 + 每日/每月柱状图，可交互")
bullet("⚙️ 设置：同步、分类管理、账本管理、同伴管理、导出、音效")

h1("三、记一笔")
num("顶部日历显示每天收支，点某天看当天；日历上左右滑动可切换月份；点标题“2026年11月 ▾”弹出年月双列选择器直达任何月份。")
num("当天面板点“✏️ 记一笔”打开表单：金额 → 分类 → 备注 → 保存。")
num("表单里的“关联”行：在主账本记账时可挂到某个小账本（如韩国），小账本立刻看到它，主账本当天自动合并成一行跳转链接。")
num("📷 拍照记：拍订单截图/小票，本地 OCR 识别金额，点一条自动填好表单（首次加载引擎稍慢，之后走缓存）。")
num("保存成功有“咔哒-叮”金币音效+震动；3 秒内可点“撤销”反悔。")

h1("四、明细与批量操作")
bullet("点记录 = 编辑；长按记录 = 进入多选（记一笔页和明细页都支持）。")
bullet("多选后底部工具条：改日期、换账本、批量移动、批量删除（删超过 5 条要二次确认，均可 3 秒撤销）。")
bullet("点日期头 = 全选当天；“看全月 ✕” = 取消单日筛选。")
bullet("带 🔗 的记录：点一下展开说明（如“星邱线下11.21 合计”），再点跳到对应小账本那天。")

h1("五、统计页交互")
bullet("饼图：按住某个色块 → 该块放大、其余变淡、浮出“分类 ¥金额 · 占比”，松开恢复；鼠标悬停同样生效。")
bullet("柱状图：手指/鼠标在柱子上滑动 → 当天高亮 + 气泡显示“X月X日 支出 ¥xxx”。")
bullet("图例默认显示前 5 名，点“展开其余 N 个”看全部；占比小于 3% 的分类自动合并为灰色“其他”。")

h1("六、账本体系（重点）")
h2("胶囊条结构")
body("💼 主账本 | 🧳 旅游 | 🌟 线下 | 📁 其他 | 🎮 游戏 | ＋ 新分类 | ⚙️ 管理（顺序可在“管理”里长按调整）")
h2("主账本")
body("日常总账。按“本月”视图记账；小账本关联过来的记录按天合并成一行（如“🇰🇷 韩国 3 笔明细 ›”），点进看细账。")
h2("旅游 / 线下 / 其他（账本式分组）")
num("点分组胶囊 → 显示组内各小账本卡片（总额、笔数、👥同行人），按行程时间新→旧排列。")
num("点卡片进入该小账本：有完整日历、明细、统计；左上角和主账本一样可切月份。")
num("分组页底部“＋ 新增小账本”：建的账本自动归入当前分组。")
num("删除小账本：长按分组里的卡片 → 变红出现 ✕ → 点 ✕ 确认；或长按顶部胶囊同样能删。")
h2("游戏（账条式分组）")
body("自动汇总主账本“游戏”分类的全部支出，按游戏名（从备注识别：王者荣耀、蛋仔派对、桃源深处有人家、宝可梦…）分组，点游戏看一条条订单。不存重复数据，主账本记一笔游戏，这里自动增长。")
h2("＋ 新分类 / ⚙️ 管理")
bullet("＋ 新分类：两种模板——📒 账本式（像旅游，里面放小账本）/ 📄 账条式（像游戏，自动汇总主账本某个分类）。")
bullet("⚙️ 管理：点图标换表情、点 ✏️ 改名、长按出现 ↑↓ 调顺序；旅游/线下/其他/游戏为内置（可改名不可删），自建的可以删（只解散分组，不动数据）。")

h1("七、同行人")
bullet("分组卡片上的 👥+/✏️ 按钮：打开同伴多选弹层，选完点“完成”。")
bullet("小账本结余卡右上角：显示同行人头像+名字，右下角淡色标注账本名；点头像区也能改。")
bullet("预置 8 人：🌸韩佳韵 🍀董杰琳 ✨gyff 🎈ycx 🐻爸爸 🌷妈妈 ☀️summer 🐏九玖。")
bullet("新建同伴可上传照片当头像（自动压缩成 96px 圆形，不占空间）。设置 → 同伴管理可改名/换头像/删除。")

h1("八、同步与备份")
num("每记一笔自动同步到 GitHub 私有 Gist（jizhang-ledger.json），右上角“已同步”绿点即成功。")
num("换手机/电脑格式化：装好 App → 设置粘贴你的 GitHub Token → 立即同步 → 全部账本原样回来。")
num("Token 只存本机，不会上传任何第三方；账本是私有 Gist，别人看不到。")
num("给家人朋友用：让他注册自己的 GitHub + 生成自己的 Token 填进 App，数据自动隔离成两套账本，互不影响；App 功能更新所有人自动获得，无需重装。")
num("离线也能记账（数据存本机），联网后自动补同步。")

h1("九、导出账单")
body("设置 → 导出账单：选账本 + 起止月份 → 导出 CSV（Excel 可开）。小账本导出含关联进来的记录。")

h1("十、音效与震动")
bullet("记账/移动/导出：收银机金币声；撤销：倒播音；删除：低响；输入金额：轻按键音；同步成功：琶音。")
bullet("设置 → 交互体验：总开关；“🔔 试听音效”一键听串烧。")

h1("十一、常见问题")
h2("金额对不上？")
body("主账本“合并行”只是显示收纳，点进小账本看细账；总账 = 主账本全部记录之和，不会重复计算。")
h2("误删了记录？")
body("3 秒撤销窗口内点“撤销”；超时后删除是软删除，可让 AI 助手从云端恢复。")
h2("页面显示旧版？")
body("设置 → 关于 → “检查更新”，或从最近任务划掉 App 重开。")
h2("日期怎么跳月份？")
body("点顶部“2026年11月 ▾”用年月选择器，或日历上左右滑。")

p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
set_font(p.add_run("—— 祝记账愉快 · 有问题随时找 AI 助手 ——"), 10, False, GRAY)

doc.save("记账本使用说明.docx")
print("saved")
