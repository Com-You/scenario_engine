#!/usr/bin/env python3
"""sg_tool.py: ast-grep agent wrapper (single-file, stdlib only).

Subcommands: search / rule / dump / test / gate.
Spec: ast-grep.md v1.1 (sections 5-7, appendices B-1/B-2/B-3).
Tasks 002 (base: constants/io/hints/cli), 003 (runner), 004 (commands/format).
Usage telemetry: one metadata-only JSON line per run (default ON,
user-local; SG_TOOL_LOG to override, =off to disable).
"""
from __future__ import annotations

import argparse
import datetime
import json
import locale
import os
import re
import subprocess
import sys
import tempfile
import textwrap
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Mapping, Protocol, Sequence

# ---------------------------------------------------------------------------
# constants
# ---------------------------------------------------------------------------

MAX_SNIPPET_LINES = 15
MAX_RESULTS = 20
SUMMARY_THRESHOLD = 50
MAX_TOTAL_CHARS = 4500
HARD_SCAN_LIMIT = 1000
TEST_EXPLAIN_MAX_LINES = 40

EXIT_OK = 0
EXIT_NEGATIVE = 1
EXIT_USAGE = 2
EXIT_ENV = 3
EXIT_TIMEOUT = 4
EXIT_INTERNAL = 5


def _env_int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, default))
    except (TypeError, ValueError):
        return default


def get_max_chars() -> int:
    return _env_int("SG_TOOL_MAX_CHARS", MAX_TOTAL_CHARS)


def get_lang() -> str:
    return os.environ.get("SG_TOOL_LANG", "en")


def _usage_log_path() -> Path | None:
    """Resolve the usage-log path (default ON, user-local).

    SG_TOOL_LOG unset -> user-local default (no project writes).
    SG_TOOL_LOG=off/0/no/empty -> disabled. Otherwise that path.
    """
    if "SG_TOOL_LOG" not in os.environ:
        base = os.environ.get("LOCALAPPDATA") or str(
            Path.home() / ".local" / "share")
        return Path(base) / "ast-grep-skill" / "usage.jsonl"
    val = os.environ["SG_TOOL_LOG"].strip()
    if val.lower() in ("", "off", "0", "no", "false", "disable", "disabled"):
        return None
    return Path(val).expanduser()


def _append_usage(record: dict) -> None:
    """Append one usage record. Logging must never break the command."""
    try:
        path = _usage_log_path()
        if path is None:
            return
        path.parent.mkdir(parents=True, exist_ok=True)
        with open(path, "a", encoding="utf-8") as f:
            f.write(json.dumps(record, ensure_ascii=False) + "\n")
    except Exception:
        pass


MESSAGES = {
    "en": {
        "H-REGEX": ("Hint: pattern contains regex-like token(s): {tokens}. "
                    "ast-grep patterns are code, not regex. "
                    "Use $VAR for one node and $$$ARGS for many nodes."),
        "H-INCOMPLETE": ("Hint: pattern looks incomplete ({reason}). "
                         "A pattern must be a complete code fragment, "
                         "e.g. 'def $F($$$A): $$$BODY'."),
        "H-STOPBY": ("Hint: '{keys}' only checks direct neighbors by default. "
                     "Add 'stopBy: end' under it to search the whole subtree."),
        "H-COLON": ("Hint: a plain YAML 'pattern:' containing ': ' is parsed "
                    "as a mapping. Use 'pattern: |' with indented code, or quote it."),
        "H-SYNTAX": ("Tip: if node kinds are unclear, run 'dump' on 1-2 lines "
                     "of the target code (use --format pattern when the text "
                     "contains $VAR)."),
        "H-ID": "Note: rule 'id' was missing; '{default_id}' was supplied.",
        "H-UNESCAPE": ("Note: literal \\n in the inline argument was interpreted "
                       "as a newline. Use --yaml-file / --code-file to pass exact text."),
        "H-METAVAR-DUMP": ("Note: in sexp/ast/cst output, $VAR may show up as ERROR "
                           "nodes. Use --format pattern to see how ast-grep reads "
                           "the pattern."),
    },
    "ja": {
        "H-REGEX": ("ヒント: パターンに正規表現らしいトークンがあります: {tokens}。"
                    "ast-grep のパターンはコードであり正規表現ではありません。"
                    "1ノードは $VAR、複数は $$$ARGS を使います。"),
        "H-INCOMPLETE": ("ヒント: パターンが不完全に見えます({reason})。"
                         "パターンは完結したコード片にします(例 'def $F($$$A): $$$BODY')。"),
        "H-STOPBY": ("ヒント: '{keys}' は既定で直接の隣接のみを見ます。"
                     "配下全体を探す場合は下に 'stopBy: end' を付けます。"),
        "H-COLON": ("ヒント: 素の 'pattern:' に ': ' を含めるとマッピングとして解釈されます。"
                    "'pattern: |' とインデントしたコードを使うか引用符で囲みます。"),
        "H-SYNTAX": ("助言: kind が不明な場合は対象コード1〜2行に 'dump' を使います"
                     "（$VAR を含む場合は --format pattern を指定）。"),
        "H-ID": "注意: ルールの 'id' が無いため '{default_id}' を補いました。",
        "H-UNESCAPE": ("注意: インライン引数のリテラル \\n を改行として解釈しました。"
                       "正確なテキストは --yaml-file / --code-file で渡します。"),
        "H-METAVAR-DUMP": ("注意: sexp/ast/cst 出力では $VAR が ERROR ノードに見えることがあります。"
                           "パターンの解釈は --format pattern で確認します。"),
    },
}


def msg(key: str, **kwargs: str) -> str:
    table = MESSAGES.get(get_lang(), MESSAGES["en"])
    template = table.get(key, MESSAGES["en"].get(key, key))
    try:
        return template.format(**kwargs)
    except (KeyError, IndexError):
        return template


# ---------------------------------------------------------------------------
# io (appendix B-2)
# ---------------------------------------------------------------------------

