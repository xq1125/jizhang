# -*- coding: utf-8 -*-
"""导出 App 内所有小图标为高清 PNG（512x512，透明底）+ 底部导航 SVG 矢量图标"""
import io, json, os, re, sys, zipfile, urllib.request

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
from PIL import Image, ImageDraw, ImageFont

TOKEN = os.environ.get("GH_TOKEN", "")
GF = "jizhang-ledger.json"
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "图标导出")
OUT = os.path.abspath(OUT)
os.makedirs(OUT, exist_ok=True)

# ---------- 1. 收集 emoji -> 中文名 ----------
def req(method, path):
    r = urllib.request.Request("https://api.github.com" + path, method=method,
        headers={"Authorization": "Bearer " + TOKEN, "Content-Type": "application/json"})
    return json.loads(urllib.request.urlopen(r, timeout=60).read().decode() or "null")

g = next(x for x in req("GET", "/gists?per_page=100") if GF in (x.get("files") or {}))
f = req("GET", "/gists/" + g["id"])["files"][GF]
txt = f.get("content")
if txt is None or f.get("truncated"):
    txt = urllib.request.urlopen(f["raw_url"], timeout=60).read().decode()
data = json.loads(txt)

mapping = {}  # emoji -> name（先到先得，不覆盖）
def put(emoji, name):
    if not emoji or not name: return
    e = emoji.strip()
    if not e: return
    if e not in mapping:
        mapping[e] = name

for c in data.get("categories", []):
    if not c.get("deleted"): put(c.get("icon"), c.get("name"))
for L in data.get("ledgers", []):
    if not L.get("deleted"): put(L.get("icon"), L.get("name"))
for p in data.get("people", []):
    if not p.get("deleted") and p.get("avatar") and not str(p["avatar"]).startswith("data:"):
        put(p["avatar"], p.get("name"))

# 内置/功能图标
builtin = {
    "🧳": "旅游分组", "🌟": "线下分组", "📁": "其他分组", "🎮": "游戏分组",
    "💼": "主账本", "🗂️": "默认账本图标", "📦": "默认分类图标",
    "😂": "表情-笑死", "👍": "表情-牛啊", "❤️": "表情-喜欢", "😭": "表情-好惨",
    "🔥": "表情-火了", "💸": "表情-烧钱", "🤡": "表情-大冤种",
    "🙂": "默认我的头像", "👤": "默认同伴头像", "📷": "拍照", "🔍": "搜索",
    "🔗": "关联链接", "⚙️": "设置", "✏️": "编辑", "🗑️": "删除", "👥": "同行人",
    "📋": "明细", "🖼️": "头像图片", "📝": "名字", "✒️": "签名", "📒": "账本式",
    "📄": "账条式", "🗒️": "空状态", "🌐": "同步",
}
for e, n in builtin.items(): put(e, n)
for e in ['🌸', '🍀', '✨', '🎈', '🐻', '🌷', '🦄', '🐱', '🐶', '⭐', '🌙', '🍒', '🐰', '🐼']:
    put(e, "头像表情库")
for e in ['🍜', '🚌', '🛍️', '🏠', '🎮', '💊', '📚', '🎁', '📱', '📦', '✈️', '🎬',
          '☕', '🚗', '💄', '🐾', '⚽', '🎵', '🍎', '💡', '🧾', '🏥', '🎓', '💰']:
    put(e, "分类图标库")

print("共 %d 个唯一 emoji 图标" % len(mapping))

# ---------- 2. 渲染 PNG ----------
FONT = "C:/Windows/Fonts/seguiemj.ttf"
font = ImageFont.truetype(FONT, 400)
SIZE = 512
rendered = []
for emoji, name in sorted(mapping.items(), key=lambda kv: kv[1]):
    safe = re.sub(r'[\\/:*?"<>|\s]', "", name)
    if not safe: safe = "emoji"
    fname = "%s_%s.png" % (safe, emoji.strip())
    path = os.path.join(OUT, fname)
    img = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    try:
        d.text((SIZE // 2, SIZE // 2), emoji, font=font, embedded_color=True, anchor="mm")
    except Exception as ex:
        print("跳过 %s: %s" % (emoji, ex))
        continue
    img.save(path)
    rendered.append(fname)
print("渲染 PNG: %d 个" % len(rendered))

# ---------- 3. 底部导航 SVG（矢量无限高清）----------
svgs = {
    "导航-记一笔.svg": '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="512" height="512" fill="none" stroke="#1b1d21" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    "导航-统计.svg": '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="512" height="512" fill="none" stroke="#1b1d21" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
    "导航-共享.svg": '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="512" height="512" fill="none" stroke="#1b1d21" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="7" r="4"/><path d="M1 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2"/><circle cx="18" cy="8" r="3"/><path d="M23 20v-1a3.5 3.5 0 0 0-2.5-3.4"/></svg>',
    "导航-设置.svg": '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="512" height="512" fill="none" stroke="#1b1d21" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>',
}
for fname, content in svgs.items():
    with open(os.path.join(OUT, fname), "w", encoding="utf-8") as fp:
        fp.write(content)
print("SVG 矢量图标: %d 个" % len(svgs))

# ---------- 4. 打包 zip ----------
zip_path = OUT + ".zip"
with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
    for fn in os.listdir(OUT):
        z.write(os.path.join(OUT, fn), "图标导出/" + fn)
print("打包:", zip_path)
