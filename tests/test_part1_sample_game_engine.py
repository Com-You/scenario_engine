"""Node 版ゲームエンジン・DOM 結線テストを pytest から実行する統合テスト。"""

import re
import shutil
import subprocess
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[1]
NODE_TEST_CASES = [
    pytest.param(
        Path("sample_game") / "part1_japan1" / "tests" / "engine.test.cjs",
        79,
        id="engine",
    ),
    pytest.param(
        Path("sample_game") / "part1_japan1" / "tests" / "dom_wiring.test.cjs",
        13,
        id="dom_wiring",
    ),
]


@pytest.mark.parametrize("test_file, min_pass", NODE_TEST_CASES)
def test_node_engine_tests_が全て成功する(test_file: Path, min_pass: int) -> None:
    """Node のテストファイルが returncode 0 で失敗なしに完了し下限件数以上を報告する。"""
    node = shutil.which("node")
    assert node is not None, (
        "Node.js が見つかりません。このプロジェクトは Node 26 必須のためスキップせず失敗します。"
    )
    test_path = REPO_ROOT / test_file
    assert test_path.exists(), f"Node テストファイルが見つかりません: {test_path}"
    completed = subprocess.run(
        ["node", "--test", test_file.as_posix()],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
    )
    output = completed.stdout + "\n" + completed.stderr
    assert completed.returncode == 0, (
        f"node --test が失敗しました (returncode={completed.returncode})\n{output}"
    )
    assert re.search(r"fail\s+0\b", output) is not None, (
        f"node --test の出力に fail 0 がありません\n{output}"
    )
    assert "✖" not in output, f"node --test に失敗マーカーがあります\n{output}"
    pass_match = re.search(r"(?m)^\s*(?:ℹ|#)?\s*pass\s+(\d+)\s*$", completed.stdout)
    assert pass_match is not None, f"node --test の出力から pass 件数を取り出せません\n{output}"
    pass_count = int(pass_match.group(1))
    assert pass_count >= min_pass, (
        f"node --test の pass 件数が下限を下回りました: {pass_count} < {min_pass}\n{output}"
    )