def configure_stdio() -> None:
    """Fix stdio to UTF-8 / LF."""
    out_enc = os.environ.get("SG_TOOL_ENCODING", "utf-8")
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding=out_enc, errors="replace", newline="\n")
    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8", errors="replace")


def read_text_auto(path: Path) -> str:
    """Read an input file with encoding auto-detection."""
    raw = path.read_bytes()
    if raw.startswith(b"\xef\xbb\xbf"):
        return raw[3:].decode("utf-8", errors="replace")
    if raw.startswith((b"\xff\xfe", b"\xfe\xff")):
        return raw.decode("utf-16", errors="replace")
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        pass
    for enc in dict.fromkeys((locale.getpreferredencoding(False), "cp932")):
        if enc.lower().replace("-", "") == "utf8":
            continue
        try:
            return raw.decode(enc)
        except (UnicodeDecodeError, LookupError):
            continue
    return raw.decode("utf-8", errors="replace")


_YAML_TOP_KEYS = re.compile(
    r"\\n(?:id|language|rule|severity|message|constraints|transform|fix|utils|note)\s*:"
)


def unescape_yaml_if_needed(text: str) -> tuple[str, bool]:
    """Restore one-line YAML whose real newlines became literal `\\n`."""
    if "\n" in text or not _YAML_TOP_KEYS.search(text):
        return text, False
    fixed = text.replace("\\r\\n", "\n").replace("\\n", "\n").replace("\\t", "  ")
    return fixed, True


def unescape_outside_quotes(text: str) -> tuple[str, bool]:
    """Convert literal `\\n` / `\\t` outside quotes into real chars."""
    if "\n" in text or "\\n" not in text:
        return text, False
    out: list[str] = []
    quote, i, changed = "", 0, False
    while i < len(text):
        ch = text[i]
        if quote:
            out.append(ch)
            if ch == "\\" and i + 1 < len(text):
                out.append(text[i + 1])
                i += 2
                continue
            if ch == quote:
                quote = ""
        elif ch in "\"'":
            quote = ch
            out.append(ch)
        elif ch == "\\" and text[i + 1:i + 2] in ("n", "t"):
            out.append("\n" if text[i + 1] == "n" else "\t")
            i += 2
            changed = True
            continue
        else:
            out.append(ch)
        i += 1
    return "".join(out), changed


def normalize_newlines(text: str) -> str:
    """Unify CRLF / CR into LF."""
    return text.replace("\r\n", "\n").replace("\r", "\n")


_CMD_UNSAFE = set('"%^&|<>\r\n')


def is_cmd_safe(text: str) -> bool:
    """Whether the text is safe to pass via `.cmd` / `.bat` shim."""
    return not any(ch in _CMD_UNSAFE for ch in text)


def _resolve_with_existing_ancestor(target: Path) -> Path:
    """Resolve realpath up to the longest existing ancestor (D-22)."""
    missing_parts: list[str] = []
    curr = target
    while not curr.exists() and curr != curr.parent:
        missing_parts.append(curr.name)
        curr = curr.parent
    resolved_base = Path(os.path.realpath(curr))
    for part in reversed(missing_parts):
        resolved_base = resolved_base / part
    return Path(os.path.normpath(resolved_base))


def confine_path(candidate: str, root: Path) -> Path:
    """Resolve a path and confine it under `root` (case/drive/junction aware)."""
    raw_target = Path(os.path.abspath(root / candidate))
    resolved = _resolve_with_existing_ancestor(raw_target)
    root_real = Path(os.path.realpath(root))
    a, b = os.path.normcase(str(resolved)), os.path.normcase(str(root_real))
    try:
        inside = os.path.commonpath([a, b]) == b
    except ValueError:  # different drive
        inside = False
    if not inside:
        raise PathOutsideRootError(f"path is outside the allowed root: {candidate}")
    return resolved


_ID_LINE = re.compile(r"^id\s*:", re.M)
_DOC_SEP = re.compile(r"(?m)^---\s*$")


def ensure_rule_id(yaml_text: str, default_id: str = "sg-adhoc") -> tuple[str, bool]:
    """Fill missing rule `id` per YAML document (D-20)."""
    docs = _DOC_SEP.split(yaml_text)
    has_leading_sep = bool(re.match(r"^\s*---\s*(?:\n|$)", yaml_text))
    changed = False
    out_docs: list[str] = []

    for idx, doc in enumerate(docs):
        if not doc.strip():
            out_docs.append(doc)
            continue
        if _ID_LINE.search(doc):
            out_docs.append(doc)
            continue
        changed = True
        rule_id = default_id if idx <= 1 and len(docs) <= 2 else f"{default_id}-{idx}"
        lines = doc.splitlines()
        insert_pos = 0
        for i, line in enumerate(lines):
            stripped = line.strip()
            if not stripped or stripped.startswith("#"):
                insert_pos = i + 1
            else:
                break
        lines.insert(insert_pos, f"id: {rule_id}")
        out_docs.append("\n".join(lines))

    if not changed:
        return yaml_text, False

    if len(out_docs) == 1:
        return out_docs[0], True
    reconstructed: list[str] = []
    for i, d in enumerate(out_docs):
        if i == 0 and not d.strip() and has_leading_sep:
            continue
        if i > 0 or has_leading_sep:
            reconstructed.append("---")
        reconstructed.append(d.strip("\n"))
    return "\n".join(reconstructed) + "\n", True


# ---------------------------------------------------------------------------
# hints (appendix B-1)
# ---------------------------------------------------------------------------

_META = re.compile(r"\${1,3}[A-Z_][A-Z0-9_]*|\$\$\$")
_IMPORT_LIKE = re.compile(r"\s*(?:import|use|using|from)\b")
_REGEX_TOKENS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("quantified-any", re.compile(r"\.[*+]")),
    ("class-escape", re.compile(r"\\[dDwWsSbB]")),
    ("char-range", re.compile(r"\[\^?(?:[a-z]-[a-z]|[A-Z]-[A-Z]|[0-9]-[0-9])+\]")),
    ("anchor-start", re.compile(r"(?:^|[(|])\^")),
    ("anchor-end", re.compile(r"[^\s$]\$\s*$")),
    ("group-flag", re.compile(r"\(\?[:=!<imsx]")),
)


