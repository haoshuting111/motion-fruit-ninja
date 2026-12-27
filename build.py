"""Build a standalone, single-file production HTML package in ./dist/."""
import os
import re

ROOT = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(ROOT, "dist")
os.makedirs(DIST, exist_ok=True)


def read_text(rel_path):
    with open(os.path.join(ROOT, rel_path), "r", encoding="utf-8") as f:
        return f.read()


def strip_local_module_syntax(js_code):
    # Remove local relative imports like: import { Foo } from './bar.js';
    js_code = re.sub(
        r"^\s*import\s+[^;]+?\s+from\s+['\"]\./[^'\"]+['\"];?\s*$",
        "",
        js_code,
        flags=re.MULTILINE,
    )
    # Remove leading 'export ' from declarations
    js_code = re.sub(
        r"^(\s*)export\s+(?=(const|let|var|class|function|async\s+function)\b)",
        r"\1",
        js_code,
        flags=re.MULTILINE,
    )
    return js_code.strip()


def build():
    html = read_text("index.html")
    css = read_text("styles.css")

    # Order matters: dependencies before dependents
    js_files = [
        "js/audio.js",
        "js/sprites.js",
        "js/pose.js",
        "js/game.js",
        "js/main.js",
    ]

    bundled_parts = []
    for path in js_files:
        code = strip_local_module_syntax(read_text(path))
        bundled_parts.append(f"// ===== {path} =====\n{code}")

    bundled_js = "\n\n".join(bundled_parts)

    # Inline CSS
    html = html.replace(
        '<link rel="stylesheet" href="./styles.css" />',
        f"<style>\n{css}\n  </style>",
    )

    # Inline JS as a single ES module (allows top-level dynamic import() for MediaPipe CDN)
    html = html.replace(
        '<script type="module" src="./js/main.js"></script>',
        f'<script type="module">\n{bundled_js}\n  </script>',
    )

    out_html = os.path.join(DIST, "index.html")
    with open(out_html, "w", encoding="utf-8") as f:
        f.write(html)

    # Create a convenient one-click Windows launcher for local players
    bat_content = """@echo off
chcp 65001 >nul
echo 正在启动「体感切水果」游戏，请稍候...
echo 浏览器打开后请点击【允许】使用摄像头。
echo 关闭此窗口即可停止游戏服务。
echo.
start "" "http://localhost:8765"
python -m http.server 8765 --bind 127.0.0.1
pause
"""
    with open(os.path.join(DIST, "双击开始游戏.bat"), "w", encoding="utf-8") as f:
        f.write(bat_content)

    # Create a concise player README
    readme = """体感切水果 · 玩家使用说明
==========================

【方式一：在线部署（推荐给所有玩家）】
直接把 index.html 上传到任意支持 HTTPS 的静态网页托管平台（如 GitHub Pages、Vercel、Netlify、Cloudflare Pages 等），
把网址发给玩家，打开浏览器允许摄像头权限即可直接玩！

【方式二：发给 Windows 玩家本地运行】
1. 把整个文件夹发给玩家；
2. 玩家直接双击 index.html（Chrome / Edge 浏览器），或双击「双击开始游戏.bat」即可开玩。
   （注：首次加载需要联网下载 Google MediaPipe AI 姿态识别模型，加载完成后即可流畅游玩。）
"""
    with open(os.path.join(DIST, "使用说明.txt"), "w", encoding="utf-8") as f:
        f.write(readme)

    size_kb = os.path.getsize(out_html) / 1024
    print(f"Built {out_html} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    build()
