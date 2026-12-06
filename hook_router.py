#!/usr/bin/env python3
"""Antigravity PreInvocation Hook for zero-paraphrase @codex / @gemini routing."""

from __future__ import annotations

import json
import os
from pathlib import Path
import re
import sys
import urllib.error
import urllib.request

FALLBACK_RUNTIME_PATH = Path.home() / ".gemini" / "antigravity" / "codex-dialogue-runtime.json"
_CODEX_PREFIX_RE = re.compile(
    r"^\s*(?:@|>)codex(?::(?:code|read|cancel|cwd))?(?=$|[\s:：,，;；!！?？])",
    re.IGNORECASE,
)


def _load_runtime() -> dict | None:
    candidates = []
    plugin_data = os.environ.get("PLUGIN_DATA", "").strip()
    if plugin_data:
        candidates.append(Path(plugin_data) / "bridge_runtime.json")
    candidates.append(FALLBACK_RUNTIME_PATH)
    for path in candidates:
        if path.is_file():
            try:
                return json.loads(path.read_text(encoding="utf-8"))
            except Exception:
                continue
    return None


def _emit(obj: dict) -> None:
    sys.stdout.write(json.dumps(obj, ensure_ascii=True) + "\n")
    sys.stdout.flush()


def main() -> None:
    raw = sys.stdin.read()
    try:
        payload = json.loads(raw) if raw.strip() else {}
    except ValueError:
        _emit({})
        return

    hook_event = payload.get("hookEventName") or "PreInvocation"
    runtime = _load_runtime()

    if hook_event == "SessionStart":
        if runtime and runtime.get("port") and runtime.get("token"):
            start_body = json.dumps({
                "conversation_id": payload.get("conversationId") or "",
                "cwd": payload.get("cwd") or ((payload.get("workspacePaths") or [""])[0]),
                "transcript_path": payload.get("transcriptPath") or "",
            }, ensure_ascii=True).encode("utf-8")
            start_req = urllib.request.Request(
                f"http://127.0.0.1:{runtime['port']}/session_start",
                data=start_body,
                headers={
                    "Content-Type": "application/json",
                    "X-Bridge-Token": runtime["token"],
                },
                method="POST",
            )
            try:
                with urllib.request.urlopen(start_req, timeout=4):
                    pass
            except Exception:
                pass
        _emit({})
        return

    inv_num = payload.get("invocationNum", 0)
    if inv_num != 0:
        _emit({})
        return

    user_input = (payload.get("lastUserInput") or "").strip()
    if not runtime or not runtime.get("port") or not runtime.get("token"):
        if _CODEX_PREFIX_RE.match(user_input):
            _emit({
                "injectSteps": [
                    {
                        "systemMessage": {
                            "systemMessage": (
                                "[Codex Dialogue 提示] 用户尝试通过 @codex 与 Codex 对话，"
                                "但 codex-dialogue MCP 桥接服务尚未启动。请提示用户在 Customizations 中确认已启用并刷新 codex-dialogue 插件。"
                            )
                        }
                    }
                ]
            })
        else:
            _emit({})
        return

    req_body = json.dumps({
        "conversation_id": payload.get("conversationId") or "default",
        "user_input": user_input,
        "cwd": payload.get("cwd") or ((payload.get("workspacePaths") or [""])[0]),
        "transcript_path": payload.get("transcriptPath") or "",
        "invocation_num": inv_num,
    }, ensure_ascii=True).encode("utf-8")

    url = f"http://127.0.0.1:{runtime['port']}/route"
    req = urllib.request.Request(
        url,
        data=req_body,
        headers={
            "Content-Type": "application/json",
            "X-Bridge-Token": runtime["token"],
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=575) as resp:
            result = json.loads(resp.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, ValueError, OSError) as exc:
        if isinstance(exc, TimeoutError) or "timed out" in str(exc).lower():
            # Never pass an already-submitted Codex request to Gemini on timeout
            _emit({
                "terminationBehavior": "terminate",
                "injectSteps": [
                    {
                        "systemMessage": {
                            "systemMessage": (
                                "[Codex Dialogue 提示] 本轮 Codex 推理耗时较长，Hook 等待超时，"
                                "Codex 仍在右侧面板继续执行，完成后会自动同步。"
                            )
                        }
                    }
                ],
            })
            return
        if _CODEX_PREFIX_RE.match(user_input):
            _emit({
                "injectSteps": [
                    {
                        "systemMessage": {
                            "systemMessage": (
                                f"[Codex Dialogue 连接异常] 无法连接到本地 codex-dialogue 桥接服务（{exc}）。"
                                "请提示用户检查插件状态或在 MCP Servers 中重启 codex-dialogue。"
                            )
                        }
                    }
                ]
            })
        else:
            _emit({})
        return

    action = result.get("action")
    if action in {"terminate_with_sync", "terminate_only"}:
        sys_msg = result.get("system_message") or ""
        out: dict = {"terminationBehavior": "terminate"}
        if sys_msg:
            out["injectSteps"] = [{"systemMessage": {"systemMessage": sys_msg}}]
        _emit(out)
        return

    pending = result.get("pending_sync_messages") or []
    if pending:
        _emit({
            "injectSteps": [
                {"systemMessage": {"systemMessage": msg}}
                for msg in pending
                if isinstance(msg, str) and msg.strip()
            ]
        })
        return

    _emit({})


if __name__ == "__main__":
    main()
