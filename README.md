# Antigravity Codex Dialogue (`antigravity-codex-dialogue`)

**English** · [简体中文](./README.zh-CN.md)

**Equal, multi-turn, non-blocking cross-model research discussions between Gemini and your local official OpenAI Codex client inside Google Antigravity Desktop.**

[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](./LICENSE)
[![Python 3.9+ (Zero Deps)](https://img.shields.io/badge/Python-3.9%2B%20(Zero%20Deps)-3776ab?style=flat-square)](https://www.python.org/)
[![Protocol: Official codex app-server](https://img.shields.io/badge/Protocol-Official%20codex%20app--server-10b981?style=flat-square)](https://openai.com/codex/)
[![MCP Apps: SEP-1865](https://img.shields.io/badge/MCP%20Apps-SEP--1865-6366f1?style=flat-square)](https://modelcontextprotocol.io/)

> **Use Gemini and OpenAI Codex natively side-by-side inside a single Google Antigravity page — clear research dialogue with Gemini paired with Codex's rigorous mathematical derivations, zero paraphrasing, zero API keys.**

<p align="center">
  <img src="./docs/demo-en.png" alt="Antigravity Codex Dialogue side-by-side demo (English UI)" width="100%" />
  <br />
  <sub><em>Left: Antigravity main chat with Gemini &amp; zero-paraphrase <code>@codex</code> routing · Right: Native streaming KaTeX Codex side panel (EN / 中 bilingual UI)</em></sub>
</p>

## Why I Built This

As a graduate student working on math and coding research, I rely on both Gemini and OpenAI Codex because they have very different strengths: **Gemini** explains things clearly and is much easier to read, whereas **Codex** can feel overly defensive and clunky to read—yet Codex is remarkably strong at rigorous mathematical derivations and deep technical checks. Since both shine in different ways, I pay for both a Codex Pro (ChatGPT) subscription and Antigravity Pro.

The problem was the workflow: I got tired of copy-pasting between two apps, and existing multi-model tools didn't quite fit how I think—some treat Codex as a subordinate tool (so Gemini rewrites my prompt, summarizes away key derivation steps, and burns extra tokens), some require a separate web app or heavy setup, and others bloat context across turns or require separate API billing.

What I really wanted was a way to use **both Gemini and Codex natively** and let them work together—having clear research discussions with Gemini while pairing it with Codex for heavy mathematical derivations, letting the two models think and cross-check alongside each other, and completing the entire research workflow inside a single page.

---

## What Makes It Different

1. **True Side-by-Side Collaboration on a Single Page**
   - Combines **zero-paraphrase, non-blocking routing (`PreInvocation` hook)** with a **native streaming KaTeX side panel (SEP-1865 `aux_pane` MCP App)**.
   - Typing `@codex`, `>codex`, or `switch to codex` in Antigravity's main chat box intercepts the prompt *before* Gemini runs and dispatches it straight to local Codex (~40 ms, 0 Gemini tokens), keeping follow-ups sticky while streaming rendered math (`$$...$$`, `$...$`, `\[...\]`, `\(...\)`) and collapsible reasoning traces on the right.
   - Switch back to `@gemini` / `>gemini` / `switch to gemini` anytime without interrupting a running Codex turn—or click **`Quote to Gemini`** in the side panel to attach a Codex reply and automatically route your next message back to Gemini.
   - Clean 2-row compact header, collapsible Settings Grid & Consensus Board drawers, fixed bottom composer, and one-click persistent **`EN / 中`** bilingual UI switching.
2. **A Clean Memory System Built for Multi-Turn Research**
   - Preserves both agents' own strong native memory and auto-compaction (Antigravity native trajectory for Gemini; persistent threads & native compaction for Codex).
   - Adds a compact, user-editable **Shared Consensus Board** (`*.board.md`, strictly separating `[Verified | Source | Evidence]` from `[Unverified / Disagreements]`, version-gated via `board_rev` so it costs **0 extra tokens** when unchanged—and updatable by Codex even in `read-only` mode via `<board_update>`).
   - Paired with an unabridged archive (`*.archive.jsonl` with stable `G#N` / `C#N` IDs), selectable sync modes (**`Manual` default** / `Recent 1` / `Full`), single-turn `+sync` overrides, and strict message-ID deduplication.
3. **Lightweight & Lives Right Inside Antigravity Agent**
   - No external web chatroom, no heavy orchestrator, and **zero external `pip` or Node dependencies** (pure Python 3.9+ standard library + self-contained single-file MCP App).
   - Install once and use it directly inside your normal Antigravity workspace.
4. **Uses Your Existing Subscriptions — No API Keys Needed**
   - Built on top of [`poliucode/antigravity-codex-mcp`](https://github.com/poliucode/antigravity-codex-mcp) to talk directly to your already signed-in local official `codex app-server --stdio` (your existing ChatGPT Plus/Pro/Team subscription) alongside Antigravity Pro.
   - 100% official local protocol — no reverse engineering, no cookie extraction, no third-party proxy.
   - Starts safely in `read-only` discussion mode following Gemini's workspace, with one-click switching to `workspace-write` or an independent working directory (`@codex:cwd /path`).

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
| **Switch to Codex & ask** | `>codex ...` / `@codex ...` / `switch to codex, ...` | Or type directly in the fixed bottom composer |
| **Zero-token route switch / sync** | Bare `>codex` or `>gemini` (40 ms, 0 LLM calls) | Click top `Gemini / Codex` segmented toggle |
| **Continue talking to Codex** | Send normal messages (sticky routing, 0 Gemini calls) | Live streaming KaTeX + reasoning trace |
| **Switch back to Gemini (non-disruptive)** | `>gemini ...` / `@gemini ...` / `switch to gemini, ...` | Click `Gemini` toggle (never cancels Codex) |
| **Sync latest turn on demand** | `>codex +sync ...` / `>gemini +sync ...` | Click `Quote to Gemini` (auto-routes to Gemini) or `Queue for Gemini` |
| **Cancel running Codex turn** | `>codex:cancel` / `@codex:cancel` | Click red `■ Stop` button |
| **Toggle code write / read-only** | `>codex:code ...` / `>codex:read ...` | Click `Read-only / Write` chip or open `⚙` Settings |
| **Set independent Codex workspace** | `>codex:cwd /path` (`>codex:cwd default` to follow) | Open `⚙` Settings → `Codex Working Directory` |
| **Bi-directional handoff & cleanup** | — | Open `⚙` Settings → `Handoff New Codex` / `Attach Thread` / `Clear View` / `Delete` |
| **Hide new threads from Codex Desktop** | — | Open `⚙` Settings → `Ephemeral threads` toggle (`ephemeral=true`) |
| **View / edit shared consensus board** | Ask either model to update the consensus board | Click `Board` drawer to preview or edit |
| **Switch panel language (EN / 简体中文)** | — | Click `EN / 中` button in the top-right bar (persisted) |

> **Tip:** Prefer `>codex` / `>gemini` over `@codex` / `@gemini` so Antigravity's `@` autocomplete menu does not pop up.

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