def detect_regex_like(pattern: str) -> list[str]:
    """Extract regex-like tokens from a pattern (metavars removed first)."""
    text = _META.sub("M", pattern)
    skip_star = bool(_IMPORT_LIKE.match(text))
    hits: list[str] = []
    for name, rx in _REGEX_TOKENS:
        if name == "quantified-any" and skip_star:
            continue
        if (m := rx.search(text)):
            hits.append(m.group(0))
    return hits


_PY_BLOCK_HEAD = re.compile(
    r"^\s*(?:async\s+)?(?:def|class|if|elif|else|for|while|with|try|except|finally)\b.*:\s*$",
    re.S,
)
_STRING_LITERAL = re.compile(r"\"(?:\\.|[^\"\\])*\"|'(?:\\.|[^'\\])*'")


def incomplete_pattern(lang: str, pattern: str) -> str | None:
    """Detect signs of a non-complete code fragment pattern."""
    if lang == "python" and _PY_BLOCK_HEAD.match(pattern):
        return "py-block-without-body"
    closers = {"(": ")", "[": "]", "{": "}"}
    stack: list[str] = []
    for ch in _STRING_LITERAL.sub("", pattern):
        if ch in closers:
            stack.append(closers[ch])
        elif ch in closers.values():
            if not stack or stack.pop() != ch:
                return "unbalanced"
    return "unbalanced" if stack else None


_REL_LINE = re.compile(r"^(\s*)(?:-\s+)?(inside|has)\s*:\s*(.*)$")


def relational_missing_stopby(yaml_text: str) -> list[str]:
    """Return `inside` / `has` keys missing `stopBy` (no YAML lib needed)."""
    lines, missing = yaml_text.splitlines(), []
    for i, line in enumerate(lines):
        m = _REL_LINE.match(line)
        if not m:
            continue
        indent, key, rest = len(m.group(1)), m.group(2), m.group(3).strip()
        if rest.startswith("{"):
            block = [rest]
        else:
            block = []
            for nxt in lines[i + 1:]:
                if not nxt.strip():
                    continue
                if len(nxt) - len(nxt.lstrip()) <= indent:
                    break
                block.append(nxt)
        joined = "\n".join(block)
        if "stopBy" in joined or re.search(r"\bfield\s*:", joined):
            continue
        missing.append(key)
    return missing


_COLON_PATTERN = re.compile(r"^\s*(?:-\s+)?pattern:\s+(?![|>\"'{\[])\S.*:(?:\s|$)", re.M)


def yaml_colon_in_plain_pattern(yaml_text: str) -> bool:
    """Whether a plain-scalar `pattern:` contains `": "`."""
    return bool(_COLON_PATTERN.search(yaml_text))


_PATTERN_KEY = re.compile(r"^(\s*)(?:-\s+)?pattern\s*:\s*(.*)$")


def extract_yaml_patterns(yaml_text: str) -> list[str]:
    """Extract only `pattern:` values from rule YAML (keeps indent, D-21)."""
    lines, out = yaml_text.splitlines(), []
    for i, line in enumerate(lines):
        m = _PATTERN_KEY.match(line)
        if not m:
            continue
        indent, rest = len(m.group(1)), m.group(2).strip()
        if rest[:1] in ("|", ">"):
            raw_block: list[str] = []
            for nxt in lines[i + 1:]:
                if nxt.strip() and len(nxt) - len(nxt.lstrip()) <= indent:
                    break
                raw_block.append(nxt)
            dedented = textwrap.dedent("\n".join(raw_block)).strip()
            if dedented:
                out.append(dedented)
        elif rest and not rest.startswith("{"):
            out.append(rest.strip("\"'"))
    return out


# ---------------------------------------------------------------------------
# runner (appendix B-3)
# ---------------------------------------------------------------------------

_CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)


def _kill_process_tree(proc: "subprocess.Popen[str]") -> None:
    """Kill the whole process tree (D-19: .cmd shim grandchildren on Windows)."""
    if proc.poll() is not None:
        return
    if sys.platform == "win32":
        subprocess.run(
            ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=_CREATE_NO_WINDOW,
            check=False,
        )
    else:
        try:
            proc.kill()
        except OSError:
            pass


@dataclass
class RunResult:
    """Result of a `--json=stream` run."""

    matches: list[dict] = field(default_factory=list)
    truncated: bool = False
    timed_out: bool = False
    returncode: int | None = None
    stderr: str = ""
    bad_lines: int = 0


class Runner(Protocol):
    """Abstraction of ast-grep execution (fake it in tests)."""

    def stream(self, argv: Sequence[str], *, timeout: float, hard_limit: int,
               stdin_text: str | None = None) -> RunResult: ...
    def capture(self, argv: Sequence[str], *, timeout: float) -> tuple[str, str, int]: ...


