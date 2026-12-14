#!/usr/bin/env python3
"""Antigravity Codex Dialogue MCP Server + Local Hook Bridge (Three-Tier Memory).

Reuses vendored `poliucode/antigravity-codex-mcp` (`codex_mcp.CodexAppServerClient`)
for official `codex app-server --stdio` communication, native thread persistence,
native automatic compaction notifications, and official quota RPCs.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import threading
import time
from typing import Any, Optional
from urllib.parse import unquote, urlparse

PLUGIN_ROOT = Path(__file__).resolve().parent
VENDOR_DIR = PLUGIN_ROOT / "vendor" / "antigravity-codex-mcp"
for p in (str(PLUGIN_ROOT), str(VENDOR_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from codex_mcp.client import CodexAppServerClient, _JobCancelledError  # noqa: E402
from memory_store import (  # noqa: E402
    BOARD_TAG,
    DEFAULT_BOARD_TEMPLATE,
    SYNC_TAG,
    append_archive_records,
    build_codex_developer_instructions,
    ensure_board_file,
    extract_board_update,
    format_turn_excerpt,
    harvest_new_gemini_turns,
    parse_routing_input,
    read_archive_records,
    text_hash,
    write_board_file,
)

SERVER_INFO = {"name": "codex-dialogue", "version": "0.4.0"}
PANEL_URI = "ui://codex-dialogue/panel.html"
MIME_MCP_APP = "text/html;profile=mcp-app"
UI_HTML_PATH = PLUGIN_ROOT / "ui" / "dialogue.html"
FALLBACK_RUNTIME_PATH = Path.home() / ".gemini" / "antigravity" / "codex-dialogue-runtime.json"

RECENT1_MAX_CHARS = 3000
FULL_MAX_BATCH_CHARS = 16000


class DialogueManager:
    """Manages per-conversation state, 3-tier memory, live streaming, and Codex threads."""

    def __init__(self, data_dir: Path) -> None:
        self.data_dir = data_dir
        self.sessions_dir = data_dir / "sessions"
        self.sessions_dir.mkdir(parents=True, exist_ok=True)
        self.prefs_path = data_dir / "ui_prefs.json"
        self.client = CodexAppServerClient()
        self._lock = threading.RLock()
        self._conv_locks: dict[str, threading.Lock] = {}
        self._sessions: dict[str, dict[str, Any]] = {}
        self._active_conv_id: Optional[str] = None
        self._hook_seq: int = 0
        self._pending_defaults: dict[str, Any] = {}
        self._ui_prefs: dict[str, Any] = self._load_ui_prefs()
        self._meta_lock = threading.Lock()
        self._meta_cache: dict[str, Any] = {"models": {}, "quota": {}, "models_ts": 0.0, "quota_ts": 0.0, "refreshing": False}
        self._load_existing_sessions()

    def _load_ui_prefs(self) -> dict[str, Any]:
        prefs: dict[str, Any] = {"ui_lang": "auto", "codex_ephemeral": False}
        try:
            if self.prefs_path.is_file():
                data = json.loads(self.prefs_path.read_text(encoding="utf-8"))
                if isinstance(data, dict):
                    lang = data.get("ui_lang")
                    if lang in {"auto", "en", "zh"}:
                        prefs["ui_lang"] = lang
                    if isinstance(data.get("codex_ephemeral"), bool):
                        prefs["codex_ephemeral"] = data["codex_ephemeral"]
        except Exception:
            pass
        return prefs

    def _save_ui_prefs_locked(self) -> None:
        try:
            tmp = self.prefs_path.with_suffix(".tmp")
            tmp.write_text(json.dumps(self._ui_prefs, ensure_ascii=False, indent=2), encoding="utf-8")
            tmp.replace(self.prefs_path)
        except OSError:
            pass

    def _safe_id(self, conv_id: str) -> str:
        return re.sub(r"[^a-zA-Z0-9._-]", "_", conv_id or "default")[:80]

    def _session_path(self, conv_id: str) -> Path:
        return self.sessions_dir / f"{self._safe_id(conv_id)}.json"

    def _board_path(self, conv_id: str) -> Path:
        return self.sessions_dir / f"{self._safe_id(conv_id)}.board.md"

    def _archive_path(self, conv_id: str) -> Path:
        return self.sessions_dir / f"{self._safe_id(conv_id)}.archive.jsonl"

    def _ensure_session_defaults(self, sess: dict[str, Any]) -> None:
        sess.setdefault("active_agent", "gemini")
        sess.setdefault("thread_id", None)
        sess.setdefault("cwd", "")
        sess.setdefault("codex_cwd", "")
        sess.setdefault("sandbox", "read-only")
        sess.setdefault("network_access", False)
        sess.setdefault("model", None)
        sess.setdefault("reasoning_effort", None)
        sess.setdefault("sync_mode", "manual")
        sess.setdefault("last_harvested_step", int(sess.get("last_synced_step", -1)))
        sess.setdefault("transcript_path", "")
        sess.setdefault("next_gemini_seq", 1)
        sess.setdefault("next_codex_seq", 1)
        sess.setdefault("synced_to_gemini_ids", [])
        sess.setdefault("synced_to_codex_ids", [])
        sess.setdefault("manual_sync_to_gemini_ids", [])
        sess.setdefault("codex_user_hashes", [])
        sess.setdefault("board_rev", 0)
        sess.setdefault("board_hash", text_hash(DEFAULT_BOARD_TEMPLATE))
        sess.setdefault("board_mtime", 0.0)
        sess.setdefault("gemini_seen_board_rev", -1)
        sess.setdefault("codex_seen_board_rev", 0)
        sess.setdefault("turns", [])
        sess.setdefault("turns_epoch", 1)
        sess.setdefault("stream_seq", 0)
        sess.setdefault("status", "idle")
        sess.setdefault("streaming_text", "")
        sess.setdefault("streaming_reasoning", "")
        sess.setdefault("streaming_step", "")
        sess.setdefault("active_turn_id", None)
        sess.setdefault("cancel_requested", False)
        sess.setdefault("route_change_seq", 0)
        sess.setdefault("goal", None)
        sess.setdefault("last_error", "")
        sess.setdefault("updated_at", time.time())

    @staticmethod
    def _is_meaningful_session(sess: dict[str, Any]) -> bool:
        """Return True only when a session has real Codex/board activity (not a pure-Gemini or subagent shell)."""
        return bool(
            sess.get("turns")
            or sess.get("thread_id")
            or int(sess.get("board_rev") or 0) > 0
            or sess.get("active_agent") == "codex"
            or sess.get("status") == "running"
            or sess.get("manual_sync_to_gemini_ids")
            or sess.get("codex_cwd")
            or sess.get("network_access")
            or sess.get("goal")
            or sess.get("sandbox") in {"workspace-write", "danger-full-access"}
        )

    def _prune_ephemeral_sessions_locked(self) -> None:
        """Keep at most 12 unpersisted empty in-memory sessions so subagents never accumulate."""
        empty_cids = [
            (float(s.get("updated_at") or 0.0), cid)
            for cid, s in self._sessions.items()
            if cid != self._active_conv_id
            and not self._is_meaningful_session(s)
            and not self._session_path(cid).exists()
        ]
        if len(empty_cids) <= 12:
            return
        empty_cids.sort()
        for _, cid in empty_cids[:-12]:
            self._sessions.pop(cid, None)

    def _load_existing_sessions(self) -> None:
        latest_ts = 0.0
        for p in self.sessions_dir.glob("*.json"):
            try:
                data = json.loads(p.read_text(encoding="utf-8"))
                cid = data.get("conversation_id")
                if not cid:
                    continue
                self._ensure_session_defaults(data)
                if not self._is_meaningful_session(data) and not self._archive_path(cid).exists():
                    continue
                data["status"] = "idle"
                data["streaming_text"] = ""
                data["streaming_reasoning"] = ""
                data["streaming_step"] = ""
                data["active_turn_id"] = None
                data["cancel_requested"] = False
                self._sessions[cid] = data
                ts = float(data.get("updated_at") or 0.0)
                if ts >= latest_ts:
                    latest_ts = ts
                    self._active_conv_id = cid
            except Exception:
                continue

    def _save_session_locked(self, session: dict[str, Any]) -> None:
        cid = session["conversation_id"]
        path = self._session_path(cid)
        if not self._is_meaningful_session(session) and not path.exists():
            return
        if not self._board_path(cid).exists():
            board_text = ensure_board_file(self._board_path(cid))
            session["board_hash"] = text_hash(board_text)
            session["board_mtime"] = self._board_path(cid).stat().st_mtime
        persisted = {
            k: v
            for k, v in session.items()
            if k not in {"cancel_requested", "active_turn_id"}
        }
        persisted["codex_user_hashes"] = list(session.get("codex_user_hashes") or [])[-200:]
        persisted["synced_to_gemini_ids"] = list(session.get("synced_to_gemini_ids") or [])[-300:]
        persisted["synced_to_codex_ids"] = list(session.get("synced_to_codex_ids") or [])[-300:]
        persisted["manual_sync_to_gemini_ids"] = list(session.get("manual_sync_to_gemini_ids") or [])[-30:]
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(persisted, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(path)

    def _get_conv_lock(self, conv_id: str) -> threading.Lock:
        with self._lock:
            lock = self._conv_locks.get(conv_id)
            if lock is None:
                lock = threading.Lock()
                self._conv_locks[conv_id] = lock
            return lock

    def get_or_create_session(self, conv_id: str, cwd: Optional[str] = None, *, apply_pending: bool = True) -> dict[str, Any]:
        cid = conv_id or "default"
        with self._lock:
            sess = self._sessions.get(cid)
            if sess is None:
                sess = {"conversation_id": cid, "title": cid[:8], "cwd": cwd or ""}
                self._ensure_session_defaults(sess)
                if apply_pending and self._pending_defaults:
                    for k in ("active_agent", "sandbox", "network_access", "sync_mode", "model", "reasoning_effort", "codex_cwd"):
                        if k in self._pending_defaults and self._pending_defaults[k] is not None:
                            sess[k] = self._pending_defaults[k]
                    self._pending_defaults.clear()
                bpath = self._board_path(cid)
                if bpath.exists():
                    board_text = ensure_board_file(bpath)
                    sess["board_hash"] = text_hash(board_text)
                    sess["board_mtime"] = bpath.stat().st_mtime
                else:
                    sess["board_hash"] = text_hash(DEFAULT_BOARD_TEMPLATE)
                    sess["board_mtime"] = 0.0
                self._sessions[cid] = sess
                self._save_session_locked(sess)
                self._prune_ephemeral_sessions_locked()
            else:
                self._ensure_session_defaults(sess)
                if cwd and not sess.get("cwd"):
                    sess["cwd"] = cwd
                if apply_pending and self._pending_defaults and not self._is_meaningful_session(sess):
                    for k in ("active_agent", "sandbox", "network_access", "sync_mode", "model", "reasoning_effort", "codex_cwd"):
                        if k in self._pending_defaults and self._pending_defaults[k] is not None:
                            sess[k] = self._pending_defaults[k]
                    self._pending_defaults.clear()
                    self._save_session_locked(sess)
            self._active_conv_id = cid
            return sess

    def _refresh_board_from_disk_locked(self, sess: dict[str, Any], *, edited_by_gemini: bool = False) -> str:
        """Detect out-of-band edits to shared_board.md (e.g. by Gemini write_file) and bump board_rev."""
        bpath = self._board_path(sess["conversation_id"])
        if not bpath.exists() and not self._is_meaningful_session(sess):
            return DEFAULT_BOARD_TEMPLATE
        text = ensure_board_file(bpath)
        try:
            mtime = bpath.stat().st_mtime
        except OSError:
            mtime = 0.0
        h = text_hash(text)
        if mtime > float(sess.get("board_mtime") or 0.0) and h != sess.get("board_hash"):
            sess["board_rev"] = int(sess.get("board_rev", 0)) + 1
            sess["board_hash"] = h
            sess["board_mtime"] = mtime
            if edited_by_gemini:
                sess["gemini_seen_board_rev"] = sess["board_rev"]
            self._save_session_locked(sess)
        else:
            sess["board_mtime"] = mtime
        return text

    def _resolve_codex_cwd(self, sess: dict[str, Any]) -> str:
        custom = (sess.get("codex_cwd") or "").strip()
        if custom:
            expanded = os.path.expanduser(custom)
            if os.path.isdir(expanded):
                return os.path.normpath(expanded)
        project_cwd = (sess.get("cwd") or "").strip()
        if project_cwd and os.path.isdir(project_cwd):
            return os.path.normpath(project_cwd)
        return self.client._get_ask_cwd()

    def _start_codex_turn_async(
        self,
        conv_id: str,
        user_body: str,
        *,
        cwd: Optional[str] = None,
        transcript_path: Optional[str] = None,
        source: str = "hook",
        sandbox_override: Optional[str] = None,
        force_sync: bool = False,
    ) -> tuple[bool, str]:
        turn_ts = time.time()
        with self._lock:
            sess = self.get_or_create_session(conv_id, cwd)
            if sess.get("status") == "running":
                return False, "Codex 正在处理上一轮提问，请等待右侧面板完成，或点击「中断生成」后再发。"
            if transcript_path:
                sess["transcript_path"] = transcript_path
            eff_tpath = sess.get("transcript_path") or ""
            if sandbox_override in {"read-only", "workspace-write", "danger-full-access"}:
                sess["sandbox"] = sandbox_override
            if cwd and os.path.isdir(cwd):
                sess["cwd"] = cwd
            eff_sandbox = sess["sandbox"]
            eff_cwd = self._resolve_codex_cwd(sess)
            known_hashes = set(sess.get("codex_user_hashes") or [])
            known_hashes.add(hashlib.sha256(user_body.strip().encode("utf-8")).hexdigest()[:16])
            sess["codex_user_hashes"] = list(known_hashes)[-200:]

            sess["status"] = "running"
            sess["stream_seq"] = int(sess.get("stream_seq", 0)) + 1
            sess["streaming_text"] = ""
            sess["streaming_reasoning"] = ""
            sess["streaming_step"] = "connecting to Codex..."
            sess["active_turn_id"] = None
            sess["cancel_requested"] = False
            sess["last_error"] = ""
            sess["updated_at"] = turn_ts
            if sess["title"] == conv_id[:8] and user_body:
                sess["title"] = user_body[:36]
            sess["turns"].append({
                "role": "user",
                "text": user_body,
                "source": source,
                "sandbox": eff_sandbox,
                "cwd": eff_cwd,
                "force_sync": force_sync,
                "timestamp": turn_ts,
            })
            user_turn_idx = len(sess["turns"]) - 1
            self._save_session_locked(sess)

        t = threading.Thread(
            target=self._run_codex_turn,
            kwargs={
                "conv_id": conv_id,
                "user_body": user_body,
                "eff_cwd": eff_cwd,
                "transcript_path": eff_tpath,
                "source": source,
                "user_turn_idx": user_turn_idx,
                "force_sync": force_sync,
            },
            daemon=True,
        )
        t.start()
        return True, ""

    def _select_gemini_records_for_codex(
        self,
        sess: dict[str, Any],
        archive_path: Path,
        force_sync: bool,
    ) -> list[dict[str, Any]]:
        sync_mode = sess.get("sync_mode") or "manual"
        synced_ids = set(sess.get("synced_to_codex_ids") or [])
        all_g = read_archive_records(archive_path, role="gemini", limit=40)
        unsynced = [r for r in all_g if r.get("msg_id") and r["msg_id"] not in synced_ids]

        if force_sync:
            # Explicit +sync: attach latest unsynced Gemini turn (or latest archived turn if all already synced)
            if unsynced:
                return unsynced[-1:]
            return all_g[-1:] if all_g else []

        if sync_mode == "manual":
            return []
        if sync_mode == "recent1":
            return unsynced[-1:]
        # sync_mode == "full"
        return unsynced

    def _compose_codex_turn_prompt(
        self,
        user_body: str,
        selected_gemini: list[dict[str, Any]],
        board_text: Optional[str],
        board_rev: int,
        sync_mode: str,
        archive_path: Path,
    ) -> tuple[str, list[dict[str, Any]]]:
        sections: list[str] = []
        included_records: list[dict[str, Any]] = []

        if board_text is not None:
            sections.append(f"{BOARD_TAG}（rev {board_rev}，双方最新共识参考）\n{board_text.strip()}")

        if selected_gemini:
            max_per = RECENT1_MAX_CHARS if sync_mode != "full" else 5000
            pairs = [(r, format_turn_excerpt(r, max_per, archive_path)) for r in selected_gemini]
            omitted_ids: list[str] = []
            # Bound total batch size in full mode, tracking the exact records actually included
            if sync_mode == "full":
                total = 0
                bounded: list[tuple[dict[str, Any], str]] = []
                for rec, chunk in reversed(pairs):
                    if total + len(chunk) > FULL_MAX_BATCH_CHARS and bounded:
                        break
                    bounded.append((rec, chunk))
                    total += len(chunk)
                bounded.reverse()
                included_ids_set = {id(rec) for rec, _ in bounded}
                omitted_ids = [
                    str(r.get("msg_id"))
                    for r, _ in pairs
                    if id(r) not in included_ids_set and r.get("msg_id")
                ]
                pairs = bounded
            included_records = [r for r, _ in pairs]
            formatted = [chunk for _, chunk in pairs]
            block = (
                "[以下是按当前同步策略附带的 Gemini 讨论记录（仅供上下文参考，无需复述）]\n"
                + "\n\n".join(formatted)
            )
            if omitted_ids:
                block += (
                    f"\n\n[提示：另有 {', '.join(omitted_ids)} 因本批 {FULL_MAX_BATCH_CHARS:,} 字符上限暂留下一轮自动补发；"
                    f"如需立即核对完整原文，可按编号读取归档 {archive_path}]"
                )
            sections.append(block)

        if not sections:
            return user_body, included_records
        sections.append("[以下是用户此刻直接向你（Codex）提出的原话]\n" + user_body)
        return "\n\n---\n\n".join(sections), included_records

    def _run_codex_turn(
        self,
        conv_id: str,
        user_body: str,
        *,
        eff_cwd: str,
        transcript_path: str = "",
        source: str = "hook",
        user_turn_idx: int = -1,
        force_sync: bool = False,
    ) -> dict[str, Any]:
        conv_lock = self._get_conv_lock(conv_id)
        board_path = self._board_path(conv_id)
        archive_path = self._archive_path(conv_id)

        with conv_lock:
            with self._lock:
                sess = self.get_or_create_session(conv_id)
                eff_sandbox = sess["sandbox"]
                eff_network = bool(sess.get("network_access", False))
                eff_model = sess.get("model")
                eff_effort = sess.get("reasoning_effort")
                existing_tid = sess.get("thread_id")
                sync_mode = sess.get("sync_mode") or "manual"
                last_harvest = int(sess.get("last_harvested_step", -1))
                next_g_seq = int(sess.get("next_gemini_seq", 1))
                known_hashes = set(sess.get("codex_user_hashes") or [])
                board_text_now = self._refresh_board_from_disk_locked(sess, edited_by_gemini=True)
                cur_board_rev = int(sess.get("board_rev", 0))
                codex_seen_rev = int(sess.get("codex_seen_board_rev", 0))

            # Always harvest unabridged Gemini turns into archive.jsonl (never loses history)
            new_g_recs, max_step, new_g_seq = harvest_new_gemini_turns(
                transcript_path,
                last_harvest,
                known_hashes,
                user_body,
                next_g_seq,
                archive_path,
            )
            with self._lock:
                if max_step > sess["last_harvested_step"]:
                    sess["last_harvested_step"] = max_step
                sess["next_gemini_seq"] = new_g_seq
                selected_gemini = self._select_gemini_records_for_codex(sess, archive_path, force_sync)
                send_board = board_text_now if cur_board_rev > codex_seen_rev else None
                self._save_session_locked(sess)

            prompt_for_codex, included_gemini = self._compose_codex_turn_prompt(
                user_body,
                selected_gemini,
                send_board,
                cur_board_rev,
                sync_mode,
                archive_path,
            )
            dev_instructions = build_codex_developer_instructions(board_path, archive_path)
            selected_g_ids = [r["msg_id"] for r in included_gemini if r.get("msg_id")]

            if included_gemini or send_board is not None:
                with self._lock:
                    sync_items = [
                        {
                            "msg_id": r.get("msg_id"),
                            "role": "gemini",
                            "text": (r.get("reply_text") or "")[:600],
                        }
                        for r in included_gemini
                    ]
                    if send_board is not None:
                        sync_items.insert(0, {
                            "msg_id": f"Board rev {cur_board_rev}",
                            "role": "board",
                            "text": f"已附带最新共享共识白板（rev {cur_board_rev}）",
                        })
                    sync_entry = {
                        "role": "gemini_sync",
                        "items": sync_items,
                        "timestamp": time.time(),
                    }
                    if 0 <= user_turn_idx <= len(sess["turns"]):
                        sess["turns"].insert(user_turn_idx, sync_entry)
                        sess["turns_epoch"] = int(sess.get("turns_epoch", 1)) + 1
                    else:
                        sess["turns"].append(sync_entry)
                    self._save_session_locked(sess)

            turn_accepted = {"done": False}

            def on_progress(tid: str, turn_id: Optional[str], model: Optional[str], effort: Optional[str], _st: str, label: str) -> None:
                with self._lock:
                    if tid:
                        sess["thread_id"] = tid
                    if turn_id:
                        sess["active_turn_id"] = turn_id
                        if 0 <= user_turn_idx < len(sess["turns"]):
                            if sess["turns"][user_turn_idx].get("role") == "user":
                                sess["turns"][user_turn_idx]["codex_turn_id"] = turn_id
                            elif user_turn_idx + 1 < len(sess["turns"]) and sess["turns"][user_turn_idx + 1].get("role") == "user":
                                sess["turns"][user_turn_idx + 1]["codex_turn_id"] = turn_id
                        if not turn_accepted["done"]:
                            turn_accepted["done"] = True
                            if selected_g_ids:
                                seen = set(sess.get("synced_to_codex_ids") or [])
                                seen.update(selected_g_ids)
                                sess["synced_to_codex_ids"] = list(seen)[-300:]
                            if send_board is not None:
                                sess["codex_seen_board_rev"] = cur_board_rev
                            self._save_session_locked(sess)
                    if model and not sess.get("model"):
                        sess["model"] = model
                    if effort and not sess.get("reasoning_effort"):
                        sess["reasoning_effort"] = effort
                    sess["streaming_step"] = label[:160]
                    sess["updated_at"] = time.time()

            def on_delta(kind: str, chunk: str, _params: dict[str, Any]) -> None:
                with self._lock:
                    if kind == "agentMessage":
                        sess["streaming_text"] += chunk
                    else:
                        sess["streaming_reasoning"] += chunk
                    sess["updated_at"] = time.time()

            def on_compacted(_params: dict[str, Any]) -> None:
                with self._lock:
                    sess["turns"].append({
                        "role": "system_note",
                        "text": "Codex 原生上下文已自动压缩（共享白板与原文档案不受影响）",
                        "timestamp": time.time(),
                    })
                    sess["updated_at"] = time.time()
                    self._save_session_locked(sess)

            def on_goal(goal_obj: Optional[dict[str, Any]]) -> None:
                with self._lock:
                    sess["goal"] = dict(goal_obj) if isinstance(goal_obj, dict) else None
                    sess["updated_at"] = time.time()
                    self._save_session_locked(sess)

            def is_cancelled() -> bool:
                with self._lock:
                    return bool(sess.get("cancel_requested"))

            try:
                eff_ephemeral = bool(self._ui_prefs.get("codex_ephemeral", False))
                with self._lock:
                    cur_goal = sess.get("goal")
                    pending_goal = dict(cur_goal) if isinstance(cur_goal, dict) and cur_goal.get("pending") else None
                try:
                    result = self.client._execute_turn(
                        prompt=prompt_for_codex,
                        cwd=eff_cwd,
                        sandbox=eff_sandbox,
                        model=eff_model,
                        reasoning_effort=eff_effort,
                        thread_id=existing_tid,
                        session_key=f"dialogue-{self._safe_id(conv_id)}",
                        timeout_sec=None,
                        hard_cap_sec=None,
                        progress_cb=on_progress,
                        delta_cb=on_delta,
                        compacted_cb=on_compacted,
                        goal_cb=on_goal,
                        initial_goal=pending_goal,
                        developer_instructions=dev_instructions,
                        ephemeral_override=eff_ephemeral,
                        network_access=eff_network,
                        cancel_check=is_cancelled,
                    )
                except RuntimeError as exc:
                    if existing_tid and "could not be resumed" in str(exc):
                        result = self.client._execute_turn(
                            prompt=prompt_for_codex,
                            cwd=eff_cwd,
                            sandbox=eff_sandbox,
                            model=eff_model,
                            reasoning_effort=eff_effort,
                            thread_id=None,
                            session_key=f"dialogue-{self._safe_id(conv_id)}",
                            timeout_sec=None,
                            hard_cap_sec=None,
                            progress_cb=on_progress,
                            delta_cb=on_delta,
                            compacted_cb=on_compacted,
                            goal_cb=on_goal,
                            initial_goal=pending_goal,
                            developer_instructions=dev_instructions,
                            ephemeral_override=eff_ephemeral,
                            network_access=eff_network,
                            cancel_check=is_cancelled,
                        )
                    else:
                        raise

                raw_codex_text = result.get("text") or ""
                display_text, board_patch = extract_board_update(raw_codex_text)
                board_updated_rev: Optional[int] = None

                with self._lock:
                    c_seq = int(sess.get("next_codex_seq", 1))
                    msg_id = f"C#{c_seq}"
                    sess["next_codex_seq"] = c_seq + 1

                    if board_patch is not None:
                        written, mtime = write_board_file(board_path, board_patch)
                        new_rev = int(sess.get("board_rev", 0)) + 1
                        sess["board_rev"] = new_rev
                        sess["board_hash"] = text_hash(written)
                        sess["board_mtime"] = mtime
                        sess["codex_seen_board_rev"] = new_rev
                        board_updated_rev = new_rev

                    sess["thread_id"] = result.get("thread_id") or sess.get("thread_id")
                    sess["turns"].append({
                        "msg_id": msg_id,
                        "role": "codex",
                        "text": display_text,
                        "reasoning": sess.get("streaming_reasoning") or "",
                        "model": result.get("model") or eff_model,
                        "reasoning_effort": result.get("reasoning_effort") or eff_effort,
                        "sandbox": eff_sandbox,
                        "duration_ms": result.get("duration_ms"),
                        "token_usage": result.get("token_usage"),
                        "board_updated_rev": board_updated_rev,
                        "timestamp": time.time(),
                    })
                    sess["status"] = "idle"
                    sess["streaming_text"] = ""
                    sess["streaming_reasoning"] = ""
                    sess["streaming_step"] = ""
                    sess["active_turn_id"] = None
                    sess["updated_at"] = time.time()
                    self._save_session_locked(sess)

                append_archive_records(archive_path, [{
                    "msg_id": msg_id,
                    "role": "codex",
                    "user_text": user_body,
                    "reply_text": display_text,
                    "model": result.get("model") or eff_model,
                    "sandbox": eff_sandbox,
                    "timestamp": time.time(),
                }])

                return {
                    "ok": True,
                    "msg_id": msg_id,
                    "text": display_text,
                    "thread_id": sess["thread_id"],
                    "model": result.get("model"),
                    "reasoning_effort": result.get("reasoning_effort"),
                    "duration_ms": result.get("duration_ms"),
                    "sandbox": eff_sandbox,
                    "board_updated_rev": board_updated_rev,
                }
            except _JobCancelledError:
                with self._lock:
                    partial = sess.get("streaming_text") or ""
                    if partial:
                        sess["turns"].append({
                            "role": "codex",
                            "text": partial + "\n\n*(已手动中断)*",
                            "reasoning": sess.get("streaming_reasoning") or "",
                            "model": sess.get("model"),
                            "sandbox": eff_sandbox,
                            "cancelled": True,
                            "timestamp": time.time(),
                        })
                    sess["status"] = "idle"
                    sess["streaming_text"] = ""
                    sess["streaming_reasoning"] = ""
                    sess["streaming_step"] = "已中断"
                    sess["active_turn_id"] = None
                    sess["cancel_requested"] = False
                    sess["updated_at"] = time.time()
                    self._save_session_locked(sess)
                return {"ok": False, "cancelled": True, "text": partial}
            except Exception as exc:
                err_msg = str(exc)
                with self._lock:
                    sess["status"] = "error"
                    sess["last_error"] = err_msg
                    sess["streaming_step"] = f"错误: {err_msg[:120]}"
                    sess["active_turn_id"] = None
                    sess["turns"].append({
                        "role": "error",
                        "text": err_msg,
                        "timestamp": time.time(),
                    })
                    sess["updated_at"] = time.time()
                    self._save_session_locked(sess)
                return {"ok": False, "error": err_msg}

    def _build_gemini_sync_messages_locked(
        self,
        sess: dict[str, Any],
        *,
        force_sync: bool,
        prev_agent: str,
        has_body: bool,
    ) -> list[str]:
        cid = sess["conversation_id"]
        if not self._is_meaningful_session(sess) and not force_sync and prev_agent == "gemini":
            return []
        board_path = self._board_path(cid)
        archive_path = self._archive_path(cid)
        sync_mode = sess.get("sync_mode") or "manual"
        synced_ids = set(sess.get("synced_to_gemini_ids") or [])
        manual_queue = list(sess.get("manual_sync_to_gemini_ids") or [])
        sess["manual_sync_to_gemini_ids"] = []

        out: list[str] = []

        # 1. Board awareness: initial lightweight path pointer OR updated board content when rev advanced
        board_text = self._refresh_board_from_disk_locked(sess, edited_by_gemini=False)
        cur_rev = int(sess.get("board_rev", 0))
        gemini_seen_rev = int(sess.get("gemini_seen_board_rev", -1))
        if gemini_seen_rev < 0:
            header = (
                f"[跨模型协同档案路径] 本对话共享科研共识白板：{board_path}（rev {cur_rev}）；"
                f"完整原文档案：{archive_path}。当前同步模式：{sync_mode}（默认不自动倒灌流水账，可按需读取白板或档案编号）。"
            )
            if cur_rev > 0:
                header += f"\n\n{BOARD_TAG}（rev {cur_rev}）\n{board_text.strip()}"
            out.append(header)
            sess["gemini_seen_board_rev"] = cur_rev
        elif cur_rev > gemini_seen_rev:
            out.append(f"{BOARD_TAG}（rev {cur_rev}，白板路径：{board_path}）\n{board_text.strip()}")
            sess["gemini_seen_board_rev"] = cur_rev

        # 2. Select Codex archive records to sync according to mode + manual queue + +sync flag
        all_c = read_archive_records(archive_path, role="codex", limit=40)
        by_id = {r["msg_id"]: r for r in all_c if r.get("msg_id")}
        chosen: list[dict[str, Any]] = []
        chosen_ids: set[str] = set()

        def add_rec(rec: Optional[dict[str, Any]], *, allow_already_synced: bool = False) -> None:
            if not rec:
                return
            mid = rec.get("msg_id")
            if not mid or mid in chosen_ids:
                return
            if not allow_already_synced and mid in synced_ids:
                return
            chosen.append(rec)
            chosen_ids.add(mid)

        # Always honor explicit user-queued turns from panel "同步给 Gemini" button
        for mid in manual_queue:
            add_rec(by_id.get(mid), allow_already_synced=True)

        unsynced_c = [r for r in all_c if r.get("msg_id") and r["msg_id"] not in synced_ids]
        if force_sync:
            add_rec(unsynced_c[-1] if unsynced_c else (all_c[-1] if all_c else None), allow_already_synced=not unsynced_c)
        elif sync_mode == "recent1":
            if unsynced_c:
                add_rec(unsynced_c[-1])
        elif sync_mode == "full":
            for r in unsynced_c:
                add_rec(r)

        if chosen:
            max_per = RECENT1_MAX_CHARS if (sync_mode == "recent1" and not force_sync and not manual_queue) else 8000
            parts = [format_turn_excerpt(r, max_per, archive_path) for r in chosen]
            out.append(f"{SYNC_TAG}\n" + "\n\n".join(parts))
            synced_ids.update(chosen_ids)
            sess["synced_to_gemini_ids"] = list(synced_ids)[-300:]

        if sess.get("status") == "running":
            out.append(
                "[跨模型状态提示] Codex 当前仍在后台独立执行上一轮提问，本次切回 Gemini 未中断 Codex；"
                "Codex 完成后其结果将归档并按当前同步策略衔接。"
            )
        if prev_agent != "gemini" and not has_body:
            out.append("[模式切换] 用户已将主聊天框路由切回 Gemini，请简短确认并继续协助。")

        return out

    def handle_session_start(self, payload: dict[str, Any]) -> dict[str, Any]:
        conv_id = (payload.get("conversation_id") or "").strip()
        cwd = payload.get("cwd") or ""
        transcript_path = payload.get("transcript_path") or ""
        if not conv_id:
            return {"ok": False}
        with self._lock:
            sess = self.get_or_create_session(conv_id, cwd, apply_pending=False)
            if transcript_path:
                sess["transcript_path"] = transcript_path
            if cwd and os.path.isdir(cwd):
                sess["cwd"] = cwd
            self._hook_seq += 1
            sess["updated_at"] = time.time()
            self._save_session_locked(sess)
        return {"ok": True, "conversation_id": conv_id, "hook_seq": self._hook_seq}

    def handle_hook_route(self, payload: dict[str, Any]) -> dict[str, Any]:
        conv_id = payload.get("conversation_id") or "default"
        user_input = payload.get("user_input") or ""
        cwd = payload.get("cwd") or ""
        transcript_path = payload.get("transcript_path") or ""
        inv_num = payload.get("invocation_num", 0)

        if inv_num != 0:
            return {"action": "pass_to_gemini"}

        target, sandbox_override, body, special_cmd, force_sync = parse_routing_input(user_input)
        with self._lock:
            sess = self.get_or_create_session(conv_id, cwd)
            if transcript_path:
                sess["transcript_path"] = transcript_path
            if cwd and os.path.isdir(cwd):
                sess["cwd"] = cwd
            prev_agent = sess["active_agent"]

            if special_cmd not in {"cancel", "cwd"}:
                if target is not None:
                    sess["active_agent"] = target
                if sandbox_override is not None:
                    sess["sandbox"] = sandbox_override

            active_agent = sess["active_agent"]
            is_bare_gemini_switch = (
                active_agent == "gemini"
                and target == "gemini"
                and not body
                and not force_sync
                and special_cmd not in {"cancel", "cwd"}
            )
            if prev_agent != active_agent:
                sess["route_change_seq"] = int(sess.get("route_change_seq", 0)) + 1
                sess["turns"].append({
                    "role": "system_note",
                    "note_type": "route_switch",
                    "from_agent": prev_agent,
                    "to_agent": active_agent,
                    "timestamp": time.time(),
                })
            elif is_bare_gemini_switch:
                sess["route_change_seq"] = int(sess.get("route_change_seq", 0)) + 1
            self._hook_seq += 1
            pending_sync: list[str] = []
            if active_agent == "gemini" and not is_bare_gemini_switch and special_cmd not in {"cancel", "cwd"}:
                pending_sync = self._build_gemini_sync_messages_locked(
                    sess,
                    force_sync=force_sync,
                    prev_agent=prev_agent,
                    has_body=bool(body),
                )
            sess["updated_at"] = time.time()
            self._save_session_locked(sess)

        if special_cmd == "cancel":
            res = self.cancel_turn(conv_id)
            note = "已向运行中的 Codex 发送中断请求。" if res.get("cancelled") else "当前没有正在运行的 Codex 任务。"
            with self._lock:
                sess["turns"].append({"role": "system_note", "text": note, "timestamp": time.time()})
                sess["updated_at"] = time.time()
                self._save_session_locked(sess)
            return {"action": "terminate_only"}

        if special_cmd == "cwd":
            raw_path = body.strip()
            if not raw_path or raw_path.lower() in {"default", "reset", "auto", "follow"}:
                self.update_config(conv_id, codex_cwd="")
                eff = self._resolve_codex_cwd(sess)
                note = f"Codex 工作目录已恢复为跟随 Gemini 项目目录：{eff}"
            else:
                try:
                    cfg = self.update_config(conv_id, codex_cwd=raw_path)
                    note = f"Codex 独立工作目录已切换为：{cfg['effective_cwd']}（讨论白板与归档仍与 Gemini 共享）"
                except ValueError as exc:
                    note = f"设置 Codex 工作目录失败：{exc}"
            with self._lock:
                sess["turns"].append({"role": "system_note", "text": note, "timestamp": time.time()})
                sess["updated_at"] = time.time()
                self._save_session_locked(sess)
            return {"action": "terminate_only"}

        if active_agent == "gemini":
            if is_bare_gemini_switch:
                return {"action": "terminate_only"}
            return {
                "action": "pass_to_gemini",
                "switched": prev_agent != "gemini",
                "pending_sync_messages": pending_sync,
            }

        # active_agent == "codex"
        if not body:
            if prev_agent == active_agent:
                with self._lock:
                    sess["turns"].append({
                        "role": "system_note",
                        "note_type": "route_switch",
                        "from_agent": prev_agent,
                        "to_agent": "codex",
                        "timestamp": time.time(),
                    })
                    sess["updated_at"] = time.time()
                    self._save_session_locked(sess)
            return {"action": "terminate_only"}

        started, reason = self._start_codex_turn_async(
            conv_id,
            body,
            cwd=cwd,
            transcript_path=transcript_path,
            source="hook",
            sandbox_override=sandbox_override,
            force_sync=force_sync,
        )
        if not started:
            with self._lock:
                sess["turns"].append({"role": "system_note", "text": reason, "timestamp": time.time()})
                sess["updated_at"] = time.time()
                self._save_session_locked(sess)
        return {"action": "terminate_only"}

    def send_from_panel(
        self,
        conv_id: Optional[str],
        text: str,
        sandbox: Optional[str] = None,
        force_sync: bool = False,
        new_session: bool = False,
    ) -> dict[str, Any]:
        if new_session and not conv_id:
            cid = f"panel-{int(time.time())}-{secrets.token_hex(3)}"
        else:
            cid = conv_id or self._active_conv_id or "default"
        raw = (text or "").strip()
        if not raw:
            raise ValueError("消息不能为空")
        # Allow +sync prefix in side panel input too
        _, _, body, _, parsed_sync = parse_routing_input(raw)
        if not body:
            body = raw
        with self._lock:
            sess = self.get_or_create_session(cid)
            tpath = sess.get("transcript_path") or ""
            cwd_val = sess.get("cwd") or ""
        started, reason = self._start_codex_turn_async(
            cid,
            body,
            cwd=cwd_val,
            transcript_path=tpath,
            source="panel",
            sandbox_override=sandbox,
            force_sync=force_sync or parsed_sync,
        )
        if not started:
            raise RuntimeError(reason)
        return {"started": True, "conversation_id": cid}

    def edit_last_turn(
        self,
        conv_id: Optional[str],
        new_text: str,
    ) -> dict[str, Any]:
        """Revert the latest Codex user+assistant turn and resend with edited prompt text."""
        cid = conv_id or self._active_conv_id or "default"
        raw = (new_text or "").strip()
        if not raw:
            raise ValueError("Edited message cannot be empty.")

        _, _, body, _, parsed_sync = parse_routing_input(raw)
        if not body:
            body = raw

        conv_lock = self._get_conv_lock(cid)
        with conv_lock:
            with self._lock:
                sess = self._sessions.get(cid)
                if not sess:
                    raise ValueError("Session not found.")
                if sess.get("status") == "running":
                    raise RuntimeError("Codex is still running. Stop it before editing the last message.")
                turns = sess.get("turns") or []
                last_user_idx = -1
                for i in range(len(turns) - 1, -1, -1):
                    if turns[i].get("role") == "user":
                        last_user_idx = i
                        break
                if last_user_idx < 0:
                    raise ValueError("No user message to edit in this session.")
                last_user_turn = turns[last_user_idx]
                saved_turn_id = last_user_turn.get("codex_turn_id")
                tid = sess.get("thread_id")
                had_codex_reply = any(t.get("role") == "codex" for t in turns[last_user_idx + 1:])
                tpath = sess.get("transcript_path") or ""
                cwd_val = sess.get("cwd") or ""

            revert_method = "none"
            new_tid = tid
            if tid and (had_codex_reply or saved_turn_id):
                rev = self.client.revert_last_turn(tid, before_turn_id=saved_turn_id)
                revert_method = rev.get("method") or "thread/revert"
                new_tid = rev.get("thread_id")

            with self._lock:
                sess = self._sessions[cid]
                cut_idx = last_user_idx
                if cut_idx > 0 and sess["turns"][cut_idx - 1].get("role") == "gemini_sync":
                    cut_idx -= 1
                sess["turns"] = sess["turns"][:cut_idx]
                sess["turns_epoch"] = int(sess.get("turns_epoch", 1)) + 1
                sess["thread_id"] = new_tid
                if new_tid is None:
                    sess["codex_seen_board_rev"] = 0
                sess["updated_at"] = time.time()
                self._save_session_locked(sess)

        started, reason = self._start_codex_turn_async(
            cid,
            body,
            cwd=cwd_val,
            transcript_path=tpath,
            source="panel",
            force_sync=parsed_sync,
        )
        if not started:
            raise RuntimeError(reason)
        return {"started": True, "conversation_id": cid, "revert_method": revert_method}

    def manage_goal(
        self,
        conv_id: Optional[str],
        *,
        action: str = "get",
        objective: Optional[str] = None,
        status: Optional[str] = None,
        token_budget: Optional[int] = None,
        start_now: bool = False,
    ) -> dict[str, Any]:
        """Get, set, pause, resume, or clear official Codex Goal mode for a session."""
        cid = conv_id or self._active_conv_id or "default"
        with self._lock:
            sess = self.get_or_create_session(cid)
            tid = sess.get("thread_id")
            cur_goal = dict(sess["goal"]) if isinstance(sess.get("goal"), dict) else None
            cwd_val = sess.get("cwd") or ""
            tpath = sess.get("transcript_path") or ""

        if action == "get":
            if tid:
                try:
                    live_goal = self.client.get_thread_goal(tid)
                except Exception as exc:
                    return {"goal": cur_goal, "warning": str(exc), "conversation_id": cid}
                with self._lock:
                    sess["goal"] = live_goal
                    sess["updated_at"] = time.time()
                    self._save_session_locked(sess)
                return {"goal": live_goal, "conversation_id": cid}
            return {"goal": cur_goal, "conversation_id": cid}

        if action == "clear":
            if tid:
                try:
                    self.client.clear_thread_goal(tid)
                except Exception:
                    pass
            with self._lock:
                sess["goal"] = None
                sess["updated_at"] = time.time()
                self._save_session_locked(sess)
            return {"cleared": True, "goal": None, "conversation_id": cid}

        if action in {"pause", "resume"}:
            target_status = "paused" if action == "pause" else "active"
            if tid:
                goal_obj = self.client.set_thread_goal(tid, status=target_status)
                with self._lock:
                    sess["goal"] = goal_obj
                    sess["updated_at"] = time.time()
                    self._save_session_locked(sess)
                return {"goal": goal_obj, "conversation_id": cid}
            if cur_goal:
                cur_goal["status"] = "paused" if action == "pause" else "pending"
                with self._lock:
                    sess["goal"] = cur_goal
                    sess["updated_at"] = time.time()
                    self._save_session_locked(sess)
                return {"goal": cur_goal, "conversation_id": cid}
            raise ValueError("No Goal is currently set on this session.")

        if action == "set":
            obj_text = (objective or "").strip()
            if not obj_text and cur_goal:
                obj_text = str(cur_goal.get("objective") or "").strip()
            if not obj_text:
                raise ValueError("Goal objective cannot be empty.")
            budget_val: Optional[int] = None
            if token_budget is not None and int(token_budget) > 0:
                budget_val = int(token_budget)
            if tid:
                goal_obj = self.client.set_thread_goal(
                    tid,
                    objective=obj_text,
                    status=status or "active",
                    token_budget=budget_val,
                )
            else:
                goal_obj = {
                    "objective": obj_text,
                    "status": "pending",
                    "tokenBudget": budget_val,
                    "tokensUsed": 0,
                    "timeUsedSeconds": 0,
                    "pending": True,
                }
            with self._lock:
                sess["goal"] = goal_obj
                sess["updated_at"] = time.time()
                self._save_session_locked(sess)

            started = False
            if start_now:
                ok, reason = self._start_codex_turn_async(
                    cid,
                    f"已激活官方 Goal 模式，请围绕以下目标自主持续推进直至完成或遇到阻塞：\n\n{obj_text}",
                    cwd=cwd_val,
                    transcript_path=tpath,
                    source="panel",
                )
                if not ok:
                    raise RuntimeError(reason)
                started = True
            return {"goal": goal_obj, "started": started, "conversation_id": cid}

        raise ValueError(f"Unsupported goal action: {action}")

    def cancel_turn(self, conv_id: Optional[str]) -> dict[str, Any]:
        cid = conv_id or self._active_conv_id or "default"
        with self._lock:
            sess = self._sessions.get(cid)
            if not sess:
                return {"cancelled": False, "reason": "未找到会话"}
            sess["cancel_requested"] = True
            tid = sess.get("thread_id")
            turn_id = sess.get("active_turn_id")
        err = self.client._try_interrupt(tid, turn_id) if tid and turn_id else None
        return {"cancelled": True, "warning": err}

    def mark_or_queue_sync(self, conv_id: Optional[str], msg_id: str, action: str = "mark_synced") -> dict[str, Any]:
        """Deduplicate quoted messages ('mark_synced') or queue a turn for next Gemini prompt ('queue_sync')."""
        cid = conv_id or self._active_conv_id or "default"
        mid = (msg_id or "").strip()
        if not mid:
            raise ValueError("缺少 msg_id")
        with self._lock:
            sess = self.get_or_create_session(cid)
            if action == "mark_synced":
                seen = set(sess.get("synced_to_gemini_ids") or [])
                seen.add(mid)
                sess["synced_to_gemini_ids"] = list(seen)[-300:]
                # Also remove from manual queue if user already attached it via quote pill
                sess["manual_sync_to_gemini_ids"] = [
                    x for x in (sess.get("manual_sync_to_gemini_ids") or []) if x != mid
                ]
            elif action == "queue_sync":
                q = list(sess.get("manual_sync_to_gemini_ids") or [])
                if mid not in q:
                    q.append(mid)
                sess["manual_sync_to_gemini_ids"] = q[-30:]
            else:
                raise ValueError(f"不支持的操作: {action}")
            sess["updated_at"] = time.time()
            self._save_session_locked(sess)
            return {
                "ok": True,
                "msg_id": mid,
                "action": action,
                "queued_count": len(sess.get("manual_sync_to_gemini_ids") or []),
            }

    def _resolve_local_path(self, conv_id: Optional[str], raw_path: str, base_dir: Optional[str] = None) -> tuple[Path, str]:
        """Resolve a local path or file:// URI relative to base_dir or the active session's working directory."""
        s = (raw_path or "").strip()
        if not s:
            raise ValueError("Empty file path.")
        fragment = ""
        if "#" in s:
            s, fragment = s.split("#", 1)
        if s.lower().startswith("file://"):
            parsed = urlparse(s)
            path_str = unquote(parsed.path or "")
            if os.name == "nt" and len(path_str) >= 3 and path_str[0] == "/" and path_str[2] == ":":
                path_str = path_str[1:]
        else:
            path_str = unquote(s)

        base_cwd = ""
        cid = conv_id or self._active_conv_id
        with self._lock:
            sess = self._sessions.get(cid) if cid else None
            if sess:
                base_cwd = (sess.get("codex_cwd") or sess.get("cwd") or "").strip()

        def _make_path(candidate: str) -> Path:
            p = Path(candidate).expanduser()
            if p.is_absolute():
                return p.resolve()
            if base_dir:
                from_base = (Path(base_dir).expanduser() / p).resolve()
                if from_base.exists():
                    return from_base
            return (Path(base_cwd or os.getcwd()).expanduser() / p).resolve()

        resolved = _make_path(path_str)
        # Support `path/to/file.py:42` or `path/to/file.py:42:10` line suffixes
        if not resolved.exists():
            m = re.match(r"^(.+?):(\d+)(?::\d+)?$", path_str)
            if m:
                alt = _make_path(m.group(1))
                if alt.exists():
                    resolved = alt
                    if not fragment:
                        fragment = f"L{m.group(2)}"
        return resolved, fragment

    def preview_local_file(self, conv_id: Optional[str], raw_path: str, base_dir: Optional[str] = None) -> dict[str, Any]:
        """Read a local image/video/markdown/text file for safe in-panel Lightbox preview."""
        resolved, fragment = self._resolve_local_path(conv_id, raw_path, base_dir=base_dir)
        if not resolved.exists():
            raise FileNotFoundError(f"File not found: {resolved}")

        uri = resolved.as_uri()
        if resolved.is_dir():
            return {
                "kind": "dir",
                "resolved_path": str(resolved),
                "uri": uri,
                "filename": resolved.name or str(resolved),
                "fragment": fragment,
                "size_bytes": 0,
                "mime": "inode/directory",
            }

        size_bytes = resolved.stat().st_size
        ext = resolved.suffix.lower()
        mime_overrides = {
            ".png": "image/png",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".gif": "image/gif",
            ".webp": "image/webp",
            ".svg": "image/svg+xml",
            ".bmp": "image/bmp",
            ".ico": "image/x-icon",
            ".avif": "image/avif",
            ".mp4": "video/mp4",
            ".m4v": "video/mp4",
            ".webm": "video/webm",
            ".mov": "video/quicktime",
            ".ogv": "video/ogg",
            ".md": "text/markdown",
            ".markdown": "text/markdown",
            ".mdx": "text/markdown",
        }
        mime = mime_overrides.get(ext) or mimetypes.guess_type(str(resolved))[0] or "application/octet-stream"

        image_exts = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".bmp", ".ico", ".avif"}
        video_exts = {".mp4", ".m4v", ".webm", ".mov", ".ogv"}
        md_exts = {".md", ".markdown", ".mdx"}
        text_exts = {
            ".txt", ".log", ".json", ".jsonl", ".yaml", ".yml", ".toml", ".csv", ".tsv",
            ".py", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".css", ".scss", ".html", ".htm",
            ".xml", ".sh", ".bash", ".zsh", ".tex", ".bib", ".r", ".jl", ".c", ".cc", ".cpp",
            ".h", ".hpp", ".rs", ".go", ".java", ".sql", ".ini", ".cfg", ".conf", ".diff", ".patch",
        }

        base_info: dict[str, Any] = {
            "resolved_path": str(resolved),
            "resolved_dir": str(resolved.parent),
            "uri": uri,
            "filename": resolved.name,
            "fragment": fragment,
            "size_bytes": size_bytes,
            "mime": mime,
        }

        if ext in image_exts:
            max_bytes = 12 * 1024 * 1024
            if size_bytes > max_bytes:
                return {**base_info, "kind": "image", "too_large": True}
            b64 = base64.b64encode(resolved.read_bytes()).decode("ascii")
            return {**base_info, "kind": "image", "data_url": f"data:{mime};base64,{b64}"}

        if ext in video_exts:
            max_bytes = 15 * 1024 * 1024
            if size_bytes > max_bytes:
                return {**base_info, "kind": "video", "too_large": True}
            b64 = base64.b64encode(resolved.read_bytes()).decode("ascii")
            return {**base_info, "kind": "video", "data_url": f"data:{mime};base64,{b64}"}

        if ext in md_exts or ext in text_exts:
            max_bytes = 512 * 1024
            with resolved.open("rb") as fh:
                raw_bytes = fh.read(max_bytes + 1)
            truncated = len(raw_bytes) > max_bytes
            text = raw_bytes[:max_bytes].decode("utf-8", errors="replace")
            return {
                **base_info,
                "kind": "markdown" if ext in md_exts else "text",
                "text": text,
                "truncated": truncated,
            }

        # Fallback probe for extensionless/custom text files up to 128 KiB
        if size_bytes <= 128 * 1024:
            raw_bytes = resolved.read_bytes()
            if b"\x00" not in raw_bytes[:4096]:
                return {
                    **base_info,
                    "kind": "text",
                    "text": raw_bytes.decode("utf-8", errors="replace"),
                    "truncated": False,
                }

        return {**base_info, "kind": "other"}

    def open_local_path(self, conv_id: Optional[str], raw_path: str, reveal: bool = False) -> dict[str, Any]:
        """Open a local file or folder with the operating system's default viewer."""
        resolved, _ = self._resolve_local_path(conv_id, raw_path)
        if not resolved.exists():
            raise FileNotFoundError(f"File not found: {resolved}")
        if sys.platform == "darwin":
            cmd = ["open", "-R", str(resolved)] if reveal else ["open", str(resolved)]
            subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        elif sys.platform == "win32":
            if reveal:
                subprocess.Popen(["explorer", f"/select,{resolved}"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            else:
                os.startfile(str(resolved))  # type: ignore[attr-defined]
        else:
            target = str(resolved.parent if reveal else resolved)
            subprocess.Popen(["xdg-open", target], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return {"opened": True, "resolved_path": str(resolved), "uri": resolved.as_uri()}

    def get_or_update_board(self, conv_id: Optional[str], board_text: Optional[str] = None) -> dict[str, Any]:
        cid = conv_id or self._active_conv_id or "default"
        with self._lock:
            sess = self.get_or_create_session(cid)
            bpath = self._board_path(cid)
            apath = self._archive_path(cid)
            if board_text is not None:
                written, mtime = write_board_file(bpath, board_text)
                new_rev = int(sess.get("board_rev", 0)) + 1
                sess["board_rev"] = new_rev
                sess["board_hash"] = text_hash(written)
                sess["board_mtime"] = mtime
                sess["updated_at"] = time.time()
                self._save_session_locked(sess)
                text = written
            else:
                text = self._refresh_board_from_disk_locked(sess, edited_by_gemini=False)
            return {
                "conversation_id": cid,
                "board_rev": int(sess.get("board_rev", 0)),
                "board_text": text,
                "board_path": str(bpath),
                "archive_path": str(apath),
            }

    def delete_session(self, conv_id: Optional[str]) -> dict[str, Any]:
        cid = (conv_id or "").strip()
        if not cid:
            raise ValueError("Missing conversation_id to delete.")
        with self._lock:
            sess = self._sessions.get(cid)
            if not sess:
                return {"deleted": False, "conversation_id": cid}
            if sess.get("status") == "running":
                raise RuntimeError("Codex is still running in this session. Stop it before deleting.")
            old_tid = sess.get("thread_id")
            self._sessions.pop(cid, None)
            self._conv_locks.pop(cid, None)
            for path in (self._session_path(cid), self._board_path(cid), self._archive_path(cid)):
                try:
                    if path.exists():
                        path.unlink()
                except OSError:
                    pass
            if self._active_conv_id == cid:
                remaining = sorted(
                    self._sessions.values(),
                    key=lambda s: float(s.get("updated_at") or 0.0),
                    reverse=True,
                )
                self._active_conv_id = remaining[0]["conversation_id"] if remaining else None
        if old_tid:
            try:
                self.client.manage_threads("close", thread_id=old_tid)
            except Exception:
                pass
        return {"deleted": True, "conversation_id": cid, "active_conversation_id": self._active_conv_id}

    def update_config(
        self,
        conv_id: Optional[str],
        *,
        sandbox: Optional[str] = None,
        network_access: Optional[bool] = None,
        model: Optional[str] = None,
        reasoning_effort: Optional[str] = None,
        active_agent: Optional[str] = None,
        codex_cwd: Optional[str] = None,
        sync_mode: Optional[str] = None,
        ui_lang: Optional[str] = None,
        ui_font_size: Optional[int] = None,
        codex_ephemeral: Optional[bool] = None,
        attach_from_conversation_id: Optional[str] = None,
        standby: bool = False,
        reset_thread: bool = False,
        clear_turns: bool = False,
    ) -> dict[str, Any]:
        cid = conv_id or self._active_conv_id or "default"
        with self._lock:
            prefs_changed = False
            if ui_lang in {"auto", "en", "zh"}:
                self._ui_prefs["ui_lang"] = ui_lang
                prefs_changed = True
            if ui_font_size is not None:
                try:
                    fs = max(12, min(20, int(ui_font_size)))
                    self._ui_prefs["ui_font_size"] = fs
                    prefs_changed = True
                except (TypeError, ValueError):
                    pass
            if codex_ephemeral is not None:
                self._ui_prefs["codex_ephemeral"] = bool(codex_ephemeral)
                prefs_changed = True
            if prefs_changed:
                self._save_ui_prefs_locked()
            if standby:
                if sandbox in {"read-only", "workspace-write", "danger-full-access"}:
                    self._pending_defaults["sandbox"] = sandbox
                if network_access is not None:
                    self._pending_defaults["network_access"] = bool(network_access)
                if model is not None:
                    self._pending_defaults["model"] = model.strip() or None
                if reasoning_effort is not None:
                    self._pending_defaults["reasoning_effort"] = reasoning_effort.strip() or None
                if active_agent in {"codex", "gemini"}:
                    self._pending_defaults["active_agent"] = active_agent
                if sync_mode in {"manual", "recent1", "full"}:
                    self._pending_defaults["sync_mode"] = sync_mode
                if codex_cwd is not None:
                    cleaned_cwd = codex_cwd.strip()
                    if not cleaned_cwd:
                        self._pending_defaults["codex_cwd"] = ""
                    else:
                        expanded = os.path.normpath(os.path.expanduser(cleaned_cwd))
                        if not os.path.isdir(expanded):
                            raise ValueError(f"Directory does not exist: {expanded}")
                        self._pending_defaults["codex_cwd"] = expanded
                return {
                    "standby": True,
                    "active_agent": self._pending_defaults.get("active_agent", "gemini"),
                    "sandbox": self._pending_defaults.get("sandbox", "read-only"),
                    "network_access": bool(self._pending_defaults.get("network_access", False)),
                    "sync_mode": self._pending_defaults.get("sync_mode", "manual"),
                    "model": self._pending_defaults.get("model"),
                    "reasoning_effort": self._pending_defaults.get("reasoning_effort"),
                    "codex_cwd": self._pending_defaults.get("codex_cwd", ""),
                    "ui_lang": self._ui_prefs.get("ui_lang", "auto"),
                    "codex_ephemeral": bool(self._ui_prefs.get("codex_ephemeral", False)),
                }
            # Allow updating global UI prefs even before any session exists
            if (
                (ui_lang is not None or ui_font_size is not None or codex_ephemeral is not None)
                and sandbox is None
                and network_access is None
                and model is None
                and reasoning_effort is None
                and active_agent is None
                and codex_cwd is None
                and sync_mode is None
                and attach_from_conversation_id is None
                and not reset_thread
                and not clear_turns
                and cid not in self._sessions
            ):
                return {
                    "ui_lang": self._ui_prefs.get("ui_lang", "auto"),
                    "ui_font_size": int(self._ui_prefs.get("ui_font_size") or 15),
                    "codex_ephemeral": bool(self._ui_prefs.get("codex_ephemeral", False)),
                }
            sess = self.get_or_create_session(cid)
            if sandbox in {"read-only", "workspace-write", "danger-full-access"}:
                sess["sandbox"] = sandbox
            if network_access is not None:
                sess["network_access"] = bool(network_access)
            if model is not None:
                sess["model"] = model.strip() or None
            if reasoning_effort is not None:
                sess["reasoning_effort"] = reasoning_effort.strip() or None
            if active_agent in {"codex", "gemini"}:
                prev_agent = sess.get("active_agent", "gemini")
                sess["active_agent"] = active_agent
                if prev_agent != active_agent:
                    sess["route_change_seq"] = int(sess.get("route_change_seq", 0)) + 1
            if sync_mode in {"manual", "recent1", "full"}:
                sess["sync_mode"] = sync_mode
            if codex_cwd is not None:
                cleaned_cwd = codex_cwd.strip()
                if not cleaned_cwd:
                    sess["codex_cwd"] = ""
                else:
                    expanded = os.path.normpath(os.path.expanduser(cleaned_cwd))
                    if not os.path.isdir(expanded):
                        raise ValueError(f"Directory does not exist: {expanded}")
                    sess["codex_cwd"] = expanded
            if attach_from_conversation_id:
                src_id = attach_from_conversation_id.strip()
                if src_id == cid:
                    raise ValueError("Cannot attach a session to itself.")
                src = self._sessions.get(src_id)
                if not src:
                    raise ValueError("Source session not found.")
                if sess.get("status") == "running" or src.get("status") == "running":
                    raise RuntimeError("Stop running Codex turns before attaching a thread.")
                src_tid = src.get("thread_id")
                if not src_tid:
                    raise ValueError("Source session does not have an active Codex thread.")
                old_tid = sess.get("thread_id")
                sess["thread_id"] = src_tid
                src["thread_id"] = None
                sess["goal"] = dict(src["goal"]) if isinstance(src.get("goal"), dict) else None
                src["goal"] = None
                if src.get("model"):
                    sess["model"] = src["model"]
                if src.get("reasoning_effort"):
                    sess["reasoning_effort"] = src["reasoning_effort"]
                # Copy source consensus board so the new Gemini conversation inherits verified conclusions
                src_board = self._refresh_board_from_disk_locked(src, edited_by_gemini=False)
                if src_board.strip() and src_board.strip() != DEFAULT_BOARD_TEMPLATE.strip():
                    written, mtime = write_board_file(self._board_path(cid), src_board)
                    new_rev = max(int(sess.get("board_rev", 0)), int(src.get("board_rev", 0))) + 1
                    sess["board_rev"] = new_rev
                    sess["board_hash"] = text_hash(written)
                    sess["board_mtime"] = mtime
                    sess["gemini_seen_board_rev"] = -1
                    sess["codex_seen_board_rev"] = new_rev
                sess["turns"].append({
                    "role": "system_note",
                    "note_type": "attached_thread",
                    "source_title": src.get("title") or src_id[:8],
                    "timestamp": time.time(),
                })
                src["updated_at"] = time.time()
                self._save_session_locked(src)
                if old_tid and old_tid != src_tid:
                    try:
                        self.client.manage_threads("close", thread_id=old_tid)
                    except Exception:
                        pass
            if reset_thread:
                if sess.get("status") == "running":
                    raise RuntimeError("Codex is still running. Stop it before handing off to a new thread.")
                old_tid = sess.get("thread_id")
                sess["thread_id"] = None
                sess["goal"] = None
                sess["codex_seen_board_rev"] = 0
                if old_tid:
                    try:
                        self.client.manage_threads("close", thread_id=old_tid)
                    except Exception:
                        pass
            if clear_turns:
                sess["turns"] = []
                sess["turns_epoch"] = int(sess.get("turns_epoch", 1)) + 1
            if reset_thread:
                sess["turns"].append({
                    "role": "system_note",
                    "note_type": "codex_handoff",
                    "board_rev": int(sess.get("board_rev", 0)),
                    "timestamp": time.time(),
                })
            sess["updated_at"] = time.time()
            self._save_session_locked(sess)
            return {
                "conversation_id": cid,
                "active_agent": sess["active_agent"],
                "sandbox": sess["sandbox"],
                "network_access": bool(sess.get("network_access", False)),
                "sync_mode": sess["sync_mode"],
                "model": sess["model"],
                "reasoning_effort": sess["reasoning_effort"],
                "thread_id": sess["thread_id"],
                "codex_cwd": sess.get("codex_cwd") or "",
                "effective_cwd": self._resolve_codex_cwd(sess),
                "ui_lang": self._ui_prefs.get("ui_lang", "auto"),
                "codex_ephemeral": bool(self._ui_prefs.get("codex_ephemeral", False)),
            }

    def get_ui_state(
        self,
        conv_id: Optional[str] = None,
        *,
        since_turn_idx: Optional[int] = None,
        turns_epoch: Optional[int] = None,
        stream_seq: Optional[int] = None,
        stream_offset: int = 0,
        reasoning_offset: int = 0,
    ) -> dict[str, Any]:
        with self._lock:
            convs = sorted(
                self._sessions.values(),
                key=lambda s: float(s.get("updated_at") or 0.0),
                reverse=True,
            )
            target_id = conv_id if (conv_id and conv_id in self._sessions) else (self._active_conv_id or (convs[0]["conversation_id"] if convs else None))
            sess = self._sessions.get(target_id) if target_id else None
            visible_convs = [
                s for s in convs
                if self._is_meaningful_session(s) or (conv_id and s["conversation_id"] == conv_id)
            ]
            conv_list = [
                {
                    "conversation_id": s["conversation_id"],
                    "title": s.get("title") or s["conversation_id"][:8],
                    "active_agent": s.get("active_agent", "gemini"),
                    "status": s.get("status", "idle"),
                    "cwd": s.get("codex_cwd") or s.get("cwd") or "",
                    "has_thread": bool(s.get("thread_id")),
                    "turn_count": len(s.get("turns") or []),
                    "updated_at": s.get("updated_at", 0.0),
                }
                for s in visible_convs[:30]
            ]
            session_view = None
            if sess:
                self._refresh_board_from_disk_locked(sess, edited_by_gemini=False)
                all_turns = sess.get("turns") or []
                total_turns = len(all_turns)
                cur_epoch = int(sess.get("turns_epoch", 1))
                cur_stream_seq = int(sess.get("stream_seq", 0))

                if (
                    since_turn_idx is not None
                    and turns_epoch == cur_epoch
                    and 0 <= since_turn_idx <= total_turns
                ):
                    incremental = True
                    turns_base_idx = since_turn_idx
                    turns_slice = all_turns[since_turn_idx:]
                else:
                    incremental = False
                    turns_base_idx = max(0, total_turns - 80)
                    turns_slice = all_turns[turns_base_idx:]

                full_stream = sess.get("streaming_text", "")
                full_reason = sess.get("streaming_reasoning", "")
                if stream_seq == cur_stream_seq and 0 <= stream_offset <= len(full_stream) and 0 <= reasoning_offset <= len(full_reason):
                    stream_reset = False
                    stream_delta = full_stream[stream_offset:]
                    reason_delta = full_reason[reasoning_offset:]
                else:
                    stream_reset = True
                    stream_delta = full_stream
                    reason_delta = full_reason

                session_view = {
                    "conversation_id": sess["conversation_id"],
                    "title": sess.get("title"),
                    "active_agent": sess.get("active_agent", "gemini"),
                    "route_change_seq": int(sess.get("route_change_seq", 0)),
                    "thread_id": sess.get("thread_id"),
                    "cwd": sess.get("cwd") or "",
                    "codex_cwd": sess.get("codex_cwd") or "",
                    "effective_cwd": self._resolve_codex_cwd(sess),
                    "sandbox": sess.get("sandbox", "read-only"),
                    "network_access": bool(sess.get("network_access", False)),
                    "sync_mode": sess.get("sync_mode", "manual"),
                    "board_rev": int(sess.get("board_rev", 0)),
                    "model": sess.get("model"),
                    "reasoning_effort": sess.get("reasoning_effort"),
                    "status": sess.get("status", "idle"),
                    "goal": sess.get("goal"),
                    "queued_sync_count": len(sess.get("manual_sync_to_gemini_ids") or []),
                    "turns_epoch": cur_epoch,
                    "total_turns": total_turns,
                    "incremental": incremental,
                    "turns_base_idx": turns_base_idx,
                    "turns": turns_slice,
                    "stream_seq": cur_stream_seq,
                    "stream_reset": stream_reset,
                    "streaming_text_delta": stream_delta,
                    "streaming_text_len": len(full_stream),
                    "streaming_reasoning_delta": reason_delta,
                    "streaming_reasoning_len": len(full_reason),
                    "streaming_step": sess.get("streaming_step", ""),
                    "last_error": sess.get("last_error", ""),
                }
        return {
            "active_conversation_id": target_id,
            "conversations": conv_list,
            "session": session_view,
            "ui_lang": self._ui_prefs.get("ui_lang", "auto"),
            "ui_font_size": int(self._ui_prefs.get("ui_font_size") or 15),
            "codex_ephemeral": bool(self._ui_prefs.get("codex_ephemeral", False)),
            "hook_seq": self._hook_seq,
            "pending_defaults": dict(self._pending_defaults),
        }

    def _refresh_meta_sync(self) -> dict[str, Any]:
        now = time.time()
        with self._meta_lock:
            need_models = (now - self._meta_cache["models_ts"]) > 300 or not self._meta_cache["models"].get("models")
            need_quota = (now - self._meta_cache["quota_ts"]) > 60
        models_info: Optional[dict[str, Any]] = None
        quota_info: Optional[dict[str, Any]] = None
        if need_models:
            try:
                models_info = self.client.list_models()
            except Exception as exc:
                models_info = {"error": str(exc)}
        if need_quota:
            try:
                quota_info = self.client.get_rate_limits()
            except Exception as exc:
                quota_info = {"available": False, "error": str(exc)}
        with self._meta_lock:
            if models_info is not None:
                self._meta_cache["models"] = models_info
                if not models_info.get("error"):
                    self._meta_cache["models_ts"] = time.time()
            if quota_info is not None:
                self._meta_cache["quota"] = quota_info
                if quota_info.get("available"):
                    self._meta_cache["quota_ts"] = time.time()
            self._meta_cache["refreshing"] = False
            return {"models": dict(self._meta_cache["models"]), "quota": dict(self._meta_cache["quota"])}

    def warm_meta_async(self) -> None:
        with self._meta_lock:
            if self._meta_cache["refreshing"]:
                return
            self._meta_cache["refreshing"] = True
        threading.Thread(target=self._refresh_meta_sync, daemon=True).start()

    def get_models_and_quota(self, allow_stale: bool = False) -> dict[str, Any]:
        now = time.time()
        with self._meta_lock:
            has_cached = bool(self._meta_cache["models"].get("models")) or bool(self._meta_cache["quota"].get("available"))
            fresh = (now - self._meta_cache["models_ts"] <= 300) and (now - self._meta_cache["quota_ts"] <= 60)
            snapshot = {"models": dict(self._meta_cache["models"]), "quota": dict(self._meta_cache["quota"])}
        if has_cached and fresh:
            return snapshot
        if allow_stale:
            self.warm_meta_async()
            return snapshot if has_cached else {}
        if has_cached:
            self.warm_meta_async()
            return snapshot
        return self._refresh_meta_sync()


def start_local_http_bridge(manager: DialogueManager, data_dir: Path) -> tuple[ThreadingHTTPServer, int, str]:
    token = secrets.token_hex(24)

    class BridgeHandler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
            return

        def _send_json(self, code: int, body: dict[str, Any]) -> None:
            raw = json.dumps(body, ensure_ascii=True).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def _check_auth(self) -> bool:
            if self.headers.get("X-Bridge-Token") != token:
                self._send_json(403, {"error": "unauthorized"})
                return False
            return True

        def do_GET(self) -> None:  # noqa: N802
            if not self._check_auth():
                return
            if self.path == "/health":
                self._send_json(200, {"ok": True, "pid": os.getpid()})
                return
            self._send_json(404, {"error": "not found"})

        def do_POST(self) -> None:  # noqa: N802
            if not self._check_auth():
                return
            length = int(self.headers.get("Content-Length") or "0")
            raw = self.rfile.read(length) if length > 0 else b"{}"
            try:
                body = json.loads(raw.decode("utf-8"))
            except ValueError:
                self._send_json(400, {"error": "invalid json"})
                return
            if self.path == "/session_start":
                res = manager.handle_session_start(body)
                self._send_json(200, res)
                return
            if self.path == "/route":
                res = manager.handle_hook_route(body)
                self._send_json(200, res)
                return
            if self.path == "/cancel":
                res = manager.cancel_turn(body.get("conversation_id"))
                self._send_json(200, res)
                return
            self._send_json(404, {"error": "not found"})

    server = ThreadingHTTPServer(("127.0.0.1", 0), BridgeHandler)
    port = server.server_address[1]

    runtime_info = {
        "port": port,
        "token": token,
        "pid": os.getpid(),
        "data_dir": str(data_dir),
        "started_at": time.time(),
    }
    raw_info = json.dumps(runtime_info, ensure_ascii=True)
    for target_path in (data_dir / "bridge_runtime.json", FALLBACK_RUNTIME_PATH):
        try:
            target_path.parent.mkdir(parents=True, exist_ok=True)
            tmp = target_path.with_suffix(".tmp")
            tmp.write_text(raw_info, encoding="utf-8")
            os.chmod(tmp, 0o600)
            tmp.replace(target_path)
        except OSError:
            pass

    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, port, token


RESOURCES = [
    {
        "uri": PANEL_URI,
        "name": "Codex Dialogue Panel",
        "description": "Real-time streaming Codex research dialogue with KaTeX math, shared consensus board, sync modes, and official quota.",
        "mimeType": MIME_MCP_APP,
        "_meta": {
            "ui": {
                "prefersBorder": False,
                "csp": {
                    "resourceDomains": ["https://cdn.jsdelivr.net"],
                },
            }
        },
    }
]

TOOLS = [
    {
        "name": "open_codex_dialogue",
        "title": "Codex Dialogue",
        "description": (
            "Open or refresh the right-hand Codex Dialogue auxiliary pane for streaming Codex replies, Markdown & LaTeX math, "
            "sync modes, shared consensus board, working directory, and model settings."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "conversation_id": {"type": "string", "description": "Optional conversation ID to focus."}
            },
            "additionalProperties": False,
        },
        "_meta": {
            "ui": {"resourceUri": PANEL_URI},
            "com.google.antigravity/ui": {
                "entrypoints": [
                    {"type": "aux_pane", "title": "Codex Dialogue"}
                ]
            },
        },
    },
    {
        "name": "codex_dialogue_state",
        "description": "App-only: 增量轮询当前 Codex 对话实时流式文本与历史记录（零主模型 Token）。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "conversation_id": {"type": "string"},
                "since_turn_idx": {"type": "integer", "minimum": 0},
                "turns_epoch": {"type": "integer", "minimum": 0},
                "stream_seq": {"type": "integer", "minimum": 0},
                "stream_offset": {"type": "integer", "minimum": 0},
                "reasoning_offset": {"type": "integer", "minimum": 0},
            },
            "additionalProperties": False,
        },
        "_meta": {"ui": {"visibility": ["app"]}},
    },
    {
        "name": "codex_dialogue_send",
        "description": "App-only: 从右侧面板直接向 Codex 发送消息（不经过 Gemini）。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "conversation_id": {"type": "string"},
                "text": {"type": "string", "minLength": 1},
                "sandbox": {"type": "string", "enum": ["read-only", "workspace-write", "danger-full-access"]},
                "force_sync": {"type": "boolean"},
                "new_session": {"type": "boolean"},
            },
            "required": ["text"],
            "additionalProperties": False,
        },
        "_meta": {"ui": {"visibility": ["app"]}},
    },
    {
        "name": "codex_dialogue_edit_last",
        "description": "App-only: 回退上一轮 Codex 提问与回答，并用修改后的文本重新发送（基于官方 thread/revert 或 thread/fork）。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "conversation_id": {"type": "string"},
                "text": {"type": "string", "minLength": 1},
            },
            "required": ["text"],
            "additionalProperties": False,
        },
        "_meta": {"ui": {"visibility": ["app"]}},
    },
    {
        "name": "codex_dialogue_cancel",
        "description": "App-only: 中断当前正在运行中的 Codex 回复。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "conversation_id": {"type": "string"}
            },
            "additionalProperties": False,
        },
        "_meta": {"ui": {"visibility": ["app"]}},
    },
    {
        "name": "codex_dialogue_config",
        "description": "App-only: 切换当前对话的同步策略、权限模式、模型、思考强度、路由对象、独立目录或重置线程。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "conversation_id": {"type": "string"},
                "sandbox": {"type": "string", "enum": ["read-only", "workspace-write", "danger-full-access"]},
                "network_access": {"type": "boolean"},
                "sync_mode": {"type": "string", "enum": ["manual", "recent1", "full"]},
                "model": {"type": "string"},
                "reasoning_effort": {"type": "string"},
                "active_agent": {"type": "string", "enum": ["codex", "gemini"]},
                "codex_cwd": {"type": "string"},
                "ui_lang": {"type": "string", "enum": ["auto", "en", "zh"]},
                "ui_font_size": {"type": "integer", "minimum": 12, "maximum": 20},
                "codex_ephemeral": {"type": "boolean"},
                "attach_from_conversation_id": {"type": "string"},
                "standby": {"type": "boolean"},
                "reset_thread": {"type": "boolean"},
                "clear_turns": {"type": "boolean"},
            },
            "additionalProperties": False,
        },
        "_meta": {"ui": {"visibility": ["app"]}},
    },
    {
        "name": "codex_dialogue_delete_session",
        "description": "App-only: 删除插件本地保存的指定历史会话记录（.json / .board.md / .archive.jsonl）。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "conversation_id": {"type": "string", "minLength": 1},
            },
            "required": ["conversation_id"],
            "additionalProperties": False,
        },
        "_meta": {"ui": {"visibility": ["app"]}},
    },
    {
        "name": "codex_dialogue_board",
        "description": "App-only: 读取或更新当前对话的共享科研共识白板（shared_board.md）。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "conversation_id": {"type": "string"},
                "board_text": {"type": "string"},
            },
            "additionalProperties": False,
        },
        "_meta": {"ui": {"visibility": ["app"]}},
    },
    {
        "name": "codex_dialogue_mark_synced",
        "description": "App-only: 标记某条 Codex 回复已被引用去重，或将其加入下轮同步给 Gemini 的队列。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "conversation_id": {"type": "string"},
                "msg_id": {"type": "string", "minLength": 1},
                "action": {"type": "string", "enum": ["mark_synced", "queue_sync"]},
            },
            "required": ["msg_id"],
            "additionalProperties": False,
        },
        "_meta": {"ui": {"visibility": ["app"]}},
    },
    {
        "name": "codex_dialogue_meta",
        "description": "App-only: 读取本机 Codex 官方可用模型列表与 5 小时/周订阅额度。",
        "inputSchema": {
            "type": "object",
            "properties": {},
            "additionalProperties": False,
        },
        "_meta": {"ui": {"visibility": ["app"]}},
    },
    {
        "name": "codex_dialogue_preview_file",
        "description": "App-only: 解析并读取本地图像、动图/视频或 Markdown/文本报告，用于侧栏内置预览弹窗。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "conversation_id": {"type": "string"},
                "path": {"type": "string", "minLength": 1},
                "base_dir": {"type": "string"},
            },
            "required": ["path"],
            "additionalProperties": False,
        },
        "_meta": {"ui": {"visibility": ["app"]}},
    },
    {
        "name": "codex_dialogue_open_path",
        "description": "App-only: 使用本机操作系统默认应用打开或定位指定本地文件/目录。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "conversation_id": {"type": "string"},
                "path": {"type": "string", "minLength": 1},
                "reveal": {"type": "boolean"},
            },
            "required": ["path"],
            "additionalProperties": False,
        },
        "_meta": {"ui": {"visibility": ["app"]}},
    },
    {
        "name": "codex_dialogue_goal",
        "description": "App-only: 读取、设置、暂停、恢复或清除官方 Codex Goal 模式（thread/goal/*），自动启用长任务通宵超时保护。",
        "inputSchema": {
            "type": "object",
            "properties": {
                "conversation_id": {"type": "string"},
                "action": {"type": "string", "enum": ["get", "set", "pause", "resume", "clear"]},
                "objective": {"type": "string"},
                "status": {"type": "string", "enum": ["active", "paused", "complete"]},
                "token_budget": {"type": "integer", "minimum": 0},
                "start_now": {"type": "boolean"},
            },
            "required": ["action"],
            "additionalProperties": False,
        },
        "_meta": {"ui": {"visibility": ["app"]}},
    },
]


