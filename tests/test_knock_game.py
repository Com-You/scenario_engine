"""「零時のノック」（sample_game/knock）が、1つの HTML にまとまることの確認。"""

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _run(command: list[str]) -> str:
    done = subprocess.run(command, cwd=ROOT, capture_output=True, timeout=120)
    assert done.returncode == 0, done.stderr.decode("utf-8")
    return done.stdout.decode("utf-8")


def test_1つの_HTML_にまとまり_外部を読み込まない() -> None:
    code = (
        "import sys; sys.path.insert(0, 'scripts'); import build_knock_game as b;"
        "sys.stdout.buffer.write(b.build().encode('utf-8'))"
    )
    html = _run([sys.executable, "-c", code])
    assert not re.search(r"/\*[A-Z_]+\*/", html.split("<script", 1)[0])
    assert not re.search(r"<(script|link|img|iframe)[^>]+(src|href)=\"?https?:", html)


def test_配布用の_HTML_が最新() -> None:
    _run([sys.executable, "scripts/build_knock_game.py", "--check"])


def test_物語のデータが原稿と同じ() -> None:
    _run([sys.executable, "data/stories/source/zero_knock/build.py", "--check"])


def test_人と部屋と表情の絵がすべてある() -> None:
    script = """
      globalThis.window = globalThis;
      require('./sample_game/knock/src/art.js');
      const s = require('./data/stories/zero_knock.json');
      const a = KNOCK_ART;
      const moods = [...JSON.stringify(s).matchAll(/"mood":"(\\w+)"/g)].map((m) => m[1]);
      console.log(JSON.stringify([
        ...s.places.map((p) => p.id).filter((p) => !a.rooms.includes(p) || !a.PLAN[p]),
        ...s.cast.map((c) => c.id).filter((c) => !a.figures.includes(c)),
        ...moods.filter((m) => !a.moods.includes(m)),
      ]));
    """
    assert json.loads(_run(["node", "-e", script])) == []


def test_行動の傾向が_物語の行動だけを指している() -> None:
    story = json.loads((ROOT / "data/stories/zero_knock.json").read_text(encoding="utf-8"))
    rates = json.loads((ROOT / "sample_game/knock/tendency.json").read_text(encoding="utf-8"))
    assert rates["rates"]
    assert set(rates["rates"]) <= {act["id"] for act in story["acts"]}
