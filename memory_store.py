"""Three-tier memory helpers for Codex Dialogue: routing, unabridged archive, and shared board."""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
import time
from typing import Any, Optional

SYNC_TAG = "[跨模型讨论同步 — Codex 原文回复]"
BOARD_TAG = "[共享科研共识白板更新]"

_USER_REQ_RE = re.compile(r"<USER_REQUEST>\s*(.*?)\s*</USER_REQUEST>", re.DOTALL)
_ATTACHED_CTX_LINE_RE = re.compile(r"^\s*Attached context:[^\n]*(?:\n+|$)", re.IGNORECASE)
_SELF_APP_CTX_RE = re.compile(r"open_codex_dialogue|codex-dialogue", re.IGNORECASE)
_PREFIX_RE = re.compile(
    r"^\s*(?:@|>)(codex(?:-dialogue|:(?:code|read|cancel|cwd))?|gemini)(?=$|[\s:：,，;；!！?？])[\s:：,，]*",
    re.IGNORECASE,
)
_NATURAL_SWITCH_RE = re.compile(
    r"^\s*(?:切换回|切换到|切换为|切换|切回|切到|回到|转回|转到|换回|换到|"
    r"switch\s+(?:back\s+)?to|back\s+to|return\s+to)\s*(gemini|codex)"
    r"(?:\s*(?:处理|模式|对话|吧|一下))?"
    r"(?=$|[\s:：,，;；!！?？。\.])[\s:：,，;；!！?？。\.]*",
    re.IGNORECASE,
)
_SYNC_FLAG_RE = re.compile(r"^(?:\+sync|--sync)(?=$|[\s:：,，])[\s:：,，]*", re.IGNORECASE)
_BOARD_UPDATE_RE = re.compile(r"<board_update>\s*([\s\S]*?)\s*</board_update>", re.IGNORECASE)

DEFAULT_BOARD_TEMPLATE = """# 科研讨论共识白板

## 1. 当前研究问题与目标
- （尚未记录；双方达成关键进展后可随时更新）

## 2. 关键符号、定义与前提约定
- （无）

## 3. 已验证结论（需标注来源与证据）
- （无）

## 4. 待验证猜想与双方分歧
- （无）

## 5. 关键原文档案索引
- （无）
"""


def parse_routing_input(text: str) -> tuple[Optional[str], Optional[str], str, Optional[str], bool]:
    """Return (target_agent, sandbox_override, cleaned_body, special_cmd, force_sync)."""
    raw = text or ""
    # Antigravity prepends "Attached context: ..." lines before the user's actual text
    # when context pills (such as MCP App quotes or @file mentions) are attached.
    kept_attached: list[str] = []
    rest = raw
    while True:
        am = _ATTACHED_CTX_LINE_RE.match(rest)
        if not am:
            break
        line = am.group(0).strip()
        if line and not _SELF_APP_CTX_RE.search(line):
            kept_attached.append(line)
        rest = rest[am.end():]

    target: Optional[str] = None
    sandbox_override: Optional[str] = None
    special_cmd: Optional[str] = None
    body = rest.strip()

    m = _PREFIX_RE.match(rest)
    if m:
        token = m.group(1).lower()
        body = rest[m.end():].strip()
        if token == "gemini":
            target = "gemini"
        elif token == "codex:code":
            target, sandbox_override = "codex", "workspace-write"
        elif token == "codex:read":
            target, sandbox_override = "codex", "read-only"
        elif token == "codex:cancel":
            target, special_cmd = "codex", "cancel"
        elif token == "codex:cwd":
            target, special_cmd = "codex", "cwd"
        else:
            target = "codex"
    else:
        nm = _NATURAL_SWITCH_RE.match(rest)
        if nm:
            target = nm.group(1).lower()
            body = rest[nm.end():].strip()
            if not body:
                special_cmd = "switch_only"

    force_sync = False
    if special_cmd not in {"cancel", "cwd"}:
        sm = _SYNC_FLAG_RE.match(body)
        if sm:
            force_sync = True
            body = body[sm.end():].strip()

    if kept_attached and target != "gemini" and special_cmd not in {"cancel", "cwd", "switch_only"}:
        prefix = "\n".join(kept_attached)
        body = f"{prefix}\n\n{body}" if body else prefix

    return target, sandbox_override, body, special_cmd, force_sync