def _tool_result(structured: dict[str, Any], text: Optional[str] = None, is_error: bool = False) -> dict[str, Any]:
    res: dict[str, Any] = {
        "content": [{"type": "text", "text": text if text is not None else json.dumps(structured, ensure_ascii=False)}],
        "structuredContent": structured,
    }
    if is_error:
        res["isError"] = True
    return res


def run_mcp_stdio(manager: DialogueManager) -> None:
    write_lock = threading.Lock()

    def send(msg: dict[str, Any]) -> None:
        raw = json.dumps(msg, ensure_ascii=True)
        with write_lock:
            sys.stdout.write(raw + "\n")
            sys.stdout.flush()

    def handle_request(req: dict[str, Any]) -> None:
        req_id = req.get("id")
        method = req.get("method")
        params = req.get("params") or {}

        if req_id is None:
            return

        try:
            if method == "initialize":
                proto = params.get("protocolVersion") or "2025-03-26"
                send({
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {
                        "protocolVersion": proto,
                        "capabilities": {
                            "tools": {"listChanged": False},
                            "resources": {"subscribe": False, "listChanged": False},
                        },
                        "serverInfo": SERVER_INFO,
                    },
                })
                return

            if method == "ping":
                send({"jsonrpc": "2.0", "id": req_id, "result": {}})
                return

            if method == "tools/list":
                send({"jsonrpc": "2.0", "id": req_id, "result": {"tools": TOOLS}})
                return

            if method == "resources/list":
                send({"jsonrpc": "2.0", "id": req_id, "result": {"resources": RESOURCES}})
                return

            if method == "resources/read":
                uri = params.get("uri")
                if uri != PANEL_URI:
                    raise ValueError(f"Unknown resource URI: {uri}")
                html = UI_HTML_PATH.read_text(encoding="utf-8")
                send({
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {
                        "contents": [
                            {
                                "uri": PANEL_URI,
                                "mimeType": MIME_MCP_APP,
                                "text": html,
                                "_meta": RESOURCES[0]["_meta"],
                            }
                        ]
                    },
                })
                return

            if method == "tools/call":
                name = params.get("name")
                args = params.get("arguments") or {}

                if name == "open_codex_dialogue":
                    req_meta = params.get("_meta") or {}
                    explicit_cid = args.get("conversation_id") or req_meta.get("conversationId") or req_meta.get("conversation_id")
                    state = manager.get_ui_state(explicit_cid)
                    cached_meta = manager.get_models_and_quota(allow_stale=True)
                    if cached_meta:
                        state["meta"] = cached_meta
                    sess = state.get("session")
                    if not explicit_cid and sess and int(sess.get("total_turns") or 0) > 0:
                        state["open_in_standby"] = True
                    summary = (
                        f"Opened Codex Dialogue panel (route: {sess['active_agent']}, sync: {sess['sync_mode']}, sandbox: {sess['sandbox']})."
                        if sess
                        else "Opened Codex Dialogue panel. Type `@codex` or `>codex` in the main chat box to start."
                    )
                    send({"jsonrpc": "2.0", "id": req_id, "result": _tool_result(state, summary)})
                    return

                if name == "codex_dialogue_state":
                    state = manager.get_ui_state(
                        args.get("conversation_id"),
                        since_turn_idx=args.get("since_turn_idx"),
                        turns_epoch=args.get("turns_epoch"),
                        stream_seq=args.get("stream_seq"),
                        stream_offset=int(args.get("stream_offset") or 0),
                        reasoning_offset=int(args.get("reasoning_offset") or 0),
                    )
                    send({"jsonrpc": "2.0", "id": req_id, "result": _tool_result(state, text="ok")})
                    return

                if name == "codex_dialogue_send":
                    res = manager.send_from_panel(
                        args.get("conversation_id"),
                        args.get("text") or "",
                        args.get("sandbox"),
                        bool(args.get("force_sync")),
                        bool(args.get("new_session")),
                    )
                    send({"jsonrpc": "2.0", "id": req_id, "result": _tool_result(res, text="ok")})
                    return

                if name == "codex_dialogue_edit_last":
                    res = manager.edit_last_turn(
                        args.get("conversation_id"),
                        args.get("text") or "",
                    )
                    send({"jsonrpc": "2.0", "id": req_id, "result": _tool_result(res, text="ok")})
                    return

                if name == "codex_dialogue_cancel":
                    res = manager.cancel_turn(args.get("conversation_id"))
                    send({"jsonrpc": "2.0", "id": req_id, "result": _tool_result(res, text="ok")})
                    return

                if name == "codex_dialogue_config":
                    res = manager.update_config(
                        args.get("conversation_id"),
                        sandbox=args.get("sandbox"),
                        network_access=args.get("network_access"),
                        sync_mode=args.get("sync_mode"),
                        model=args.get("model"),
                        reasoning_effort=args.get("reasoning_effort"),
                        active_agent=args.get("active_agent"),
                        codex_cwd=args.get("codex_cwd"),
                        ui_lang=args.get("ui_lang"),
                        ui_font_size=args.get("ui_font_size"),
                        codex_ephemeral=args.get("codex_ephemeral"),
                        attach_from_conversation_id=args.get("attach_from_conversation_id"),
                        standby=bool(args.get("standby")),
                        reset_thread=bool(args.get("reset_thread")),
                        clear_turns=bool(args.get("clear_turns")),
                    )
                    send({"jsonrpc": "2.0", "id": req_id, "result": _tool_result(res, text="ok")})
                    return

                if name == "codex_dialogue_delete_session":
                    res = manager.delete_session(args.get("conversation_id"))
                    send({"jsonrpc": "2.0", "id": req_id, "result": _tool_result(res, text="ok")})
                    return

                if name == "codex_dialogue_board":
                    res = manager.get_or_update_board(
                        args.get("conversation_id"),
                        board_text=args.get("board_text"),
                    )
                    send({"jsonrpc": "2.0", "id": req_id, "result": _tool_result(res, text="ok")})
                    return

                if name == "codex_dialogue_mark_synced":
                    res = manager.mark_or_queue_sync(
                        args.get("conversation_id"),
                        args.get("msg_id") or "",
                        args.get("action") or "mark_synced",
                    )
                    send({"jsonrpc": "2.0", "id": req_id, "result": _tool_result(res, text="ok")})
                    return

                if name == "codex_dialogue_meta":
                    res = manager.get_models_and_quota()
                    send({"jsonrpc": "2.0", "id": req_id, "result": _tool_result(res, text="ok")})
                    return

                if name == "codex_dialogue_preview_file":
                    res = manager.preview_local_file(
                        args.get("conversation_id"),
                        args.get("path") or "",
                        base_dir=args.get("base_dir"),
                    )
                    send({"jsonrpc": "2.0", "id": req_id, "result": _tool_result(res, text="ok")})
                    return

                if name == "codex_dialogue_open_path":
                    res = manager.open_local_path(
                        args.get("conversation_id"),
                        args.get("path") or "",
                        bool(args.get("reveal")),
                    )
                    send({"jsonrpc": "2.0", "id": req_id, "result": _tool_result(res, text="ok")})
                    return

                if name == "codex_dialogue_goal":
                    res = manager.manage_goal(
                        args.get("conversation_id"),
                        action=args.get("action") or "get",
                        objective=args.get("objective"),
                        status=args.get("status"),
                        token_budget=args.get("token_budget"),
                        start_now=bool(args.get("start_now")),
                    )
                    send({"jsonrpc": "2.0", "id": req_id, "result": _tool_result(res, text="ok")})
                    return

                raise ValueError(f"Unknown tool: {name}")

            send({
                "jsonrpc": "2.0",
                "id": req_id,
                "error": {"code": -32601, "message": f"Method not found: {method}"},
            })
        except Exception as exc:
            send({
                "jsonrpc": "2.0",
                "id": req_id,
                "result": _tool_result({"error": str(exc)}, f"Error: {exc}", is_error=True),
            })

    for raw_line in sys.stdin:
        raw_line = raw_line.strip()
        if not raw_line:
            continue
        try:
            req = json.loads(raw_line)
        except ValueError:
            continue
        threading.Thread(target=handle_request, args=(req,), daemon=True).start()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir", default="")
    args = parser.parse_args()

    raw_dir = args.data_dir or os.environ.get("PLUGIN_DATA") or str(Path.home() / ".gemini" / "antigravity" / "codex-dialogue-data")
    data_dir = Path(raw_dir).expanduser()
    data_dir.mkdir(parents=True, exist_ok=True)

    manager = DialogueManager(data_dir)
    manager.warm_meta_async()
    http_server, _port, _token = start_local_http_bridge(manager, data_dir)
    try:
        run_mcp_stdio(manager)
    finally:
        http_server.shutdown()
        manager.client.shutdown()


if __name__ == "__main__":
    main()