class SubprocessRunner:
    """`subprocess` implementation. Always argv-list, never with shell."""

    def stream(self, argv: Sequence[str], *, timeout: float, hard_limit: int,
               stdin_text: str | None = None) -> RunResult:
        """Read JSON Lines incrementally; stop the tree on limit/timeout."""
        res = RunResult()
        err = tempfile.TemporaryFile()
        proc = subprocess.Popen(
            list(argv),
            stdin=subprocess.PIPE if stdin_text is not None else subprocess.DEVNULL,
            stdout=subprocess.PIPE, stderr=err,
            text=True, encoding="utf-8", errors="replace",
            creationflags=_CREATE_NO_WINDOW,
        )

        def _expire() -> None:
            res.timed_out = True
            _kill_process_tree(proc)

        timer = threading.Timer(timeout, _expire)
        timer.start()
        try:
            if stdin_text is not None:
                assert proc.stdin is not None
                try:
                    proc.stdin.write(stdin_text)
                except BrokenPipeError:
                    pass
                finally:
                    proc.stdin.close()
            assert proc.stdout is not None
            for line in proc.stdout:
                line = line.strip()
                if not line:
                    continue
                try:
                    res.matches.append(json.loads(line))
                except json.JSONDecodeError:
                    res.bad_lines += 1
                    continue
                if len(res.matches) >= hard_limit:
                    res.truncated = True
                    _kill_process_tree(proc)
                    break
        finally:
            timer.cancel()
            if proc.stdout is not None:
                try:
                    proc.stdout.close()
                except OSError:
                    pass
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                _kill_process_tree(proc)
                proc.wait()
            res.returncode = proc.returncode
            err.seek(0)
            res.stderr = err.read().decode("utf-8", errors="replace")
            err.close()
        return res

    def capture(self, argv: Sequence[str], *, timeout: float) -> tuple[str, str, int]:
        """Capture full output (`dump` / `--version`)."""
        p = subprocess.run(
            list(argv), stdin=subprocess.DEVNULL, capture_output=True,
            text=True, encoding="utf-8", errors="replace",
            timeout=timeout, creationflags=_CREATE_NO_WINDOW,
        )
        return p.stdout, p.stderr, p.returncode


@dataclass(frozen=True)
class BinaryInfo:
    """Resolved ast-grep binary."""

    path: str
    version: str
    is_shim: bool  # .cmd / .bat


class BinaryNotFound(RuntimeError):
    """No working ast-grep found."""


_VERSION = re.compile(r"ast-grep\s+(\d+\.\d+\.\d+)")


def resolve_binary(*, env: Mapping[str, str], which: Callable[[str], str | None],
                   probe: Callable[[str], str]) -> BinaryInfo:
    """Resolve and verify the ast-grep binary (`.exe` first)."""
    explicit = env.get("SG_TOOL_BIN")
    names = ("ast-grep.exe", "ast-grep", "sg.exe", "sg")
    candidates = [explicit] if explicit else [p for n in names if (p := which(n))]
    seen: set[str] = set()
    for path in candidates:
        if not path or path in seen:
            continue
        seen.add(path)
        m = _VERSION.match(probe(path).strip())
        if m:
            return BinaryInfo(path, m.group(1), path.lower().endswith((".cmd", ".bat")))
    raise BinaryNotFound("ast-grep not found (or not ast-grep)")


def default_which(name: str) -> str | None:
    import shutil
    return shutil.which(name)


def default_probe(path: str) -> str:
    out, _, _ = SubprocessRunner().capture([path, "--version"], timeout=15)
    return out


# ---------------------------------------------------------------------------
# format
# ---------------------------------------------------------------------------

DUMP_MAX_CHARS = MAX_TOTAL_CHARS

SUPPORTED_LANGS = frozenset({
    "python", "bash", "ruby", "php", "lua", "elixir",
    "typescript", "tsx", "javascript", "html", "css",
    "rust", "go", "c", "cpp", "csharp", "java", "kotlin",
    "swift", "scala", "dart", "haskell",
    "json", "yaml", "nix", "solidity",
})


def check_lang(lang: str) -> None:
    if lang not in SUPPORTED_LANGS:
        raise SGError(
            f"unsupported language: {lang}. "
            "PowerShell (.ps1), batch (.bat), Dockerfile, Makefile, SQL etc. "
            "are not supported; use a text search (ripgrep) instead.",
            code="E_LANG",
        )


def shorten_snippet(text: str) -> str:
    lines = text.split("\n")
    if len(lines) <= MAX_SNIPPET_LINES:
        return text
    return "\n".join(lines[:10] + ["…(snipped)…"] + lines[-3:])


def _entry_location(m: dict) -> str:
    rng = m.get("range") or {}
    start = rng.get("start") or {}
    end = rng.get("end") or {}
    return f"{m.get('file', '?')}:{start.get('line', '?')}-{end.get('line', '?')}"


def _entry_text(m: dict) -> str:
    text = m.get("text")
    if isinstance(text, str):
        return text
    lines = m.get("lines")
    if isinstance(lines, list):
        return "\n".join(str(x) for x in lines)
    return ""


def format_matches(matches: list[dict], *, max_results: int,
                   rule_ids: bool = False) -> tuple[str, dict[str, int]]:
    """Format up to max_results entries. Returns (text, {file: remaining})."""
    shown = matches[:max_results]
    parts: list[str] = []
    for m in shown:
        head = _entry_location(m)
        if rule_ids and m.get("ruleId"):
            head += f" [{m.get('ruleId')}]"
        parts.append(f"{head}\n{shorten_snippet(_entry_text(m))}")
    remaining: dict[str, int] = {}
    for m in matches[max_results:]:
        f = str(m.get("file", "?"))
        remaining[f] = remaining.get(f, 0) + 1
    if remaining:
        top = sorted(remaining.items(), key=lambda kv: -kv[1])[:5]
        parts.append("remaining by file (top 5): " +
                     ", ".join(f"{f}: {n}" for f, n in top))
    return "\n\n".join(parts), remaining


def build_json(status: str, matches: list[dict], *, max_results: int,
               hints: list[str], truncated: bool,
               code: str | None = None, message: str | None = None,
               rule_ids: bool = False,
               extra_match: Callable[[dict], dict] | None = None) -> str:
    shown = matches[:max_results]
    out: dict = {
        "status": status,
        "total": len(matches) if not truncated else HARD_SCAN_LIMIT,
        "total_is_lower_bound": truncated,
        "shown": len(shown),
        "files": len({str(m.get("file", "?")) for m in matches}),
        "matches": [],
        "hints": hints,
    }
    for m in shown:
        rng = m.get("range") or {}
        entry = {
            "file": m.get("file"),
            "start": rng.get("start"),
            "end": rng.get("end"),
            "text": shorten_snippet(_entry_text(m)),
        }
        if rule_ids and m.get("ruleId"):
            entry["rule"] = m.get("ruleId")
        if extra_match:
            entry.update(extra_match(m))
        out["matches"].append(entry)
    if status == "summary":
        by_file: dict[str, int] = {}
        for m in matches:
            f = str(m.get("file", "?"))
            by_file[f] = by_file.get(f, 0) + 1
        out["by_file"] = [{"file": f, "count": n} for f, n in
                           sorted(by_file.items(), key=lambda kv: -kv[1])]
    if code is not None:
        out["code"] = code
        out["message"] = message
    return json.dumps(out, ensure_ascii=False, indent=2)


