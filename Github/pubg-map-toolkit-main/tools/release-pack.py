# -*- coding: utf-8 -*-
"""Build a self-contained "one-click run" release zip for the PUBG Tactical Map.

The zip bundles the web app together with the generated map tiles, so an
end-user can download it, unzip and double-click start_tool.bat to run
locally — no map assets needed (tiles are big, so this stays OUT of the git
repo and is distributed as a GitHub Release asset instead).

Usage:
    python release-pack.py            # -> dist/pubg-map-toolkit-<VER>.zip
"""
import os
import zipfile

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VER = "1.4.5"
OUT_DIR = os.path.join(BASE, "dist")
OUT = os.path.join(OUT_DIR, "pubg-map-toolkit-%s.zip" % VER)

# (relative path, type) — files always packaged
FILE_LIST = [
    "server.py", "start_tool.bat", "README.md", "LICENSE",
]
DIR_LIST = [
    "src",   # web app root (index.html + js/css + Icon + vendor + avatars)
    "tiles", # map tiles pyramid (the heavy part, ~140MB)
]

READ_ME = """PUBG 战术地图 · 一键运行包 v%s
====================================
1) 双击「start_tool.bat」
2) 若本机未安装 Python，会给出提示；请先安装 Python 3.8+ 并勾选
   “Add python.exe to PATH”，再重新双击。
3) 服务器启动后会自动打开浏览器（http://127.0.0.1:8123）。

说明
----
* 本包已内置全部地图瓦片，离线自用即可，无需联网、无需注册。
* 点位数据保存在项目文件 points.js；开发者模式（需密码）可编辑点
  位并保存到该文件。
* 观看向右→点击地图：左键标记测距点、右键清除测距。

更新版本：重新到 GitHub Releases 下载对应版本的一键运行包即可。
""" % VER


def progress(tag, done, total):
    print("  [%s] %d/%d" % (tag, done, total), end="\r")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    total = len(FILE_LIST) + len(DIR_LIST)
    i = 0
    if os.path.exists(OUT):
        os.remove(OUT)
    print("packing ->", OUT)
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED, allowZip64=True) as z:
        for f in FILE_LIST:
            path = os.path.join(BASE, f)
            if os.path.isfile(path):
                z.write(path, f)
            else:
                print("  ! missing file skipped:", f)
            i += 1
            progress("files", i, total)
        for d in DIR_LIST:
            root = os.path.join(BASE, d)
            if not os.path.isdir(root):
                print("  ! missing dir skipped:", d)
                i += 1
                continue
            for dp, _, fns in os.walk(root):
                for fn in fns:
                    full = os.path.join(dp, fn)
                    rel = os.path.relpath(full, BASE)
                    z.write(full, rel)
            i += 1
            progress("dirs", i, total)
        z.writestr("一键运行说明.txt", READ_ME.encode("utf-8"))
    size = os.path.getsize(OUT) / (1024 * 1024)
    print("\ndone. zip size: %.1f MB -> %s" % (size, OUT))


if __name__ == "__main__":
    main()