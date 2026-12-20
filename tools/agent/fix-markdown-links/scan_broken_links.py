#!/usr/bin/env python3
"""Scan broken markdown relative links (configurable).

Only prose outside fenced code blocks is scanned.
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import defaultdict
from pathlib import Path

from link_utils import configure_stdout_utf8, load_config, scan_broken_links


def main() -> int:
    configure_stdout_utf8()
    p = argparse.ArgumentParser(description="Scan broken markdown relative links")
    p.add_argument("--config", type=Path, help="config.json path")
    p.add_argument("--repo-root", type=Path, help="Repository root (overrides config)")
    p.add_argument("--scan-root", action="append", default=None, help="Scan root relative to repo (repeatable)")
    p.add_argument("--json", action="store_true")
    p.add_argument("--filter", help="Only sources containing this substring")
    args = p.parse_args()

    cfg = load_config(args.config)
    repo = (args.repo_root or Path(cfg.get("repo_root", "."))).resolve()
    roots = args.scan_root or list(cfg.get("scan_roots", ["docs"]))
    skip = set(cfg.get("skip_parts", []))
    occurrences = scan_broken_links(repo, roots, skip, path_filter=args.filter)

    by_source: dict[str, list[str]] = defaultdict(list)
    for occ in occurrences:
        by_source[occ.source].append(occ.target)
    total = len(occurrences)
    grouped = {src: sorted(set(targets)) for src, targets in sorted(by_source.items())}

    if args.json:
        print(json.dumps({"total": total, "sources": len(grouped), "broken": grouped}, ensure_ascii=False, indent=2))
    else:
        print(f"TOTAL_BROKEN={total}")
        print(f"SOURCES={len(grouped)}")
        for src in sorted(grouped):
            print(f"\n## {src}")
            for target in grouped[src]:
                print(f"  - {target}")
    return 1 if total else 0


if __name__ == "__main__":
    sys.exit(main())