# ---------------------------------------------------------------------------
# commands
# ---------------------------------------------------------------------------

def _get_root() -> Path:
    return Path(os.environ.get("SG_TOOL_ROOT", os.getcwd()))


def _confine_existing(candidate: str, root: Path) -> Path:
    """Confine a --path / gate PATH under root, then verify existence."""
    resolved = confine_path(candidate, root)
    if not resolved.exists():
        raise SGError(f"path not found: {candidate}", code="E_PATH_NOT_FOUND")
    return resolved


def _get_binary() -> BinaryInfo:
    try:
        return resolve_binary(env=os.environ, which=default_which,
                              probe=default_probe)
    except BinaryNotFound:
        raise EnvError(
            "ast-grep not found. Install one of: "
            "uv tool install ast-grep-cli / pip install ast-grep-cli / "
            "scoop install main/ast-grep / cargo install ast-grep --locked / "
            "npm install --global @ast-grep/cli. "
            "Or set SG_TOOL_BIN to the binary path."
        )


def _yaml_rule_file(yaml_text: str, unescape: bool) -> tempfile.TemporaryDirectory:
    if unescape:
        yaml_text, restored = unescape_yaml_if_needed(yaml_text)
        _ = restored
    yaml_text = normalize_newlines(yaml_text)
    tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
    Path(tmp.name, "rule.yml").write_text(yaml_text, encoding="utf-8", newline="\n")
    return tmp


def _check_engine_error(res: RunResult, yaml_text: str | None = None) -> None:
    err = res.stderr.strip()
    if not err:
        return
    if "Cannot parse rule" in err:
        lines = err.split("\n")[:12]
        detail = "\n".join(lines)
        hint = ""
        if yaml_text is not None and yaml_colon_in_plain_pattern(yaml_text):
            hint = "\n" + msg("H-COLON")
        raise SGError(f"invalid rule YAML:\n{detail}{hint}", code="E_YAML")
    if "error:" in err or "Error:" in err:
        raise SGError(f"ast-grep engine error: {err[:600]}", code="E_ENGINE")


def _zero_hints_search(lang: str, pattern: str) -> list[str]:
    hints: list[str] = []
    reason = incomplete_pattern(lang, pattern)
    if reason:
        hints.append(msg("H-INCOMPLETE", reason=reason))
    tokens = detect_regex_like(pattern)
    if tokens:
        hints.append(msg("H-REGEX", tokens=", ".join(tokens)))
    hints.append(msg("H-SYNTAX"))
    return hints


def _zero_hints_rule(yaml_text: str) -> list[str]:
    hints: list[str] = []
    missing = relational_missing_stopby(yaml_text)
    if missing:
        hints.append(msg("H-STOPBY", keys=", ".join(missing)))
    tokens: list[str] = []
    for pat in extract_yaml_patterns(yaml_text):
        tokens.extend(detect_regex_like(pat))
    if tokens:
        seen = list(dict.fromkeys(tokens))
        hints.append(msg("H-REGEX", tokens=", ".join(seen)))
    hints.append(msg("H-SYNTAX"))
    return hints


def cmd_search(args, runner: Runner, binary: BinaryInfo) -> tuple[str, int]:
    check_lang(args.lang)
    no_unescape = getattr(args, "no_unescape", False)
    pattern, notes = _resolve_text(
        inline=args.pattern, file=args.pattern_file,
        unescape=(lambda s: (s, False)) if no_unescape else (
            lambda s: unescape_outside_quotes(s)),
        what="pattern")
    root = _get_root()
    _confine_existing(args.path, root)
    if not is_cmd_safe(args.path) and binary.is_shim:
        raise EnvError("path cannot be passed safely via the .cmd shim. "
                       "Use a native binary or a safe path.",
                       code="E_BIN_SHIM")
    timeout = args.timeout
    if binary.is_shim and not is_cmd_safe(pattern):
        rule_yaml = ("id: sg-adhoc\nlanguage: " + args.lang + "\nrule:\n"
                     "  pattern: " + json.dumps(pattern) + "\n")
        tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        try:
            Path(tmp.name, "rule.yml").write_text(rule_yaml, encoding="utf-8")
            res = runner.stream(
                [binary.path, "scan", "--rule", str(Path(tmp.name) / "rule.yml"),
                 "--json=stream", args.path],
                timeout=timeout, hard_limit=HARD_SCAN_LIMIT)
        finally:
            tmp.cleanup()
    else:
        res = runner.stream(
            [binary.path, "run", "--pattern", pattern, "--lang", args.lang,
             "--json=stream", args.path],
            timeout=timeout, hard_limit=HARD_SCAN_LIMIT)
    if res.timed_out:
        raise TimeoutError_(f"search timed out ({timeout}s). "
                            "Narrow --path or extend --timeout.")
    hints = list(notes)
    if not res.matches:
        _check_engine_error(res)
        hints.extend(_zero_hints_search(args.lang, pattern))
    info = {"hits": len(res.matches), "truncated": res.truncated,
            "shim": binary.is_shim}
    if args.output == "json":
        status = "summary" if len(res.matches) > SUMMARY_THRESHOLD else (
            "no_match" if not res.matches else "ok")
        return build_json(status, res.matches, max_results=args.max_results,
                          hints=hints, truncated=res.truncated), EXIT_OK, info
    lines = [f"{len(res.matches)}{'+' if res.truncated else ''} match(es)"]
    if res.matches:
        body, _ = format_matches(res.matches, max_results=args.max_results)
        lines.append(body)
    lines.extend(hints)
    return "\n".join(lines), EXIT_OK, info


