"""Node 版ゲームエンジンテストを pytest から実行する統合テスト。"""

import re
import shutil
import subprocess
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
ENGINE_TEST = Path("sample_game") / "part1_japan1" / "tests" / "engine.test.cjs"


def test_node_engine_tests_が全て成功する() -> None:
    """Node の engine テストが returncode 0 で失敗なしに完了する。"""
    node = shutil.which("node")
    assert node is not None, (
        "Node.js が見つかりません。このプロジェクトは Node 26 必須のためスキップせず失敗します。"
    )
    completed = subprocess.run(
        ["node", "--test", "sample_game/part1_japan1/tests/engine.test.cjs"],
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
    assert ENGINE_TEST.exists()
