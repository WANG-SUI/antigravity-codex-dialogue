"""Cross-platform OpenAI Codex binary discovery and local defaults reader."""

from __future__ import annotations

import glob
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
try:
    import tomllib  # type: ignore[import-not-found]
except ModuleNotFoundError:  # Python < 3.11 fallback
    tomllib = None  # type: ignore[assignment]
from typing import Any


_WINDOWS_APPX_RE = re.compile(
    r"([A-Za-z]:[\\/]+Program Files[\\/]+WindowsApps[\\/]+OpenAI\.Codex_[^\\/\"']+)",
    re.IGNORECASE,
)
_VERSION_RE = re.compile(r"(\d+(?:\.\d+)+)")


def _parse_version_tuple(text: str) -> tuple[int, ...]:
    match = _VERSION_RE.search(text)
    if not match:
        return (0,)
    return tuple(int(part) for part in match.group(1).split("."))


def _query_appx_install_location() -> str | None:
    try:
        proc = subprocess.run(
            [
                "powershell",
                "-NoProfile",
                "-NonInteractive",
                "-Command",
                "(Get-AppxPackage OpenAI.Codex).InstallLocation",
            ],
            capture_output=True,
            text=True,
            timeout=5,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    if proc.returncode != 0:
        return None
    location = proc.stdout.strip()
    return location or None


def _extract_windowsapps_root_from_config(config_path: Path) -> str | None:
    if not config_path.is_file():
        return None
    try:
        raw = config_path.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return None
    match = _WINDOWS_APPX_RE.search(raw)
    if not match:
        return None
    return os.path.normpath(match.group(1))


def _probe_binary_version(path: str) -> tuple[int, ...]:
    """Return parsed semver tuple from `<codex> --version`, or (0,) on failure."""
    try:
        proc = subprocess.run(
            [path, "--version"],
            capture_output=True,
            text=True,
            timeout=2.5,
            check=False,
        )
        text = (proc.stdout or "") + " " + (proc.stderr or "")
        return _parse_version_tuple(text)
    except (OSError, subprocess.SubprocessError):
        return (0,)


def find_codex_exe(
    explicit_path: str | None = None,
    *,
    config_path: Path | None = None,
    appx_location_fn: Any = _query_appx_install_location,
) -> str:
    """Resolve the best (newest version) available local official OpenAI Codex binary."""
    # Explicit override always wins immediately without probing other installations.
    for override in (explicit_path, os.environ.get("CODEX_BIN", "").strip()):
        if override and os.path.isfile(override):
            return os.path.normpath(override)

    candidates: list[str] = []

    if sys.platform == "win32":
        cfg_file = config_path or (Path.home() / ".codex" / "config.toml")
        cfg_root = _extract_windowsapps_root_from_config(cfg_file)
        if cfg_root:
            candidates.append(str(Path(cfg_root) / "app" / "resources" / "codex.exe"))

        appx_root = appx_location_fn()
        if appx_root:
            candidates.append(str(Path(appx_root) / "app" / "resources" / "codex.exe"))

        glob_hits = glob.glob(r"C:\Program Files\WindowsApps\OpenAI.Codex_*\app\resources\codex.exe")
        candidates.extend(sorted(glob_hits, key=_parse_version_tuple, reverse=True))
        candidates.append(str(Path.home() / ".codex" / ".sandbox-bin" / "codex.exe"))

    which_bin = shutil.which("codex")
    if which_bin:
        candidates.append(which_bin)
    if sys.platform == "darwin":
        candidates.extend((
            "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex",
            "/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex",
            "/Applications/Codex.app/Contents/Resources/codex",
            "/opt/homebrew/bin/codex",
            "/usr/local/bin/codex",
        ))
        daemon_hits = glob.glob(str(Path.home() / ".codex" / "packages" / "*" / "releases" / "*" / "bin" / "codex"))
        candidates.extend(sorted(daemon_hits, key=_parse_version_tuple, reverse=True))
    elif sys.platform.startswith("linux"):
        candidates.extend((str(Path.home() / ".local" / "bin" / "codex"), "/usr/local/bin/codex"))

    existing: list[str] = []
    seen_real: set[str] = set()
    for candidate in candidates:
        if not candidate or not os.path.isfile(candidate):
            continue
        norm = os.path.normpath(candidate)
        real = os.path.realpath(norm)
        if real in seen_real:
            continue
        seen_real.add(real)
        existing.append(norm)

    if not existing:
        raise FileNotFoundError(
            "Unable to locate Codex. Set CODEX_BIN or install OpenAI Codex."
        )
    if len(existing) == 1:
        return existing[0]

    # Prefer the newest installed official Codex CLI version (e.g. when ChatGPT/Codex Desktop
    # updates ahead of a standalone `~/.local/bin/codex` binary), preserving order on ties.
    best_path = existing[0]
    best_ver = _probe_binary_version(best_path)
    for path in existing[1:]:
        ver = _probe_binary_version(path)
        if ver > best_ver:
            best_ver = ver
            best_path = path
    return best_path


def read_codex_defaults(codex_home: Path | None = None) -> dict[str, Any]:
    """Read default model, reasoning effort, and cached model metadata from ~/.codex."""
    base = codex_home or (Path.home() / ".codex")
    config_path = base / "config.toml"
    cache_path = base / "models_cache.json"

    defaults: dict[str, Any] = {
        "default_model": None,
        "default_reasoning_effort": None,
        "service_tier": None,
        "cached_models": {},
    }

    if config_path.is_file():
        try:
            raw_toml = config_path.read_text(encoding="utf-8")
            if tomllib is not None:
                parsed = tomllib.loads(raw_toml)
                defaults["default_model"] = parsed.get("model")
                defaults["default_reasoning_effort"] = parsed.get("model_reasoning_effort")
                defaults["service_tier"] = parsed.get("service_tier")
            else:
                for key, target in (
                    ("model", "default_model"),
                    ("model_reasoning_effort", "default_reasoning_effort"),
                    ("service_tier", "service_tier"),
                ):
                    m = re.search(rf'^\s*{key}\s*=\s*"([^"]+)"', raw_toml, re.MULTILINE)
                    if m:
                        defaults[target] = m.group(1)
        except Exception:
            pass

    if cache_path.is_file():
        try:
            cache_data = json.loads(cache_path.read_text(encoding="utf-8"))
            for item in cache_data.get("models", []):
                slug = item.get("slug")
                if not slug:
                    continue
                defaults["cached_models"][slug] = {
                    "slug": slug,
                    "display_name": item.get("display_name") or slug,
                    "description": item.get("description") or "",
                    "default_reasoning_level": item.get("default_reasoning_level"),
                    "supported_reasoning_levels": [
                        lvl.get("effort")
                        for lvl in (item.get("supported_reasoning_levels") or [])
                        if lvl.get("effort")
                    ],
                    "visibility": item.get("visibility", "list"),
                    "priority": item.get("priority", 999),
                }
        except (OSError, ValueError):
            pass

    return defaults
