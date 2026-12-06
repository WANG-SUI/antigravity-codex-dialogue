# Antigravity Codex Dialogue (`antigravity-codex-dialogue`)

**English** · [简体中文](./README.zh-CN.md)

**Equal, multi-turn, non-blocking cross-model research discussions between Gemini and your local official OpenAI Codex client inside Google Antigravity Desktop.**

[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](./LICENSE)
[![Python 3.9+ (Zero Deps)](https://img.shields.io/badge/Python-3.9%2B%20(Zero%20Deps)-3776ab?style=flat-square)](https://www.python.org/)
[![Protocol: Official codex app-server](https://img.shields.io/badge/Protocol-Official%20codex%20app--server-10b981?style=flat-square)](https://openai.com/codex/)
[![MCP Apps: SEP-1865](https://img.shields.io/badge/MCP%20Apps-SEP--1865-6366f1?style=flat-square)](https://modelcontextprotocol.io/)

> Built for **peer-level research dialogue** (math derivations, proposal exploration, code implementation, and cross-review) — not hierarchical task delegation or opaque agent swarms.

---

## Key Features

1. **Zero-Paraphrase, Non-Blocking Routing (`PreInvocation` Hook)**
   - Address Codex directly from Antigravity's native chat box with `@codex`, `>codex`, or `switch to codex, ...`. The hook intercepts the prompt **before Gemini is invoked** and dispatches it asynchronously in ~40 ms (zero Gemini paraphrasing, zero Gemini tokens).
   - **Sticky routing & concurrent switching**: Follow-up messages stay routed to Codex automatically. While Codex is thinking or streaming in the background, you can switch back to Gemini at any time (`@gemini`, `>gemini`, or `switch to gemini, ...`) **without interrupting Codex**.
2. **Real-Time Streaming KaTeX MCP App Side Panel (SEP-1865 `aux_pane`, Bilingual EN/中文)**
   - Self-contained single-file MCP App built on official `@modelcontextprotocol/ext-apps`, `marked`, and `KaTeX`, automatically adapting to Antigravity's light/dark theme and locale (with one-click persistent **`EN / 中`** switching).
   - **Clean 2-row compact header + collapsible Settings Grid & Consensus Board drawers** + viewport-locked **fixed bottom composer** with auto-expanding input and floating scroll-to-bottom control.
   - **Incremental delta polling** (transfers only new characters, consuming zero main-model tokens) + **paragraph-cached KaTeX streaming** supporting `$$...$$`, `$...$`, `\[...\]`, `\(...\)`, collapsible reasoning traces, independent cancellation, one-click raw copy, and deduplicated quoting back to Gemini (`updateModelContext`).
3. **Three-Tier Memory Architecture (Respects Native Auto-Compaction)**
   - **Tier 1 — Independent Native Memory**: Gemini (Antigravity native) and Codex (`codex app-server` persistent threads + native `model_auto_compact_token_limit` auto-compaction) each manage their own memory and Prompt Cache. The plugin passively listens for official `thread/compacted` notifications without fighting native compaction.
   - **Tier 2 — Symmetric Peer Awareness & Shared Consensus Board**: Gemini (`rules/AGENTS.md`) and Codex (`thread/start` `developerInstructions`) both know they are collaborating as peers. Together they maintain a concise, evidence-tagged board (`*.board.md`) strictly separating `[Verified | Source | Evidence]` from `[Unverified / Disagreements]`. Protected by `board_rev` gating (**0 extra tokens** when unchanged), and editable from the side panel — even when Codex is in `read-only` mode via optional `<board_update>` blocks.
   - **Tier 3 — Unabridged Archive & Selectable Sync Modes**: Every exchange is archived unabridged with stable IDs (`G#1`, `C#1`, ...) in `*.archive.jsonl`. Switch sync modes on the fly in the side panel: **`Manual / On-Demand` (default)**, **`Recent 1 Turn`**, or **`Full Incremental`**, with `+sync` single-turn overrides and strict message-ID deduplication.
4. **100% Official Interfaces & ChatGPT Subscription — Zero Reverse Engineering**
   - Reuses [`poliucode/antigravity-codex-mcp`](https://github.com/poliucode/antigravity-codex-mcp)'s official `codex app-server --stdio` JSON-RPC client to drive your already signed-in local OpenAI Codex client (ChatGPT Plus/Pro/Team subscription). Never reads or forwards cookies/tokens and uses no third-party proxy.
5. **Flexible Permissions & Optional Independent Working Directory**
   - Defaults to `read-only` discussion mode following Gemini's active workspace. Switch to `workspace-write` or assign Codex an independent working directory (`@codex:cwd /path/to/dir`) at any time while keeping shared board and archive sync intact.

---

## Architecture

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/architecture-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/architecture-light.svg" />
    <img alt="Antigravity Codex Dialogue System Architecture" src="./docs/architecture-light.svg" width="100%" />
  </picture>
</p>

---

## Prerequisites & Installation

### Prerequisites & Platform Support
- **Google Antigravity Desktop** (with MCP Apps & `PreInvocation` Hooks support)
- **Local Official OpenAI Codex** installed and signed in (either bundled inside ChatGPT macOS app or standalone `codex` CLI)
- **Python 3.9+** (zero external `pip` dependencies; macOS system `python3` works out of the box)
- **Platform status**: Tested on **macOS** (Apple Silicon, ChatGPT.app bundled Codex CLI & standalone CLI). **Linux** should work with the same installer (untested). **Windows** installer script is not included yet — PRs welcome!

### Quick Install (macOS / Linux)

```bash
git clone https://github.com/WANG-SUI/antigravity-codex-dialogue.git
cd antigravity-codex-dialogue
chmod +x install.sh
./install.sh
```

Antigravity Desktop automatically discovers the plugin under `~/.gemini/config/plugins/codex-dialogue/` (no restart required):
1. Open the right auxiliary pane **`+` → `Codex Dialogue`**.
2. Type `@codex <your question>` or `>codex <your question>` in the main chat box.

---

## Daily Usage Cheat Sheet

| Action | Main Chat Box Command | Side Panel Control |
| :--- | :--- | :--- |
| **Switch to Codex & ask** | `@codex ...` / `>codex ...` / `switch to codex, ...` | Or type directly in the side-panel composer |
| **Continue talking to Codex** | Send normal messages (sticky routing, 0 Gemini calls) | Live streaming KaTeX + reasoning trace |
| **Switch back to Gemini (non-disruptive)** | `@gemini ...` / `>gemini ...` / `switch to gemini, ...` | Click top `Gemini / Codex` segmented toggle (never cancels Codex) |
| **Sync latest turn on demand** | `@codex +sync ...` / `@gemini +sync ...` | Click `Quote to Gemini` (deduplicated) or `Queue for Gemini` |
| **Cancel running Codex turn** | `@codex:cancel` / `>codex:cancel` | Click red `■ Stop` button |
| **Toggle code write / read-only** | `@codex:code ...` / `@codex:read ...` | Click `Read-only / Write` status chip or open `⚙` Settings |
| **Set independent Codex workspace** | `@codex:cwd /path` (`@codex:cwd default` to follow Gemini) | Open `⚙` Settings → `Codex Working Directory` |
| **View / edit shared consensus board** | Ask either model to update the consensus board | Click `Board` drawer to preview or edit |
| **Switch panel language (EN / 简体中文)** | — | Click `EN / 中` button in the top-right bar (persisted) |

---

## Rebuilding the Side-Panel UI

If you edit `ui/app.js` or `ui/styles.css`, rebuild the self-contained `ui/dialogue.html` with zero Node build tools required:

```bash
python3 ui/build.py
```

---

## Credits, License & Disclaimer

- Released under the **MIT License** ([LICENSE](./LICENSE)).
- Built on top of [`poliucode/antigravity-codex-mcp`](https://github.com/poliucode/antigravity-codex-mcp) (MIT) for the official `codex app-server` protocol bridge, and bundles official `@modelcontextprotocol/ext-apps`, `marked`, and `KaTeX` (all MIT). See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for full notices and local patches.
- **Disclaimer**: This is an independent, unofficial open-source community plugin and is not affiliated with, endorsed by, or sponsored by Google or OpenAI.
