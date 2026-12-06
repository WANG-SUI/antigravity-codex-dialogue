#!/usr/bin/env python3
"""Assemble self-contained single-file ui/dialogue.html from official vendored bundles."""

from __future__ import annotations

from pathlib import Path
import re

UI_DIR = Path(__file__).resolve().parent
VENDOR_DIR = UI_DIR / "vendor"
OUT_HTML = UI_DIR / "dialogue.html"
KATEX_FONT_CDN = "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/fonts/"


def _safe_inline_script(js: str) -> str:
    return js.replace("</script>", "<\\/script>")


def main() -> None:
    katex_css = (VENDOR_DIR / "katex.min.css").read_text(encoding="utf-8")
    katex_css = katex_css.replace("url(fonts/", f"url({KATEX_FONT_CDN}")
    styles_css = (UI_DIR / "styles.css").read_text(encoding="utf-8")

    marked_js = _safe_inline_script((VENDOR_DIR / "marked.min.js").read_text(encoding="utf-8"))
    katex_js = _safe_inline_script((VENDOR_DIR / "katex.min.js").read_text(encoding="utf-8"))
    ext_apps_js = _safe_inline_script((VENDOR_DIR / "app-with-deps.js").read_text(encoding="utf-8"))
    app_js = _safe_inline_script((UI_DIR / "app.js").read_text(encoding="utf-8"))

    # Transform trailing ES module export in official app-with-deps.js to assign window.McpExtApps
    m = re.search(r"export\s*\{([^}]+)\}\s*;?\s*$", ext_apps_js)
    if not m:
        raise RuntimeError("Could not locate export block in app-with-deps.js")
    mapping = {}
    for pair in m.group(1).split(","):
        pair = pair.strip()
        if " as " in pair:
            local_name, exported_name = [p.strip() for p in pair.split(" as ", 1)]
            mapping[exported_name] = local_name
        elif pair:
            mapping[pair] = pair

    for req in ("App", "applyDocumentTheme", "applyHostStyleVariables"):
        if req not in mapping:
            raise RuntimeError(f"Missing expected export '{req}' in app-with-deps.js")

    ext_apps_wrapped = (
        ext_apps_js[:m.start()]
        + f"\nwindow.McpExtApps = {{ App: {mapping['App']}, "
          f"applyDocumentTheme: {mapping['applyDocumentTheme']}, "
          f"applyHostStyleVariables: {mapping['applyHostStyleVariables']} }};\n"
    )

    html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Codex 对话</title>
  <style>
{katex_css}
{styles_css}
  </style>
</head>
<body>
  <div class="app-shell">
    <header class="topbar">
      <div class="topbar-row">
        <span class="brand"><span id="status-dot" class="dot"></span>Codex 对话</span>
        <button id="agent-toggle" class="pill gemini-active" title="点击切换主聊天框默认路由对象（不影响正在运行的 Codex）">主框路由: Gemini</button>
        <button id="sandbox-toggle" class="pill" title="切换只读科研讨论 / 工作区代码读写权限">权限: 只读讨论</button>
        <select id="sync-mode-select" class="compact" title="双向历史同步策略（各自原生压缩不受干扰）">
          <option value="manual">同步: 按需精准</option>
          <option value="recent1">同步: 最近1轮</option>
          <option value="full">同步: 全量增量</option>
        </select>
        <button id="board-toggle" class="pill" title="查看或编辑 Gemini 与 Codex 共享的科研共识白板">共识白板</button>
        <button id="cancel-btn" class="pill danger" style="display:none">中断生成</button>
        <span id="sync-badge" class="sync-badge" style="display:none"></span>
        <span class="spacer"></span>
        <span id="quota-badge" class="quota-badge">加载中...</span>
      </div>
      <div class="topbar-row">
        <select id="conv-select" class="compact" title="选择关联的 Antigravity 对话"></select>
        <button id="cwd-toggle" class="pill" title="查看或为 Codex 设置独立工作目录">目录: 跟随项目</button>
        <select id="model-select" class="compact" title="选择 Codex 模型">
          <option value="">默认模型</option>
        </select>
        <select id="effort-select" class="compact" title="思考强度">
          <option value="">默认强度</option>
          <option value="low">low</option>
          <option value="medium">medium</option>
          <option value="high">high</option>
          <option value="xhigh">xhigh</option>
        </select>
        <span class="spacer"></span>
        <button id="reset-thread-btn" class="mini-btn" title="开启全新 Codex 线程（适合切换新课题；日常压缩由 Codex 原生自动决定）">新 Codex 线程</button>
      </div>
      <div id="cwd-bar" class="cwd-bar">
        <input id="cwd-input" type="text" placeholder="输入 Codex 独立工作目录绝对路径，例如 ~/Desktop/other-repo" />
        <button id="cwd-apply-btn" class="mini-btn">应用</button>
        <button id="cwd-reset-btn" class="mini-btn">恢复跟随项目</button>
      </div>
      <div id="board-drawer" class="board-drawer">
        <div class="board-drawer-head">
          <strong id="board-rev-label">共享科研共识白板</strong>
          <span class="spacer"></span>
          <button id="board-edit-btn" class="mini-btn">编辑</button>
          <button id="board-save-btn" class="mini-btn" style="display:none">保存并通知双方</button>
        </div>
        <div id="board-preview" class="board-preview md-body"></div>
        <textarea id="board-editor" class="board-editor"></textarea>
      </div>
    </header>

    <main id="stream" class="stream">
      <div id="empty-state" class="empty-state">
        <h3>Gemini × Codex 跨模型科研讨论已就绪</h3>
        <p>在左侧主聊天框输入 <code>@codex</code> 或 <code>&gt;codex</code>（无弹窗）即可直连本机官方 Codex，后续追问自动保持 Codex，零 Gemini 转述。</p>
        <p>随时输入 <code>@gemini</code> 或 <code>&gt;gemini</code> 切回 Gemini，双方讨论历史自动增量同步。需要让 Codex 修改代码时可使用 <code>@codex:code</code> 或点击上方权限按钮。</p>
      </div>
      <div id="turns-slot"></div>
      <div id="streaming-slot"></div>
    </main>

    <footer class="composer">
      <textarea id="panel-input" rows="1" placeholder="也可在此直接追问 Codex（Enter 发送，Shift+Enter 换行）..."></textarea>
      <button id="send-btn" class="send-btn">直发 Codex</button>
    </footer>
  </div>

  <script>
{marked_js}
  </script>
  <script>
{katex_js}
  </script>
  <script type="module">
{ext_apps_wrapped}
  </script>
  <script type="module">
{app_js}
  </script>
</body>
</html>
"""
    OUT_HTML.write_text(html, encoding="utf-8")
    print(f"Built {OUT_HTML} ({len(html.encode('utf-8')):,} bytes)")


if __name__ == "__main__":
    main()