def cmd_rule(args, runner: Runner, binary: BinaryInfo) -> tuple[str, int]:
    no_unescape = getattr(args, "no_unescape", False)
    yaml_text, notes = _resolve_text(
        inline=args.yaml, file=args.yaml_file,
        unescape=(lambda s: (s, False)) if no_unescape else unescape_yaml_if_needed,
        what="rule YAML")
    yaml_text, id_added = ensure_rule_id(yaml_text)
    if id_added:
        notes.append(msg("H-ID", default_id="sg-adhoc"))
    root = _get_root()
    _confine_existing(args.path, root)
    timeout = args.timeout
    tmp = _yaml_rule_file(yaml_text, unescape=False)
    try:
        res = runner.stream(
            [binary.path, "scan", "--rule", str(Path(tmp.name) / "rule.yml"),
             "--json=stream", args.path],
            timeout=timeout, hard_limit=HARD_SCAN_LIMIT)
    finally:
        tmp.cleanup()
    if res.timed_out:
        raise TimeoutError_(f"rule scan timed out ({timeout}s). "
                            "Narrow --path or extend --timeout.")
    hints = list(notes)
    if not res.matches:
        _check_engine_error(res, yaml_text)
        hints.extend(_zero_hints_rule(yaml_text))
    rule_ids = len({str(m.get("ruleId", "")) for m in res.matches}) > 1
    info = {"hits": len(res.matches), "truncated": res.truncated,
            "shim": binary.is_shim}
    if args.output == "json":
        status = "summary" if len(res.matches) > SUMMARY_THRESHOLD else (
            "no_match" if not res.matches else "ok")
        return build_json(status, res.matches, max_results=args.max_results,
                          hints=hints, truncated=res.truncated,
                          rule_ids=True), EXIT_OK, info
    lines = [f"{len(res.matches)}{'+' if res.truncated else ''} match(es)"]
    if res.matches:
        body, _ = format_matches(res.matches, max_results=args.max_results,
                                 rule_ids=rule_ids)
        lines.append(body)
    lines.extend(hints)
    return "\n".join(lines), EXIT_OK, info


def cmd_dump(args, runner: Runner, binary: BinaryInfo) -> tuple[str, int]:
    check_lang(args.lang)
    no_unescape = getattr(args, "no_unescape", False)
    code, notes = _resolve_text(
        inline=args.code, file=args.code_file,
        unescape=(lambda s: (s, False)) if no_unescape else (
            lambda s: unescape_outside_quotes(s)),
        what="code")
    if binary.is_shim and not is_cmd_safe(code):
        raise EnvError("code cannot be passed safely via the .cmd shim. "
                       "Use --code-file with a native binary.",
                       code="E_BIN_SHIM")
    fmt = args.format
    timeout = args.timeout
    tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
    try:
        argv = [binary.path, "run", "--pattern", code, "--lang", args.lang,
                f"--debug-query={fmt}", tmp.name]
        try:
            out, err, _ = runner.capture(argv, timeout=timeout)
        except TimeoutError:
            raise TimeoutError_(f"dump timed out ({timeout}s).")
        if fmt == "sexp" and not (out.strip() or err.strip()):
            out, err, _ = runner.capture(
                [binary.path, "run", "--pattern", code, "--lang", args.lang,
                 "--debug-query=ast", tmp.name], timeout=timeout)
    finally:
        tmp.cleanup()
    text = err if err.strip() else out
    if len(text) > DUMP_MAX_CHARS:
        text = text[:DUMP_MAX_CHARS] + "\n…(truncated)"
    hints = list(notes)
    if fmt != "pattern" and re.search(r"\$[A-Z_]", code):
        hints.append(msg("H-METAVAR-DUMP"))
    info = {"hits": None, "truncated": False, "shim": binary.is_shim}
    if args.output == "json":
        return build_json("ok", [], max_results=0, hints=hints,
                          truncated=False), EXIT_OK, info
    parts = [text] + hints if text.strip() else hints
    return "\n".join(parts), EXIT_OK, info


def cmd_test(args, runner: Runner, binary: BinaryInfo) -> tuple[str, int]:
    no_unescape = getattr(args, "no_unescape", False)
    yaml_text, notes = _resolve_text(
        inline=args.yaml, file=args.yaml_file,
        unescape=(lambda s: (s, False)) if no_unescape else unescape_yaml_if_needed,
        what="rule YAML")
    yaml_text, id_added = ensure_rule_id(yaml_text)
    if id_added:
        notes.append(msg("H-ID", default_id="sg-adhoc"))
    code, code_notes = _resolve_text(
        inline=args.code, file=args.code_file,
        unescape=(lambda s: (s, False)) if no_unescape else (
            lambda s: unescape_outside_quotes(s)),
        what="code")
    notes.extend(code_notes)
    timeout = args.timeout
    tmp = _yaml_rule_file(yaml_text, unescape=False)
    try:
        res = runner.stream(
            [binary.path, "scan", "--rule", str(Path(tmp.name) / "rule.yml"),
             "--stdin", "--json=stream"],
            timeout=timeout, hard_limit=HARD_SCAN_LIMIT, stdin_text=code)
    finally:
        tmp.cleanup()
    if res.timed_out:
        raise TimeoutError_(f"test timed out ({timeout}s).")
    if not res.matches:
        try:
            _check_engine_error(res, yaml_text)
        except SGError as e:
            # YAML/engine failure is NOT "Test Failed".
            raise e
    if res.matches:
        info = {"hits": len(res.matches), "truncated": False,
                "shim": binary.is_shim}
        if args.output == "json":
            return build_json("pass", res.matches, max_results=args.max_results,
                              hints=list(notes), truncated=False), EXIT_OK, info
        return "Test Passed!", EXIT_OK, info
    hints = list(notes)
    hints.extend(_zero_hints_rule(yaml_text))
    if len(code.split("\n")) <= TEST_EXPLAIN_MAX_LINES:
        lang_m = re.search(r"(?m)^language\s*:\s*(\S+)\s*$", yaml_text)
        try:
            # Direct same-file call: no usage logging here (run_command's
            # finally logs once for the whole test invocation).
            ast_text, _, _ = cmd_dump(
                argparse.Namespace(lang=lang_m.group(1) if lang_m else "python",
                                   code=code, code_file=None, format="sexp",
                                   timeout=timeout, no_unescape=True,
                                   output="text", debug=False),
                runner, binary)
            hints.append("snippet AST:\n" + ast_text[:DUMP_MAX_CHARS])
        except SGError:
            pass
    if args.output == "json":
        return build_json("fail", [], max_results=0, hints=hints,
                          truncated=False), EXIT_NEGATIVE, \
            {"hits": 0, "truncated": False, "shim": binary.is_shim}
    return "Test Failed\n" + "\n".join(hints), EXIT_NEGATIVE, \
        {"hits": 0, "truncated": False, "shim": binary.is_shim}


