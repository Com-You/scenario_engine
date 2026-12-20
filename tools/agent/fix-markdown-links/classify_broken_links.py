#!/usr/bin/env python3
"""Classify broken links and report auto-fixable items.

Only prose outside fenced code blocks is scanned.
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

from link_utils import (
    classify_broken_links,
    configure_stdout_utf8,
    load_config,
    scan_broken_links,
)


def main() -> int:
    configure_stdout_utf8()
    p = argparse.ArgumentParser(description="Classify broken markdown links")
    p.add_argument("--config", type=Path)
    p.add_argument("--repo-root", type=Path)
    p.add_argument("--scan-root", action="append", default=None)
    p.add_argument("--json", action="store_true")
    p.add_argument("--filter")
    p.add_argument("--auto-only", action="store_true")
    args = p.parse_args()

    cfg = load_config(args.config)
    repo = (args.repo_root or Path(cfg.get("repo_root", "."))).resolve()
    roots = args.scan_root or list(cfg.get("scan_roots", ["docs"]))
    skip = set(cfg.get("skip_parts", []))
    path_rewrites = dict(cfg.get("path_rewrites", {}))
    basename_rewrites = dict(cfg.get("basename_rewrites", {}))

    broken = scan_broken_links(repo, roots, skip, path_filter=args.filter)
    all_items = classify_broken_links(broken, path_rewrites, basename_rewrites)
    total = len(broken)
    auto_count = sum(1 for i in all_items if i.auto_fixable)
    items = [i for i in all_items if i.auto_fixable] if args.auto_only else all_items
    by_category = Counter(i.category.value for i in items)

    if args.json:
        payload = {
            "total_broken": total,
            "auto_fixable": auto_count,
            "manual": total - auto_count,
            "by_category": dict(by_category),
            "items": [
                {
                    "source": i.source,
                    "line": i.line,
                    "target": i.target,
                    "category": i.category.value,
                    "rule_id": i.rule_id,
                    "suggested_target": i.suggested_target,
                    "auto_fixable": i.auto_fixable,
                }
                for i in items
            ],
        }
        print(json.dumps(payload, ensure_ascii=False, indent=2))
        return 0

    print(f"TOTAL_BROKEN={total}")
    print(f"AUTO_FIXABLE={auto_count}")
    print(f"MANUAL={total - auto_count}")
    for i in items:
        flag = "AUTO" if i.auto_fixable else "MANUAL"
        print(f"[{flag}] {i.source}:{i.line} -> {i.target} suggest={i.suggested_target}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
