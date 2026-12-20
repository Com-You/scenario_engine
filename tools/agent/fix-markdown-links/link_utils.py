#!/usr/bin/env python3
"""Markdown relative-link scan / classify / deterministic fix (hardened port).

Safety properties:
  - Only prose outside fenced code blocks (``` / ~~~) is scanned or rewritten.
  - Rewrites replace one verified link span at a time (safe_replace), never a
    whole-file string replace.
  - UTF-8 BOM and the original CRLF/LF line endings are preserved on write
    (bytes are read and written without newline translation).
  - apply is dry-run by default; --write is explicit.

Config: config.json next to this file, or --config / --repo-root / --scan-root.
Project-specific rewrite maps live only in config (not hard-coded).
Requires: Python 3.10+
"""

from __future__ import annotations

import json
import re
from collections import defaultdict
from dataclasses import dataclass
from enum import Enum
from pathlib import Path, PurePosixPath

LINK_RE = re.compile(r"\]\(([^)\n]+)\)")
FENCE_OPEN_RE = re.compile(r"^ {0,3}(`{3,}|~{3,})(.*)$")
DEFAULT_SKIP_PARTS = {".git", "node_modules", ".venv", "__pycache__", ".tox", "dist", "build"}
MARKDOWN_SUFFIXES = {".md", ".mdc"}
UTF8_BOM = b"\xef\xbb\xbf"


def configure_stdout_utf8() -> None:
    import sys
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except (OSError, ValueError):
            pass


def load_config(path: Path | None) -> dict:
    if path is None:
        cand = Path(__file__).resolve().parent / "config.json"
        path = cand if cand.exists() else None
    if path is None:
        return {
            "repo_root": ".",
            "scan_roots": ["docs"],
            "skip_parts": sorted(DEFAULT_SKIP_PARTS),
            "path_rewrites": {},
            "basename_rewrites": {},
        }
    # utf-8-sig tolerates a BOM written by Windows editors / PowerShell 5.1.
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(data, dict):
        raise ValueError(f"config must be a JSON object: {path}")
    data.setdefault("skip_parts", sorted(DEFAULT_SKIP_PARTS))
    data.setdefault("path_rewrites", {})
    data.setdefault("basename_rewrites", {})
    data.setdefault("scan_roots", ["docs"])
    return data


class LinkCategory(str, Enum):
    PATH_REWRITE = "P_path_rewrite"
    BASENAME_REWRITE = "P_basename_rewrite"
    OTHER = "P_other"
    MANUAL = "P_manual"


@dataclass(frozen=True)
class ProseLink:
    """A markdown link found outside fenced code blocks."""
    target: str
    line: int
    start: int  # offset of the target text (after '](' and before ')')
    end: int


@dataclass(frozen=True)
class LinkOccurrence:
    """A broken relative link tied to one exact span in one source file."""
    source: str
    target: str
    line: int
    start: int
    end: int


@dataclass(frozen=True)
class BrokenLink:
    source: str
    target: str
    line: int
    start: int
    end: int
    category: LinkCategory
    rule_id: str
    suggested_target: str | None
    auto_fixable: bool


@dataclass(frozen=True)
class FixResult:
    source: str
    rule_id: str
    old_target: str
    new_target: str
    line: int
    start: int
    end: int


# ---------------------------------------------------------------------------
# Text I/O: preserve BOM and line endings exactly
# ---------------------------------------------------------------------------

def read_markdown(path: Path) -> tuple[str, bool]:
    """Read UTF-8 markdown without newline translation.

    Returns (content, had_bom). content excludes the BOM; had_bom remembers it
    so write_markdown can restore the exact same byte prefix.
    """
    data = path.read_bytes()
    had_bom = data.startswith(UTF8_BOM)
    if had_bom:
        data = data[len(UTF8_BOM):]
    return data.decode("utf-8"), had_bom


def write_markdown(path: Path, content: str, had_bom: bool) -> None:
    """Write UTF-8 markdown without touching line endings or BOM state."""
    data = content.encode("utf-8")
    if had_bom:
        data = UTF8_BOM + data
    path.write_bytes(data)


# ---------------------------------------------------------------------------
# Prose detection (fenced code blocks are excluded)
# ---------------------------------------------------------------------------

def _iter_lines(text: str):
    """Yield (offset, line_including_newline) splitting on '\\n' only."""
    start = 0
    length = len(text)
    while start < length:
        nl = text.find("\n", start)
        if nl == -1:
            yield start, text[start:]
            return
        yield start, text[start:nl + 1]
        start = nl + 1


