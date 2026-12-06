#!/usr/bin/env bash
set -euo pipefail

SRC_DIR="$(cd "$(dirname "$0")" && pwd)"
TARGET_DIR="${HOME}/.gemini/config/plugins/codex-dialogue"

echo "Installing Codex Dialogue plugin to: ${TARGET_DIR}"
mkdir -p "${TARGET_DIR}/rules" "${TARGET_DIR}/ui/vendor" "${TARGET_DIR}/vendor/antigravity-codex-mcp"

cp "${SRC_DIR}/plugin.json" "${TARGET_DIR}/"
cp "${SRC_DIR}/mcp_config.json" "${TARGET_DIR}/"
cp "${SRC_DIR}/hooks.json" "${TARGET_DIR}/"
cp "${SRC_DIR}/bridge_server.py" "${TARGET_DIR}/"
cp "${SRC_DIR}/memory_store.py" "${TARGET_DIR}/"
cp "${SRC_DIR}/hook_router.py" "${TARGET_DIR}/"
cp "${SRC_DIR}/rules/AGENTS.md" "${TARGET_DIR}/rules/"
cp "${SRC_DIR}/ui/app.js" "${SRC_DIR}/ui/styles.css" "${SRC_DIR}/ui/build.py" "${SRC_DIR}/ui/dialogue.html" "${TARGET_DIR}/ui/"
cp "${SRC_DIR}/ui/vendor/"* "${TARGET_DIR}/ui/vendor/"
cp -R "${SRC_DIR}/vendor/antigravity-codex-mcp/codex_mcp" "${TARGET_DIR}/vendor/antigravity-codex-mcp/"
cp "${SRC_DIR}/vendor/antigravity-codex-mcp/LICENSE" "${TARGET_DIR}/vendor/antigravity-codex-mcp/"

echo ""
echo "Done! Antigravity Desktop will automatically discover the 'codex-dialogue' plugin."
echo "Next steps:"
echo "  1. Ensure your official OpenAI Codex client is installed and signed in."
echo "  2. In Antigravity Desktop, open the right side panel '+' -> 'Codex 对话'."
echo "  3. Type '@codex <your question>' or '>codex <your question>' in the main chat box!"
