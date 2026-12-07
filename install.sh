#!/usr/bin/env bash
set -euo pipefail

SRC_DIR="$(cd "$(dirname "$0")" && pwd)"
TARGET_DIR="${HOME}/.gemini/config/plugins/codex-dialogue"

PYTHON_BIN="$(command -v python3 || true)"
if [ -z "${PYTHON_BIN}" ]; then
  echo "Error: python3 not found in PATH. Please install Python 3.9+ first." >&2
  exit 1
fi

"${PYTHON_BIN}" -c '
import sys
if sys.version_info < (3, 9):
    raise SystemExit(f"Error: Python 3.9+ required, found {sys.version.split()[0]}")
'

echo "Using Python: ${PYTHON_BIN} ($("${PYTHON_BIN}" --version))"
echo "Installing Antigravity Codex Dialogue plugin to: ${TARGET_DIR}"

mkdir -p "${TARGET_DIR}/rules" "${TARGET_DIR}/ui/vendor" "${TARGET_DIR}/vendor/antigravity-codex-mcp"

cp "${SRC_DIR}/plugin.json" "${TARGET_DIR}/"
cp "${SRC_DIR}/bridge_server.py" "${TARGET_DIR}/"
cp "${SRC_DIR}/memory_store.py" "${TARGET_DIR}/"
cp "${SRC_DIR}/hook_router.py" "${TARGET_DIR}/"
cp "${SRC_DIR}/rules/AGENTS.md" "${TARGET_DIR}/rules/"
cp "${SRC_DIR}/ui/app.js" "${SRC_DIR}/ui/styles.css" "${SRC_DIR}/ui/build.py" "${SRC_DIR}/ui/dialogue.html" "${TARGET_DIR}/ui/"
cp "${SRC_DIR}/ui/vendor/"* "${TARGET_DIR}/ui/vendor/"

rm -rf "${TARGET_DIR}/vendor/antigravity-codex-mcp/codex_mcp"
cp -R "${SRC_DIR}/vendor/antigravity-codex-mcp/codex_mcp" "${TARGET_DIR}/vendor/antigravity-codex-mcp/"
cp "${SRC_DIR}/vendor/antigravity-codex-mcp/LICENSE" "${TARGET_DIR}/vendor/antigravity-codex-mcp/"

# Pin the verified absolute python3 path into installed configs so GUI apps with minimal PATH work reliably
"${PYTHON_BIN}" - "${SRC_DIR}" "${TARGET_DIR}" "${PYTHON_BIN}" <<'PY'
import json
import sys
from pathlib import Path

src_dir, target_dir, py_bin = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]

mcp = json.loads((src_dir / "mcp_config.json").read_text(encoding="utf-8"))
mcp["mcpServers"]["dialogue"]["command"] = py_bin
(target_dir / "mcp_config.json").write_text(json.dumps(mcp, indent=2) + "\n", encoding="utf-8")

hooks = json.loads((src_dir / "hooks.json").read_text(encoding="utf-8"))
for group in hooks.values():
    for event_list in group.values():
        if isinstance(event_list, list):
            for entry in event_list:
                if isinstance(entry, dict) and isinstance(entry.get("command"), str):
                    if entry["command"].startswith("python3 "):
                        entry["command"] = f"{py_bin} " + entry["command"][len("python3 "):]
(target_dir / "hooks.json").write_text(json.dumps(hooks, indent=2) + "\n", encoding="utf-8")
PY

chmod +x "${TARGET_DIR}/bridge_server.py" "${TARGET_DIR}/hook_router.py" "${TARGET_DIR}/ui/build.py"

echo ""
echo "Done! Antigravity Desktop will automatically discover 'codex-dialogue'."
echo "Next steps:"
echo "  1. Ensure your local official OpenAI Codex client (ChatGPT.app or codex CLI) is signed in."
echo "  2. In Antigravity Desktop, open the right side panel '+' -> 'Codex Dialogue'."
echo "  3. Type '>codex <your question>' (or '@codex <your question>') in the main chat box."
echo "     Tip: Using '>codex' / '>gemini' avoids Antigravity's '@' autocomplete popup."
echo "  4. If upgrading an existing install, refresh 'codex-dialogue_dialogue' in MCP Servers settings."
