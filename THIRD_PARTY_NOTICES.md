# Third-Party Notices

This project builds on and vendors the following open-source projects (all MIT-licensed):

## 1. `poliucode/antigravity-codex-mcp`
- Repository: https://github.com/poliucode/antigravity-codex-mcp
- License: MIT (full license text preserved in `vendor/antigravity-codex-mcp/LICENSE`)
- Usage: Vendored `codex_mcp/` Python package as the official `codex app-server --stdio` JSON-RPC client, discovery helper, and official quota reader.
- Minimal local extensions added for this plugin:
  - Python 3.9 compatibility (`tomllib` fallback in `discovery.py`, `Optional` type alias in `git_audit.py`)
  - macOS `/Applications/ChatGPT.app` bundled `codex` binary discovery + automatic highest-version binary selection across local Codex installations in `discovery.py`
  - Optional `delta_cb` (`item/agentMessage/delta`, `item/reasoning/*Delta`), `compacted_cb` (`thread/compacted`), `developer_instructions` & `ephemeral_override` on `thread/start`, per-turn `network_access` / `danger-full-access` sandbox policy forwarding, `revert_last_turn` (`thread/revert` with `thread/fork` fallback), official `thread/goal/*` RPCs & overnight Goal watchdog lifting, and cumulative per-turn token usage tracking in `client.py`.

## 2. `@modelcontextprotocol/ext-apps` (v1.0.1)
- Repository: https://github.com/modelcontextprotocol/ext-apps
- License: MIT
- Usage: Official MCP Apps SDK browser bundle (`ui/vendor/app-with-deps.js`).

## 3. `marked` (v15.0.7)
- Repository: https://github.com/markedjs/marked
- License: MIT
- Usage: Markdown parser (`ui/vendor/marked.min.js`).

## 4. `KaTeX` (v0.16.11)
- Repository: https://github.com/KaTeX/KaTeX
- License: MIT
- Usage: LaTeX math rendering (`ui/vendor/katex.min.js`, `ui/vendor/katex.min.css`).
