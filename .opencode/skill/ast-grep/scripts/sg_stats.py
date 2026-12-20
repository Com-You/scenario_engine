#!/usr/bin/env python3
"""sg_stats.py: aggregate ast-grep skill usage logs (offline, stdlib only).

Reads the JSON Lines log written by sg_tool.py (SG_TOOL_LOG or the
user-local default) and prints success/failure rates. Run on demand;
never runs during skill execution, so zero token cost.

Usage:
    python scripts/sg_stats.py [--log PATH] [--json]
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sg_tool as t


def load_rows(path: Path) -> list[dict]:
    rows: list[dict] = []
    try:
        with open(path, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    rows.append(json.loads(line))
                except json.JSONDecodeError:
                    continue
    except OSError:
        pass
    return rows


def summarize(rows: list[dict]) -> dict:
    total = len(rows)
    ok = sum(1 for r in rows if r.get("exit") == 0)
    negative = sum(1 for r in rows if r.get("exit") == 1)
    errors: dict[str, int] = {}
    for r in rows:
        if r.get("exit") not in (0, 1):
            code = str(r.get("error") or f"E_EXIT_{r.get('exit')}")
            errors[code] = errors.get(code, 0) + 1
    zero_hit = sum(1 for r in rows
                   if r.get("subcommand") in ("search", "rule")
                   and r.get("exit") == 0 and r.get("hits") == 0)
    denom = sum(1 for r in rows
                if r.get("subcommand") in ("search", "rule")
                and r.get("exit") == 0)
    by_cmd: dict[str, dict[str, int]] = {}
    for r in rows:
        c = by_cmd.setdefault(str(r.get("subcommand")),
                              {"runs": 0, "ok": 0})
        c["runs"] += 1
        if r.get("exit") == 0:
            c["ok"] += 1
    ms = [r["ms"] for r in rows
          if isinstance(r.get("ms"), int) and r["ms"] >= 0]
    return {
        "total": total,
        "ok": ok,
        "ok_rate": (ok / total) if total else None,
        "negative": negative,
        "errors": errors,
        "zero_hit": zero_hit,
        "zero_hit_rate": (zero_hit / denom) if denom else None,
        "by_command": by_cmd,
        "avg_ms": (sum(ms) / len(ms)) if ms else None,
    }


def render_text(s: dict, path: Path) -> str:
    lines = [f"usage log: {path}"]
    lines.append(f"total runs: {s['total']}")
    if s["total"] == 0:
        return "\n".join(lines + ["(no data yet)"])
    lines.append(f"ok (exit 0): {s['ok']} "
                 f"({s['ok_rate'] * 100:.1f}%)" if s["ok_rate"] is not None
                 else f"ok (exit 0): {s['ok']}")
    lines.append(f"negative (exit 1, rule/test mismatch): {s['negative']}")
    if s["errors"]:
        lines.append("errors:")
        for code, n in sorted(s["errors"].items(), key=lambda kv: -kv[1]):
            lines.append(f"  {code}: {n}")
    else:
        lines.append("errors: none")
    if s["zero_hit_rate"] is not None:
        lines.append(f"zero-hit (search/rule ok with 0 hits): {s['zero_hit']} "
                     f"({s['zero_hit_rate'] * 100:.1f}%)")
    if s["by_command"]:
        lines.append("by command:")
        for cmd, c in sorted(s["by_command"].items()):
            rate = (c["ok"] / c["runs"] * 100) if c["runs"] else 0.0
            lines.append(f"  {cmd}: {c['runs']} runs, "
                         f"{c['ok']} ok ({rate:.1f}%)")
    if s["avg_ms"] is not None:
        lines.append(f"avg elapsed: {s['avg_ms']:.0f} ms")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="sg_stats.py",
                                description="summarize sg_tool usage log")
    p.add_argument("--log", default=None)
    p.add_argument("--json", action="store_true")
    args = p.parse_args(argv)
    if args.log:
        path = Path(args.log)
    else:
        default = t._usage_log_path()
        if default is None:
            print("usage logging is disabled (SG_TOOL_LOG=off).")
            return 0
        path = default
    rows = load_rows(path)
    s = summarize(rows)
    if args.json:
        print(json.dumps({"log": str(path), **s}, ensure_ascii=False,
                         indent=2))
    else:
        print(render_text(s, path))
    return 0


if __name__ == "__main__":
    sys.exit(main())