_SEVERITY_ORDER = {"error": 0, "warning": 1}


def cmd_gate(args, runner: Runner, binary: BinaryInfo) -> tuple[str, int]:
    root = _get_root()
    config = args.config
    if config is None:
        default_cfg = root / "sgconfig.yml"
        if not default_cfg.is_file():
            text = "Gate skipped: sgconfig.yml not found."
            info = {"hits": None, "truncated": False, "shim": binary.is_shim}
            if args.output == "json":
                return build_json("skipped", [], max_results=0, hints=[],
                                  truncated=False), EXIT_OK, info
            return text, EXIT_OK, info
    else:
        config = str(_confine_existing(config, root))
    paths = args.paths or ["."]
    for p in paths:
        _confine_existing(p, root)
    argv = [binary.path, "scan", "--json=stream"]
    if config is not None:
        argv += ["--config", config]
    argv += paths
    timeout = args.timeout
    try:
        res = runner.stream(argv, timeout=timeout, hard_limit=HARD_SCAN_LIMIT)
    except TimeoutError:
        raise TimeoutError_(f"gate timed out ({timeout}s).")
    if res.timed_out:
        raise TimeoutError_(f"gate timed out ({timeout}s).")
    order = {"error": 0, "warning": 1}
    violations = sorted(res.matches,
                        key=lambda m: (order.get(str(m.get("severity", "")).lower(), 2),
                                       str(m.get("file", ""))))
    counts: dict[str, int] = {}
    for m in violations:
        sev = str(m.get("severity", "other")).lower()
        counts[sev] = counts.get(sev, 0) + 1
    fail_on = args.fail_on
    failed = (counts.get("error", 0) > 0 or
              (fail_on == "warning" and counts.get("warning", 0) > 0))
    shown = violations[:args.max_results]
    lines = []
    verdict = (f"Gate FAILED ({counts})" if failed
               else f"Gate passed ({counts if counts else 'no violations'})")
    lines.append(verdict)

    def _loc(m: dict) -> str:
        rng = m.get("range") or {}
        start = rng.get("start") or {}
        return f"{m.get('file', '?')}:{start.get('line', '?')}"
    for m in shown:
        sev = str(m.get("severity", "other"))
        lines.append(f"{_loc(m)}  {sev}  {m.get('ruleId', '?')}: "
                     f"{m.get('message', '')}")
    if args.output == "json":
        return build_json("fail" if failed else "ok", violations,
                          max_results=args.max_results, hints=[],
                          truncated=res.truncated, rule_ids=True,
                          extra_match=lambda m: {
                              "severity": m.get("severity"),
                              "message": m.get("message")}), \
            (EXIT_NEGATIVE if failed else EXIT_OK), \
            {"hits": len(violations), "truncated": res.truncated,
             "shim": binary.is_shim}
    return "\n".join(lines), (EXIT_NEGATIVE if failed else EXIT_OK), \
        {"hits": len(violations), "truncated": res.truncated,
         "shim": binary.is_shim}


def run_command(args, runner: Runner | None = None) -> tuple[str, int, dict]:
    """Dispatch a parsed subcommand. Returns (output text, exit code, info).

    info holds usage-telemetry fields: hits / truncated / shim.
    Every invocation is logged (metadata only, never content).
    """
    import time
    started = time.monotonic()
    info: dict = {"hits": None, "truncated": False, "shim": None}
    code = EXIT_OK
    error_code: str | None = None
    try:
        binary = _get_binary()
        if runner is None:
            runner = SubprocessRunner()
        if args.subcommand == "search":
            text, code, ci = cmd_search(args, runner, binary)
        elif args.subcommand == "rule":
            text, code, ci = cmd_rule(args, runner, binary)
        elif args.subcommand == "dump":
            text, code, ci = cmd_dump(args, runner, binary)
        elif args.subcommand == "test":
            text, code, ci = cmd_test(args, runner, binary)
        elif args.subcommand == "gate":
            text, code, ci = cmd_gate(args, runner, binary)
        else:
            raise SGError(f"unknown subcommand: {args.subcommand}")
        info.update({k: ci.get(k) for k in ("hits", "truncated", "shim")
                     if k in ci})
        return text, code, info
    except SGError as e:
        code, error_code = e.exit_code, e.code
        raise
    except TimeoutError:
        code, error_code = EXIT_TIMEOUT, "E_TIMEOUT"
        raise
    except BrokenPipeError:
        code = EXIT_OK
        raise
    except Exception:
        code, error_code = EXIT_INTERNAL, "E_INTERNAL"
        raise
    finally:
        try:
            elapsed_ms = int((time.monotonic() - started) * 1000)
        except Exception:
            elapsed_ms = -1
        _append_usage({
            "ts": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "subcommand": getattr(args, "subcommand", None),
            "lang": getattr(args, "lang", None),
            "mode": getattr(args, "output", "text"),
            "exit": code,
            "error": error_code,
            "hits": info.get("hits"),
            "truncated": bool(info.get("truncated")),
            "shim": info.get("shim"),
            "ms": elapsed_ms,
        })


# ---------------------------------------------------------------------------
# errors
# ---------------------------------------------------------------------------

