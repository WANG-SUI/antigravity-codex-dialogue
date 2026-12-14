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

    for req in ("App", "applyDocumentTheme", "applyHostStyleVariables", "McpUiOpenLinkResultSchema"):
        if req not in mapping:
            raise RuntimeError(f"Missing expected export '{req}' in app-with-deps.js")

    ext_apps_wrapped = (
        ext_apps_js[:m.start()]
        + f"\nwindow.McpExtApps = {{ App: {mapping['App']}, "
          f"applyDocumentTheme: {mapping['applyDocumentTheme']}, "
          f"applyHostStyleVariables: {mapping['applyHostStyleVariables']}, "
          f"McpUiOpenLinkResultSchema: {mapping['McpUiOpenLinkResultSchema']} }};\n"
    )

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Codex Dialogue</title>
  <style>
{katex_css}
{styles_css}
  </style>
</head>
<body>
  <div class="app-shell">
    <header class="topbar">
      <!-- Row 1: Primary Control Bar -->
      <div class="topbar-main">
        <span class="brand"><span id="status-dot" class="dot"></span>Codex</span>
        <div class="seg" id="route-seg" role="group">
          <button id="route-gemini" class="seg-btn active-gemini" type="button">Gemini</button>
          <button id="route-codex" class="seg-btn" type="button">Codex</button>
        </div>
        <span class="spacer"></span>
        <div class="hdr-actions">
          <button id="cancel-btn" class="icon-btn danger" type="button" style="display:none">■ Stop</button>
          <button id="board-toggle" class="icon-btn" type="button">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="2" width="11" height="12" rx="1.8"/><path d="M5.2 5.5h5.6M5.2 8.2h5.6M5.2 10.9h3.5"/></svg>
            <span id="board-btn-label">Board</span>
            <span id="board-rev-tag" class="rev-tag" style="display:none"></span>
          </button>
          <button id="settings-toggle" class="icon-btn square" type="button" aria-label="Settings">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="2.3"/><path d="M13 8a5 5 0 0 0-.08-.88l1.33-1.03-1.2-2.08-1.57.53a5 5 0 0 0-1.52-.88L9.6 2h-3.2l-.36 1.66a5 5 0 0 0-1.52.88l-1.57-.53-1.2 2.08 1.33 1.03a5 5 0 0 0 0 1.76l-1.33 1.03 1.2 2.08 1.57-.53a5 5 0 0 0 1.52.88L6.4 14h3.2l.36-1.66a5 5 0 0 0 1.52-.88l1.57.53 1.2-2.08-1.33-1.03c.05-.29.08-.58.08-.88Z"/></svg>
          </button>
          <button id="lang-toggle" class="icon-btn" type="button">中</button>
        </div>
      </div>

      <!-- Row 2: Slim Status & Quick-Info Strip -->
      <div class="topbar-sub">
        <button id="sandbox-chip" class="sub-chip" type="button">Read-only</button>
        <button id="net-chip" class="sub-chip net-on" type="button" style="display:none">Net/SSH</button>
        <button id="goal-chip" class="sub-chip" type="button">Goal</button>
        <button id="model-chip" class="sub-chip truncate" type="button">Default</button>
        <button id="sync-chip" class="sub-chip" type="button">Manual</button>
        <button id="cwd-chip" class="sub-chip custom-cwd truncate" type="button" style="display:none"></button>
        <span id="sync-badge" class="sync-badge" style="display:none"></span>
        <span class="spacer"></span>
        <span id="quota-badge" class="quota-text"></span>
        <button id="new-thread-quick" class="sub-plus-btn" type="button">+</button>
      </div>

      <!-- Collapsible Settings Grid Drawer -->
      <div id="settings-drawer" class="drawer">
        <div class="settings-grid">
          <div class="field field-full">
            <label id="lbl-session" class="field-label" for="conv-select">Session</label>
            <select id="conv-select" class="ctrl-select"></select>
            <div class="session-actions">
              <button id="handoff-btn" class="mini-btn" type="button">Handoff New Codex</button>
              <button id="attach-toggle-btn" class="mini-btn" type="button">Attach Thread</button>
              <button id="clear-view-btn" class="mini-btn" type="button">Clear View</button>
              <span class="spacer"></span>
              <button id="delete-session-btn" class="mini-btn danger-outline" type="button">Delete</button>
            </div>
            <div id="attach-row" class="attach-row">
              <select id="attach-select" class="ctrl-select"></select>
              <button id="attach-apply-btn" class="mini-btn primary" type="button">Attach</button>
            </div>
          </div>

          <div class="field">
            <label id="lbl-model" class="field-label" for="model-select">Model</label>
            <select id="model-select" class="ctrl-select">
              <option value="">Default</option>
            </select>
          </div>

          <div class="field">
            <label id="lbl-effort" class="field-label" for="effort-select">Reasoning Effort</label>
            <select id="effort-select" class="ctrl-select">
              <option value="">Default</option>
              <option value="low">low</option>
              <option value="medium">medium</option>
              <option value="high">high</option>
              <option value="xhigh">xhigh</option>
            </select>
          </div>

          <div class="field">
            <label id="lbl-sandbox" class="field-label" for="sandbox-select">Permissions</label>
            <select id="sandbox-select" class="ctrl-select">
              <option value="read-only">Read-only</option>
              <option value="workspace-write">Workspace write</option>
              <option value="danger-full-access">Full access (SSH / Net)</option>
            </select>
          </div>

          <div class="field">
            <label id="lbl-sync" class="field-label" for="sync-mode-select">Sync Mode</label>
            <select id="sync-mode-select" class="ctrl-select">
              <option value="manual">Manual (On-demand)</option>
              <option value="recent1">Recent 1 Turn</option>
              <option value="full">Full Incremental</option>
            </select>
          </div>

          <div class="field field-full">
            <label id="lbl-cwd" class="field-label" for="cwd-input">
              <span>Codex Working Directory</span>
              <span id="cwd-status-hint" style="font-weight:400"></span>
            </label>
            <div class="field-row">
              <input id="cwd-input" class="ctrl-input" type="text" placeholder="~/Desktop/other-repo" />
              <button id="cwd-apply-btn" class="mini-btn primary" type="button">Apply</button>
              <button id="cwd-reset-btn" class="mini-btn" type="button">Follow</button>
            </div>
          </div>
        </div>

        <div class="settings-foot">
          <div class="field-row">
            <span id="lbl-lang">Language</span>
            <div class="seg">
              <button id="lang-en-btn" class="seg-btn" type="button">English</button>
              <button id="lang-zh-btn" class="seg-btn" type="button">简体中文</button>
            </div>
          </div>
          <div class="field-row">
            <span id="lbl-font-size">Font</span>
            <div class="seg" role="group">
              <button id="font-dec-btn" class="seg-btn" type="button" title="Decrease font size">A-</button>
              <span id="font-size-val" class="font-size-readout">15px</span>
              <button id="font-inc-btn" class="seg-btn" type="button" title="Increase font size">A+</button>
            </div>
          </div>
          <span id="quota-detail"></span>
        </div>
        <div class="settings-foot" style="padding-top:6px; gap:10px">
          <label class="toggle-row" for="network-toggle">
            <input id="network-toggle" type="checkbox" />
            <span id="lbl-network">Allow network / SSH</span>
          </label>
          <label class="toggle-row" for="ephemeral-toggle">
            <input id="ephemeral-toggle" type="checkbox" />
            <span id="lbl-ephemeral">Ephemeral threads (hide from Codex Desktop)</span>
          </label>
        </div>
      </div>

      <!-- Collapsible Consensus Board Drawer -->
      <div id="board-drawer" class="drawer">
        <div class="board-drawer-head">
          <strong id="board-rev-label">Shared Consensus Board</strong>
          <span class="spacer"></span>
          <button id="board-edit-btn" class="mini-btn" type="button">Edit</button>
          <button id="board-save-btn" class="mini-btn primary" type="button" style="display:none">Save</button>
          <button id="board-close-btn" class="mini-btn" type="button">✕</button>
        </div>
        <div id="board-preview" class="board-preview md-body"></div>
        <textarea id="board-editor" class="board-editor"></textarea>
      </div>

      <!-- Collapsible Official Codex Goal Drawer -->
      <div id="goal-drawer" class="drawer">
        <div class="board-drawer-head">
          <strong id="goal-drawer-title">Codex Goal Mode</strong>
          <span id="goal-status-badge" class="badge">off</span>
          <span class="spacer"></span>
          <button id="goal-refresh-btn" class="mini-btn" type="button">Refresh</button>
          <button id="goal-close-btn" class="mini-btn" type="button">✕</button>
        </div>
        <textarea id="goal-objective-input" class="goal-textarea" rows="3" placeholder="Describe the long-running objective for Codex…"></textarea>
        <div class="goal-row">
          <label id="lbl-goal-budget" class="goal-budget-label" for="goal-budget-input">Token budget</label>
          <input id="goal-budget-input" class="ctrl-input goal-budget-input" type="number" min="0" step="100000" placeholder="Unlimited" />
          <span id="goal-stats-text" class="goal-stats"></span>
        </div>
        <div class="goal-actions">
          <button id="goal-save-btn" class="mini-btn primary" type="button">Activate Goal</button>
          <button id="goal-run-btn" class="mini-btn" type="button">Activate &amp; Run</button>
          <button id="goal-pause-btn" class="mini-btn" type="button" style="display:none">Pause</button>
          <span class="spacer"></span>
          <button id="goal-clear-btn" class="mini-btn danger-outline" type="button" style="display:none">Clear Goal</button>
        </div>
      </div>

      <!-- Compact Live Goal Status Banner -->
      <div id="goal-banner" class="goal-banner" style="display:none">
        <span id="goal-banner-dot" class="dot"></span>
        <span id="goal-banner-status" class="goal-banner-tag">Goal</span>
        <span id="goal-banner-text" class="goal-banner-text"></span>
        <span id="goal-banner-metrics" class="goal-banner-metrics"></span>
        <button id="goal-banner-toggle" class="mini-btn" type="button">Pause</button>
        <button id="goal-banner-open" class="mini-btn" type="button">Edit</button>
      </div>
    </header>

    <div class="stream-wrap">
      <div id="route-toast" class="route-toast" role="status" aria-live="polite"></div>
      <main id="stream" class="stream">
        <div id="empty-state" class="empty-state">
          <h3>Gemini × Codex Research Dialogue</h3>
          <p>Type <code>&gt;codex</code> or <code>@codex</code> in the main chat box to talk directly to local official Codex with zero Gemini paraphrasing.</p>
          <p>Switch back anytime with <code>&gt;gemini</code> or <code>@gemini</code> without interrupting Codex.</p>
        </div>
        <div id="turns-slot"></div>
        <div id="streaming-slot"></div>
      </main>
      <button id="scroll-bottom-btn" class="scroll-bottom-btn" type="button">↓ Bottom</button>
    </div>

    <footer class="composer">
      <textarea id="panel-input" rows="1" placeholder="Message Codex… (Enter to send)"></textarea>
      <button id="send-btn" class="send-btn" type="button">Send</button>
    </footer>

    <!-- Local File & Media Lightbox Preview Modal -->
    <div id="preview-overlay" class="preview-overlay" role="dialog" aria-modal="true">
      <div class="preview-modal">
        <div class="preview-head">
          <strong id="preview-title" class="preview-title">Preview</strong>
          <span id="preview-meta" class="badge"></span>
          <span class="spacer"></span>
          <button id="preview-open-ide" class="mini-btn" type="button">Open in IDE</button>
          <button id="preview-open-sys" class="mini-btn" type="button">Open App</button>
          <button id="preview-copy-path" class="mini-btn" type="button">Copy Path</button>
          <button id="preview-close" class="mini-btn" type="button" aria-label="Close">✕</button>
        </div>
        <div id="preview-body" class="preview-body"></div>
      </div>
    </div>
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
