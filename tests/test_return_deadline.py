"""返却期限: Node 独立テスト実行と単一HTMLビルドの検証。"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[1]
GAME_ROOT = REPO_ROOT / "horror" / "return-deadline"
NODE_TEST_DIR = GAME_ROOT / "tests"
BUILD_SCRIPT = GAME_ROOT / "build.py"


def _node_binary() -> str:
    node = shutil.which("node")
    if node is None:
        pytest.fail("node が見つかりません（Node 実行環境が必要です）")
    return node


def _run_node_test(test_name: str) -> tuple[str, int]:
    node = _node_binary()
    env = os.environ.copy()
    env["PYTHONUTF8"] = "1"
    env["PYTHONIOENCODING"] = "utf-8"
    completed = subprocess.run(
        [node, "--test", str(NODE_TEST_DIR / test_name)],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
        timeout=120,
        check=False,
    )
    output = f"{completed.stdout}\n{completed.stderr}"
    assert completed.returncode == 0, (
        f"{test_name} が失敗しました (returncode={completed.returncode})\n{output}"
    )
    assert "fail 0" in output, f"{test_name} に fail 0 がありません\n{output}"
    pass_counts = re.findall(r"(?:^|\n)\D*pass\s+(\d+)\s*(?:\n|$)", output)
    assert pass_counts, f"{test_name} の pass 件数を取得できません\n{output}"
    return output, int(pass_counts[-1])


@pytest.mark.parametrize(
    ("test_name", "min_pass"),
    [
        ("engine.test.cjs", 36),
        ("content.test.cjs", 18),
        ("dom_wiring.test.cjs", 11),
    ],
)
def test_node_independent_tests(test_name: str, min_pass: int) -> None:
    """3つの Node テストが returncode 0・fail 0・pass 下限を満たす。"""
    _output, pass_count = _run_node_test(test_name)
    assert pass_count >= min_pass, f"{test_name}: pass {pass_count} < {min_pass}"


def _run_build(output_path: Path) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    env["PYTHONUTF8"] = "1"
    env["PYTHONIOENCODING"] = "utf-8"
    return subprocess.run(
        [sys.executable, str(BUILD_SCRIPT), "--out", str(output_path)],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=env,
        timeout=120,
        check=False,
    )


def _assert_no_external_references(html: str) -> None:
    visible = re.sub(r"<!--.*?-->", "", html, flags=re.DOTALL)
    patterns = (
        r"<script\b[^>]*\bsrc\s*=",
        r"<link\b[^>]*\bhref\s*=",
        r"\bsrc\s*=\s*[\"']?(?:https?:)?//",
        r"\bhref\s*=\s*[\"']?(?:https?:)?//",
        r"url\(\s*[\"']?(?:https?:)?//",
        r"@import\b",
    )
    for pattern in patterns:
        match = re.search(pattern, visible, flags=re.IGNORECASE)
        assert match is None, f"単一HTMLに外部参照が残っています: {pattern} -> {match.group(0)!r}"


def test_build_py_generates_single_html_without_external_refs_and_is_reproducible() -> None:
    """build.py を %TEMP% 出力で2回実行し 単一HTML・外部参照なし・バイト一致を検証する。"""
    assert BUILD_SCRIPT.exists()
    with tempfile.TemporaryDirectory(prefix="return-deadline-test-") as tmp:
        tmp_dir = Path(tmp)
        first_out = tmp_dir / "return-deadline-1.html"
        second_out = tmp_dir / "return-deadline-2.html"

        first = _run_build(first_out)
        assert first.returncode == 0, f"1回目 build 失敗: {first.stdout}\n{first.stderr}"
        second = _run_build(second_out)
        assert second.returncode == 0, f"2回目 build 失敗: {second.stdout}\n{second.stderr}"

        assert first_out.exists() and second_out.exists()
        first_bytes = first_out.read_bytes()
        second_bytes = second_out.read_bytes()
        assert first_bytes == second_bytes, "再実行でビルド成果物のバイト列が一致する"
        html = first_bytes.decode("utf-8")
        assert "<script" in html and "<style" in html
        _assert_no_external_references(html)
