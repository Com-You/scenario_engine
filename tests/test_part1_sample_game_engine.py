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
        id="engine",
    ),
    pytest.param(
        Path("sample_game") / "part1_japan1" / "tests" / "dom_wiring.test.cjs",
        id="dom_wiring",
    ),
]


@pytest.mark.parametrize("test_file", NODE_TEST_CASES)
def test_node_engine_tests_が全て成功する(test_file: Path) -> None:
    """Node のテストファイルが returncode 0 で失敗なしに完了する。"""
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
    assert re.search(r"pass\s+[1-9]\d*\b", output) is not None, (
        f"node --test の出力に pass 件数がありません\n{output}"
    )
    assert "✖" not in output, f"node --test に失敗マーカーがあります\n{output}"