class SGError(Exception):
    """Usage/rule/language/path error (exit 2)."""
    exit_code = EXIT_USAGE
    code = "E_INPUT"

    def __init__(self, message: str, code: str | None = None):
        super().__init__(message)
        if code is not None:
            self.code = code


class EnvError(SGError):
    """Environment problem: binary missing/version/shim (exit 3)."""
    exit_code = EXIT_ENV
    code = "E_BIN_NOT_FOUND"


class TimeoutError_(SGError):
    """Time limit exceeded (exit 4)."""
    exit_code = EXIT_TIMEOUT
    code = "E_TIMEOUT"


class PathOutsideRootError(SGError):
    """Raised when a candidate path escapes the allowed root (exit 2)."""
    exit_code = EXIT_USAGE
    code = "E_PATH_OUTSIDE_ROOT"


# ---------------------------------------------------------------------------
# cli
# ---------------------------------------------------------------------------

def _add_common(p: argparse.ArgumentParser, timeout_default: float = 30.0) -> None:
    p.add_argument("--max-results", type=int, default=MAX_RESULTS)
    default_timeout = float(os.environ.get("SG_TOOL_TIMEOUT", timeout_default))
    p.add_argument("--timeout", type=float, default=default_timeout)
    p.add_argument("--output", choices=("text", "json"), default="text")
    p.add_argument("--no-unescape", action="store_true")
    p.add_argument("--debug", action="store_true")


def _add_text_input(p: argparse.ArgumentParser, kind: str) -> None:
    """Add --<kind> / --<kind>-file (+aliases) for pattern|yaml|code."""
    if kind == "pattern":
        p.add_argument("--pattern", "-p", default=None)
        p.add_argument("--pattern-file", default=None)
    elif kind == "yaml":
        p.add_argument("--yaml", "-y", default=None)
        p.add_argument("--yaml-file", "--rule-file", "-f", dest="yaml_file", default=None)
    elif kind == "code":
        p.add_argument("--code", "-c", default=None)
        p.add_argument("--code-file", default=None)


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="sg_tool.py",
                                description="ast-grep agent wrapper (read-only)")
    sub = p.add_subparsers(dest="subcommand", required=True)

    s = sub.add_parser("search", help="structural search (find_code)")
    s.add_argument("--lang", "-l", required=True)
    _add_text_input(s, "pattern")
    s.add_argument("--path", default=".")
    _add_common(s)

    r = sub.add_parser("rule", help="YAML rule search (find_code_by_rule)")
    _add_text_input(r, "yaml")
    r.add_argument("--path", default=".")
    _add_common(r)

    d = sub.add_parser("dump", help="syntax tree (dump_syntax_tree)")
    d.add_argument("--lang", "-l", required=True)
    _add_text_input(d, "code")
    d.add_argument("--format", choices=("sexp", "ast", "cst", "pattern"),
                   default="sexp")
    _add_common(d)

    t = sub.add_parser("test", help="rule test on a snippet (test_match_code_rule)")
    _add_text_input(t, "yaml")
    _add_text_input(t, "code")
    _add_common(t)

    g = sub.add_parser("gate", help="static analysis gate (sgconfig.yml)")
    g.add_argument("paths", nargs="*", default=[])
    g.add_argument("--config", default=None)
    g.add_argument("--fail-on", choices=("error", "warning"), default="error")
    _add_common(g, timeout_default=60.0)
    return p


_STDIN_USED = False


def _resolve_text(*, inline: str | None, file: str | None,
                  unescape, what: str) -> tuple[str, list[str]]:
    """Resolve one text input from inline/file/stdin. Returns (text, notes)."""
    global _STDIN_USED
    notes: list[str] = []
    if inline is not None and file is not None:
        raise SGError(f"specify only one of inline/file input for {what}")
    if file is not None:
        if file == "-":
            # stdin route (discouraged on PowerShell 5.1 for non-ASCII, W-06).
            # Only one stdin use per invocation.
            if _STDIN_USED:
                raise SGError("stdin (-) can be used for only one option")
            _STDIN_USED = True
            text = sys.stdin.read()
        else:
            # All *-file inputs are confined under the root (§10.2).
            # Read via the resolved path so verification and read agree
            # even when SG_TOOL_ROOT differs from cwd.
            resolved = confine_path(file, _get_root())
            target = Path(resolved)
            if not target.is_file():
                raise SGError(f"input file not found: {file}")
            text = read_text_auto(target)
    elif inline is not None:
        text = inline
        restored, changed = unescape(text)
        if changed:
            text = restored
            notes.append(msg("H-UNESCAPE"))
    else:
        raise SGError(f"missing input for {what}")
    return normalize_newlines(text), notes


def _emit_error(args, message: str, code: str, exit_code: int) -> int:
    if getattr(args, "output", "text") == "json":
        sys.stdout.write(build_json("error", [], max_results=0, hints=[],
                                    truncated=False, code=code,
                                    message=message) + "\n")
    else:
        sys.stderr.write(f"error: {message}\n")
    return exit_code


def main(argv: list[str] | None = None) -> int:
    configure_stdio()
    args = build_parser().parse_args(argv)
    max_chars = get_max_chars()
    try:
        text, code, _ = run_command(args)
        if len(text) > max_chars:
            text = text[:max_chars] + "\n…(truncated)"
        sys.stdout.write(text if text.endswith("\n") or not text else text + "\n")
        return code
    except SGError as e:
        if getattr(args, "debug", False):
            import traceback
            traceback.print_exc()
        return _emit_error(args, str(e), e.code, e.exit_code)
    except TimeoutError as e:
        return _emit_error(args, f"timeout: {e}", "E_TIMEOUT", EXIT_TIMEOUT)
    except BrokenPipeError:
        return EXIT_OK
    except Exception as e:  # noqa: BLE001 - boundary: never leak a traceback
        if getattr(args, "debug", False):
            import traceback
            traceback.print_exc()
        return _emit_error(args, f"internal: {e}", "E_INTERNAL", EXIT_INTERNAL)


if __name__ == "__main__":
    sys.exit(main())
