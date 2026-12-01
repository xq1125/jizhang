# -*- coding: utf-8 -*-
import io, sys, os, subprocess, time, shutil
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
DIR = r"C:\Users\zhengkaiyu01\Downloads\jizhang"
EDGE = None
for c in [r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"]:
    if os.path.exists(c):
        EDGE = c
        break
JOBS = [
    ("记账本功能思维导图.svg", "记账本功能思维导图-透明.png", 1500, 4002),
    ("记账本信息架构思维导图-横版.svg", "记账本信息架构思维导图-横版透明.png", 2260, 1653),
    ("记账本架构框架图-透明版.svg", "记账本架构框架图-透明版.png", 1600, 2060),
    ("记账本架构框架图-横版透明.svg", "记账本架构框架图-横版透明.png", 2400, 900),
]
TMP = os.path.join(DIR, "_shot_tmp.html")
PROF = os.path.join(os.environ["TEMP"], "jz-shot-profile")
for svg, png, w, h in JOBS:
    html = ('<!doctype html><html><head><meta charset="utf-8">'
            '<style>html,body{margin:0;padding:0;background:transparent}'
            'img{display:block;width:%dpx;height:%dpx}</style></head>'
            '<body><img src="%s"></body></html>') % (w, h, svg)
    with open(TMP, "w", encoding="utf-8") as f:
        f.write(html)
    if os.path.exists(PROF):
        shutil.rmtree(PROF, ignore_errors=True)
    url = "file:///" + TMP.replace("\\", "/")
    out = os.path.join(DIR, png)
    subprocess.run([EDGE, "--headless", "--disable-gpu", "--user-data-dir=" + PROF,
                    "--default-background-color=00000000", "--window-size=%d,%d" % (w, h),
                    "--screenshot=" + out, url], capture_output=True, timeout=120)
    time.sleep(1)
    print("%s  %d bytes" % (png, os.path.getsize(out)))
os.remove(TMP)
shutil.rmtree(PROF, ignore_errors=True)