def extract_board_update(text: str) -> tuple[str, Optional[str]]:
    """Extract optional <board_update>...</board_update> from Codex output."""
    raw = text or ""
    m = _BOARD_UPDATE_RE.search(raw)
    if not m:
        return raw, None
    board_body = m.group(1).strip()
    cleaned = _BOARD_UPDATE_RE.sub("", raw).strip()
    if not board_body:
        return cleaned or raw, None
    return cleaned or raw, board_body[:12000]


def build_codex_developer_instructions(board_path: Path, archive_path: Path) -> str:
    """Stable peer-collaboration developer instructions passed once on thread/start."""
    return (
        "你正在 Google Antigravity Desktop 中与用户及 Gemini 开展平等、多轮的跨模型科研协作（不是单打独斗，也不是下级任务执行器）。\n"
        "记忆与协作约定：\n"
        "1. 各自维护独立原生记忆：你的多轮对话由 Codex 原生线程与原生自动压缩系统维护，Gemini 维护它自己的原生会话。平时不会自动全量搬运双方流水账，请专注回答用户当前问题。\n"
        f"2. 共享科研共识白板：{board_path}\n"
        "   - 记录双方共同关注的研究问题、符号约定、已验证结论（必须写明来源与证据）、待验证猜想/分歧。\n"
        "   - 严禁把未经验证的猜想写成已验证结论。\n"
        "   - 仅当本轮产生了真正的新已验证结论、重要符号/前提变更或关键分歧时，可在回答末尾附加一个可选块（平时无需输出，保持简炼在 500-1500 字内）：\n"
        "     <board_update>\n"
        "     （更新后的完整精炼白板 Markdown）\n"
        "     </board_update>\n"
        f"3. 完整原文档案：{archive_path}\n"
        "   - 双方完整发言均按稳定编号（G#1, G#2... 与 C#1, C#2...）无截断存档于此；如需精确核对 Gemini 某轮公式、推导或代码原文，可按需读取该文件，不必猜测。\n"
        "4. 直接由你（Codex）本人作答：\n"
        "   - 左侧已有原生 Gemini 对话，切换对话对象由 Antigravity 面板本身控制。\n"
        "   - 除非用户在当前这一条消息中明确写 `@gemini` 或明确要求你调用外部 Gemini，否则严禁自动调用外部 `research-chat` 等技能/脚本让其他 Gemini 代答，更不要粘性锁定为 Gemini 回复。\n"
    )


def _extract_user_request(content: str) -> str:
    m = _USER_REQ_RE.search(content or "")
    return m.group(1).strip() if m else (content or "").strip()


def harvest_new_gemini_turns(
    transcript_path: Optional[str],
    last_harvested_step: int,
    codex_user_hashes: set[str],
    current_user_text: str,
    next_gemini_seq: int,
    archive_path: Path,
) -> tuple[list[dict[str, Any]], int, int]:
    """Read new visible Gemini exchanges from transcript.jsonl and append unabridged to archive.jsonl.

    Returns (new_gemini_records, max_step_seen, updated_next_gemini_seq).
    """
    max_step = last_harvested_step
    if not transcript_path or not os.path.isfile(transcript_path):
        return [], max_step, next_gemini_seq

    current_hash = hashlib.sha256((current_user_text or "").strip().encode("utf-8")).hexdigest()[:16]
    raw_events: list[dict[str, Any]] = []

    try:
        with open(transcript_path, "r", encoding="utf-8", errors="replace") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    rec = json.loads(line)
                except ValueError:
                    continue
                step_idx = rec.get("step_index")
                if not isinstance(step_idx, int) or step_idx <= last_harvested_step:
                    continue
                if step_idx > max_step:
                    max_step = step_idx

                step_type = rec.get("type")
                content = rec.get("content") or ""
                if not isinstance(content, str) or not content.strip():
                    continue

                if step_type == "USER_INPUT":
                    user_text = _extract_user_request(content)
                    if not user_text:
                        continue
                    target, _, _, _, _ = parse_routing_input(user_text)
                    h = hashlib.sha256(user_text.strip().encode("utf-8")).hexdigest()[:16]
                    if target == "codex" or h in codex_user_hashes or h == current_hash:
                        continue
                    raw_events.append({"role": "user", "text": user_text, "step_index": step_idx})
                elif step_type == "PLANNER_RESPONSE":
                    cleaned = content.strip()
                    if cleaned:
                        raw_events.append({"role": "gemini", "text": cleaned, "step_index": step_idx})
    except OSError:
        return [], max_step, next_gemini_seq

    # Pair visible Gemini replies with their immediately preceding user prompt
    records: list[dict[str, Any]] = []
    pending_user: Optional[str] = None
    seq = next_gemini_seq
    for ev in raw_events:
        if ev["role"] == "user":
            pending_user = ev["text"]
        else:
            msg_id = f"G#{seq}"
            seq += 1
            rec = {
                "msg_id": msg_id,
                "role": "gemini",
                "user_text": pending_user or "",
                "reply_text": ev["text"],
                "step_index": ev["step_index"],
                "timestamp": time.time(),
            }
            records.append(rec)
            pending_user = None

    if records:
        append_archive_records(archive_path, records)

    return records, max_step, seq