def prose_spans(text: str) -> list[tuple[int, int]]:
    """Character spans of prose: everything outside fenced code blocks.

    Fences follow the CommonMark shape: up to 3 leading spaces, then at least
    three backticks or tildes. A block ends at a fence of the same character
    with at least the opening length and nothing but whitespace after it.
    An unclosed fence runs to EOF.
    """
    spans: list[tuple[int, int]] = []
    fence_char = ""
    fence_len = 0
    for start, line in _iter_lines(text):
        body = line.rstrip("\r\n")
        if fence_char:
            close_re = r"^ {0,3}" + re.escape(fence_char) + "{" + str(fence_len) + r",}\s*$"
            if re.match(close_re, body):
                fence_char = ""
                fence_len = 0
            continue
        m = FENCE_OPEN_RE.match(body)
        if m:
            fence_char = m.group(1)[0]
            fence_len = len(m.group(1))
            continue
        spans.append((start, start + len(line)))
    return spans


def _in_spans(pos: int, spans: list[tuple[int, int]], cursor: int) -> tuple[bool, int]:
    while cursor < len(spans) and spans[cursor][1] <= pos:
        cursor += 1
    if cursor < len(spans) and spans[cursor][0] <= pos < spans[cursor][1]:
        return True, cursor
    return False, cursor


def iter_prose_links(text: str):
    """Yield ProseLink for each '](target)' occurrence outside code fences."""
    spans = prose_spans(text)
    span_cursor = 0
    line_no = 1
    line_scan_pos = 0
    for m in LINK_RE.finditer(text):
        line_no += text.count("\n", line_scan_pos, m.start(1))
        line_scan_pos = m.start(1)
        raw = m.group(1)
        lead = len(raw) - len(raw.lstrip())
        trail = len(raw) - len(raw.rstrip())
        start = m.start(1) + lead
        end = m.end(1) - trail
        if end <= start:
            continue
        in_prose, span_cursor = _in_spans(start, spans, span_cursor)
        if not in_prose:
            continue
        yield ProseLink(target=raw.strip(), line=line_no, start=start, end=end)


# ---------------------------------------------------------------------------
# Files and targets
# ---------------------------------------------------------------------------

def iter_md_files(repo_root: Path, scan_roots: list[str], skip_parts: set[str]) -> list[Path]:
    repo_root = repo_root.resolve()
    files: list[Path] = []
    for rel in scan_roots:
        root = (repo_root / rel).resolve() if rel not in (".", "") else repo_root
        try:
            root.relative_to(repo_root)
        except ValueError:
            # Scan roots outside the repository are ignored: their links could
            # never be resolved relative to repo_root anyway.
            continue
        if root.is_file():
            files.append(root)
            continue
        if not root.exists():
            continue
        for path in root.rglob("*"):
            if not path.is_file():
                continue
            # Judge skip parts relative to the repo root so that a repo living
            # under e.g. ...\build\... is not skipped wholesale.
            rel_parts = path.relative_to(repo_root).parts
            if any(part in skip_parts for part in rel_parts):
                continue
            if path.suffix.lower() in MARKDOWN_SUFFIXES:
                files.append(path)
    return sorted(set(files))


def is_skipped_target(target: str) -> bool:
    return target.startswith(("http://", "https://", "mailto:", "#", "<"))


def resolve_target(repo_root: Path, md_path: Path, target: str) -> Path | None:
    path_part = target.split("#", 1)[0].strip()
    if not path_part:
        return None
    resolved = (md_path.parent / path_part).resolve()
    try:
        resolved.relative_to(repo_root.resolve())
    except ValueError:
        return None
    return resolved


def target_exists(repo_root: Path, md_path: Path, target: str) -> bool:
    resolved = resolve_target(repo_root, md_path, target)
    return resolved is not None and resolved.exists()


# ---------------------------------------------------------------------------
# Scan
# ---------------------------------------------------------------------------

def scan_broken_links(
    repo_root: Path,
    scan_roots: list[str],
    skip_parts: set[str],
    path_filter: str | None = None,
) -> list[LinkOccurrence]:
    repo_root = repo_root.resolve()
    occurrences: list[LinkOccurrence] = []
    for md in iter_md_files(repo_root, scan_roots, skip_parts):
        rel = md.relative_to(repo_root).as_posix()
        if path_filter and path_filter not in rel:
            continue
        text, _ = read_markdown(md)
        for link in iter_prose_links(text):
            if is_skipped_target(link.target):
                continue
            if target_exists(repo_root, md, link.target):
                continue
            occurrences.append(
                LinkOccurrence(
                    source=rel,
                    target=link.target,
                    line=link.line,
                    start=link.start,
                    end=link.end,
                )
            )
    return occurrences


# ---------------------------------------------------------------------------
# Classify
# ---------------------------------------------------------------------------

def _normalize_posix(path_str: str) -> str:
    s = path_str.replace("\\", "/")
    trail = s.endswith("/")
    if s in ("", "/"):
        return s
    out = str(PurePosixPath(s))
    if trail and not out.endswith("/"):
        out += "/"
    return out


