#!/usr/bin/env python3
"""Apply deterministic markdown link fixes (default dry-run).

Only prose outside fenced code blocks is rewritten, one verified span at a
time. UTF-8 BOM and CRLF/LF line endings are preserved.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from link_utils import (
    apply_deterministic_fixes,
    collect_deterministic_fixes,
    configure_stdout_utf8,
    load_config,
    scan_broken_links,
)


def main() -> int:
    configure_stdout_utf8()
    p = argparse.ArgumentParser(description="Apply deterministic markdown link fixes (dry-run by default)")
    p.add_argument("--config", type=Path)
    p.add_argument("--repo-root", type=Path)
    p.add_argument("--scan-root", action="append", default=None)
    p.add_argument("--write", action="store_true", help="Actually write changes (default: dry-run)")
    p.add_argument("--json", action="store_true")
    p.add_argument("--filter")
    args = p.parse_args()

    cfg = load_config(args.config)
    repo = (args.repo_root or Path(cfg.get("repo_root", "."))).resolve()
    roots = args.scan_root or list(cfg.get("scan_roots", ["docs"]))
    skip = set(cfg.get("skip_parts", []))
    path_rewrites = dict(cfg.get("path_rewrites", {}))
    basename_rewrites = dict(cfg.get("basename_rewrites", {}))

    before = scan_broken_links(repo, roots, skip, path_filter=args.filter)
    before_total = len(before)
    fixes = collect_deterministic_fixes(
        repo, roots, skip, path_rewrites, basename_rewrites, path_filter=args.filter
    )
    applied = apply_deterministic_fixes(repo, fixes, write=args.write)
    after_total = before_total
    if args.write:
        after = scan_broken_links(repo, roots, skip, path_filter=args.filter)
        after_total = len(after)

    if args.json:
        print(
            json.dumps(
                {
                    "write": args.write,
                    "before_total": before_total,
                    "after_total": after_total,
                    "fixes_planned": len(fixes),
                    "files_touched": len(applied),
                    "replacements": sum(applied.values()),
                    "fixes": [
                        {
                            "source": f.source,
                            "line": f.line,
                            "rule_id": f.rule_id,
                            "old_target": f.old_target,
                            "new_target": f.new_target,
                        }
                        for f in fixes
                    ],
                },
                ensure_ascii=False,
                indent=2,
            )
        )
    else:
        print(f"MODE={'WRITE' if args.write else 'DRY-RUN'}")
        print(f"BEFORE_TOTAL={before_total}")
        print(f"FIXES_PLANNED={len(fixes)}")
        print(f"FILES_TOUCHED={len(applied)}")
        print(f"REPLACEMENTS={sum(applied.values())}")
        if args.write:
            print(f"AFTER_TOTAL={after_total}")
        for f in fixes:
            print(f"[{f.rule_id}] {f.source}:{f.line}: {f.old_target} -> {f.new_target}")
    if args.write:
        return 1 if after_total else 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