def append_archive_records(archive_path: Path, records: list[dict[str, Any]]) -> None:
    if not records:
        return
    archive_path.parent.mkdir(parents=True, exist_ok=True)
    with open(archive_path, "a", encoding="utf-8") as f:
        for rec in records:
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")


def read_archive_records(archive_path: Path, *, role: Optional[str] = None, limit: int = 50) -> list[dict[str, Any]]:
    if not archive_path.is_file():
        return []
    out: list[dict[str, Any]] = []
    try:
        with open(archive_path, "r", encoding="utf-8", errors="replace") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    rec = json.loads(line)
                except ValueError:
                    continue
                if role and rec.get("role") != role:
                    continue
                out.append(rec)
    except OSError:
        return []
    return out[-limit:] if limit > 0 else out


def format_turn_excerpt(rec: dict[str, Any], max_chars: int, archive_path: Path) -> str:
    msg_id = rec.get("msg_id") or "?"
    speaker = "Gemini" if rec.get("role") == "gemini" else "Codex"
    u = (rec.get("user_text") or "").strip()
    r = (rec.get("reply_text") or "").strip()

    u_budget = min(len(u), max(300, max_chars // 4)) if max_chars > 0 else len(u)
    r_budget = max(500, max_chars - u_budget) if max_chars > 0 else len(r)

    u_clip = u[:u_budget] + ("..." if len(u) > u_budget else "")
    truncated = len(r) > r_budget
    r_clip = r[:r_budget] if truncated else r

    lines = [f"[{msg_id}]"]
    if u_clip:
        lines.append(f"用户：{u_clip}")
    lines.append(f"{speaker}：{r_clip}")
    if truncated:
        lines.append(f"（注：{msg_id} 原文共 {len(r)} 字，此处已按预算截断；如需核对完整公式/代码请读取档案 {archive_path} 中的 {msg_id}）")
    return "\n".join(lines)


def ensure_board_file(board_path: Path) -> str:
    board_path.parent.mkdir(parents=True, exist_ok=True)
    if not board_path.is_file():
        board_path.write_text(DEFAULT_BOARD_TEMPLATE, encoding="utf-8")
    return board_path.read_text(encoding="utf-8")


def write_board_file(board_path: Path, text: str) -> tuple[str, float]:
    board_path.parent.mkdir(parents=True, exist_ok=True)
    cleaned = (text or "").strip() or DEFAULT_BOARD_TEMPLATE.strip()
    cleaned = cleaned[:12000] + "\n"
    tmp = board_path.with_suffix(".tmp")
    tmp.write_text(cleaned, encoding="utf-8")
    tmp.replace(board_path)
    return cleaned, board_path.stat().st_mtime


def text_hash(text: str) -> str:
    return hashlib.sha256((text or "").encode("utf-8")).hexdigest()[:16]