def suggest_fix(
    source_rel: str,
    target: str,
    path_rewrites: dict[str, str],
    basename_rewrites: dict[str, str],
) -> tuple[LinkCategory, str, str | None, bool]:
    path_part = target.split("#", 1)[0]
    frag = ""
    if "#" in target:
        frag = "#" + target.split("#", 1)[1]
    norm = _normalize_posix(path_part)

    for old, new in path_rewrites.items():
        old_n = _normalize_posix(old)
        new_n = _normalize_posix(new)
        if norm == old_n or norm.endswith("/" + old_n):
            # replace trailing match
            if norm == old_n:
                return LinkCategory.PATH_REWRITE, "path_rewrite", new_n + frag, True
            return LinkCategory.PATH_REWRITE, "path_rewrite", norm[: -len(old_n)] + new_n + frag, True
        # prefix directory rewrite: old/ -> new/
        if old_n.endswith("/") and norm.startswith(old_n):
            return LinkCategory.PATH_REWRITE, "path_rewrite", new_n + norm[len(old_n):] + frag, True
        # directory prefix without relying only on trailing slash after normalize
        if new_n.endswith("/") and (norm == old_n.rstrip("/") or norm.startswith(old_n.rstrip("/") + "/")):
            prefix = old_n.rstrip("/")
            rest = norm[len(prefix):].lstrip("/")
            return LinkCategory.PATH_REWRITE, "path_rewrite", new_n + rest + frag, True

    base = PurePosixPath(norm).name
    if base in basename_rewrites:
        parent = str(PurePosixPath(norm).parent)
        new_base = basename_rewrites[base]
        if parent in (".", ""):
            suggested = new_base + frag
        else:
            suggested = parent + "/" + new_base + frag
        return LinkCategory.BASENAME_REWRITE, "basename_rewrite", suggested, True

    return LinkCategory.MANUAL, "manual", None, False


def classify_broken_links(
    broken: list[LinkOccurrence],
    path_rewrites: dict[str, str],
    basename_rewrites: dict[str, str],
) -> list[BrokenLink]:
    items: list[BrokenLink] = []
    for occ in broken:
        cat, rule, suggested, auto = suggest_fix(
            occ.source, occ.target, path_rewrites, basename_rewrites
        )
        items.append(
            BrokenLink(
                source=occ.source,
                target=occ.target,
                line=occ.line,
                start=occ.start,
                end=occ.end,
                category=cat,
                rule_id=rule,
                suggested_target=suggested,
                auto_fixable=auto,
            )
        )
    return items


# ---------------------------------------------------------------------------
# Apply
# ---------------------------------------------------------------------------

def safe_replace(content: str, start: int, end: int, old_target: str, new_target: str) -> tuple[str, bool]:
    """Replace exactly one verified span. Never a blind whole-file replace."""
    if not (0 <= start <= end <= len(content)):
        return content, False
    if content[start:end] != old_target:
        return content, False
    return content[:start] + new_target + content[end:], True


def collect_deterministic_fixes(
    repo_root: Path,
    scan_roots: list[str],
    skip_parts: set[str],
    path_rewrites: dict[str, str],
    basename_rewrites: dict[str, str],
    path_filter: str | None = None,
) -> list[FixResult]:
    broken = scan_broken_links(repo_root, scan_roots, skip_parts, path_filter)
    items = classify_broken_links(broken, path_rewrites, basename_rewrites)
    fixes: list[FixResult] = []
    for item in items:
        if item.auto_fixable and item.suggested_target:
            fixes.append(
                FixResult(
                    source=item.source,
                    rule_id=item.rule_id,
                    old_target=item.target,
                    new_target=item.suggested_target,
                    line=item.line,
                    start=item.start,
                    end=item.end,
                )
            )
    return fixes


def apply_deterministic_fixes(repo_root: Path, fixes: list[FixResult], write: bool) -> dict[str, int]:
    """Apply fixes per file. Returns {source: replacement_count}.

    In dry-run mode (write=False) nothing is written but the would-be
    replacement count is still reported.
    """
    by_source: dict[str, list[FixResult]] = defaultdict(list)
    for f in fixes:
        by_source[f.source].append(f)

    repo_root = repo_root.resolve()
    applied: dict[str, int] = {}
    for src in sorted(by_source):
        path = repo_root / src
        content, had_bom = read_markdown(path)
        # Right-most first keeps earlier offsets valid; dedupe identical edits.
        ordered = sorted(by_source[src], key=lambda f: (f.start, f.end), reverse=True)
        seen: set[tuple[int, int, str, str]] = set()
        total = 0
        for f in ordered:
            key = (f.start, f.end, f.old_target, f.new_target)
            if key in seen:
                continue
            seen.add(key)
            content, ok = safe_replace(content, f.start, f.end, f.old_target, f.new_target)
            if ok:
                total += 1
        if total:
            if write:
                write_markdown(path, content, had_bom)
            applied[src] = total
    return applied
