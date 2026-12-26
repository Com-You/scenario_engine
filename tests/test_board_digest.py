"""認識合わせホワイトボードの読み取りスクリプトのテスト。"""

import importlib.util
import json
from pathlib import Path
from typing import Any

import pytest

_SCRIPT = Path(__file__).parents[1] / ".agents/skills/alignment-whiteboard/scripts/board_digest.py"
_SPEC = importlib.util.spec_from_file_location("board_digest", _SCRIPT)
assert _SPEC is not None and _SPEC.loader is not None
digest = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(digest)

_EARLY = "2026-01-01T00:00:00Z"
_LATE = "2026-01-01T02:00:00.123456Z"


def _doc(key: str, updated: str = _EARLY, **data: object) -> dict[str, object]:
    return {"id": key, "version": 1, "updatedAt": updated, "data": data}


def _text(key: str, y: int, text: str, **extra: Any) -> dict[str, object]:
    return _doc(key, type="text", y=y, text=text, groups=["q1"], **extra)


def _save(path: Path, *docs: dict[str, object]) -> str:
    path.write_text("\n".join(json.dumps(doc) for doc in docs), encoding="utf-8")
    return str(path)


def test_回答欄はすぐ上の質問と組になり空欄は未回答になる(tmp_path: Path) -> None:
    board = digest.load(
        _save(
            tmp_path / "board",
            _text("e5", 40, "", placeholder="ここに書き込む"),
            _text("e3", 20, "はい", placeholder="ここに書き込む"),
            _text("e4", 30, "2. 色は?"),
            _text("e2", 10, "1. 使う?"),
            _text("e1", 0, "質問"),
        )
    )

    assert digest.answers(board) == [("e3", "1. 使う?", "はい"), ("e5", "2. 色は?", "")]
    assert "(未回答)" in digest.report(board)


def test_別のグループやページの文字は質問とみなさない(tmp_path: Path) -> None:
    board = digest.load(
        _save(
            tmp_path / "board",
            _text("e1", 0, "別ページ", page="p2"),
            _doc("e2", type="text", y=5, text="別グループ", groups=["q9"]),
            _text("e3", 20, "はい", placeholder="書く"),
        )
    )

    assert digest.answers(board) == [("e3", "(質問不明)", "はい")]


def test_指定時刻より後に更新された要素だけを出す(tmp_path: Path) -> None:
    board = digest.load(
        _save(
            tmp_path / "board",
            _doc("e1", type="shape", text="前から"),
            _doc("e2", _LATE, type="stroke", points=[0, 0, 5, 5]),
        )
    )

    changed = digest.changes_since(board, digest.parse_time("2026-01-01T01:00:00Z"))

    assert changed == ["更新 e2 [stroke]"]


def test_前回の保存と比べて追加と削除と変更を出す(tmp_path: Path) -> None:
    before = digest.load(
        _save(
            tmp_path / "before",
            _doc("e1", type="shape", text="旧", x=0),
            _doc("e2", type="shape", text="消える"),
            _doc("e3", type="shape", text="同じ"),
        )
    )
    after = digest.load(
        _save(
            tmp_path / "after",
            _doc("e1", type="shape", text="新", x=9),
            _doc("e3", type="shape", text="同じ"),
            _doc("e4", type="note", text="足した"),
        )
    )

    assert digest.changes_from(before, after) == [
        "追加 e4 [note] 足した",
        "削除 e2 [shape] 消える",
        "変更 e1 (text, x) [shape] 旧 → [shape] 新",
    ]


@pytest.mark.parametrize("content", ["", "{壊れている", '{"id": "e1"}', "[1]"])
def test_読めない入力はエラーで終わる(
    tmp_path: Path, capsys: pytest.CaptureFixture[str], content: str
) -> None:
    path = tmp_path / "board"
    path.write_text(content, encoding="utf-8")

    assert digest.main([str(path)]) == 1
    assert "エラー" in capsys.readouterr().err
