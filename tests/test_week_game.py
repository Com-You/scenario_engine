"""1週間の物語のゲーム（sample_game/week）が、1つの HTML にまとまることの確認。"""

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GAME = ROOT / "sample_game" / "week"


def test_1つの_HTML_にまとまり_外部を読み込まない() -> None:
    command = [
        sys.executable,
        "-c",
        "import sys; sys.path.insert(0, 'scripts'); import build_week_game as b;"
        "sys.stdout.buffer.write(b.build().encode('utf-8'))",
    ]
    done = subprocess.run(command, cwd=ROOT, capture_output=True, timeout=120)
    assert done.returncode == 0, done.stderr.decode("utf-8")
    html = done.stdout.decode("utf-8")
    assert not re.search(r"/\*[A-Z_]+\*/", html.split("<script", 1)[0])
    assert not re.search(r"<(script|link|img|iframe)[^>]+(src|href)=\"?https?:", html)
    page = re.search(r'id="battle-page">(.*?)</script>', html, re.S)
    assert page is not None
    battle = json.loads(page.group(1))
    assert 'id="game-canvas"' in battle
    assert not re.search(r"<script[^>]+src=", battle)


def test_3つの試合が_物語と画面と3D戦闘でそろっている() -> None:
    story = json.loads((ROOT / "data/stories/part1_week.json").read_text(encoding="utf-8"))
    matches = {bridge["id"] for bridge in story["bridges"]}
    assert len(matches) == 3
    for path in ("src/stage.js", "src/battle.js", "battle/match.ts"):
        source = (GAME / path).read_text(encoding="utf-8")
        assert all(f"{match}:" in source for match in matches), path


def test_人物と場所の絵がすべてある() -> None:
    script = """
      globalThis.window = globalThis;
      require('./sample_game/week/src/art.js');
      const s = require('./data/stories/part1_week.json');
      const places = [...s.scenes, ...s.bridges, ...s.prologue].map((x) => x.place);
      const lost = places.filter((p) => !WEEK_ART.places.includes(p));
      const who = s.cast.map((c) => c.id).filter((c) => !WEEK_ART.figures.includes(c));
      console.log(JSON.stringify([...lost, ...who]));
    """
    done = subprocess.run(
        ["node", "-e", script],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
    )
    assert done.returncode == 0, done.stderr
    assert json.loads(done.stdout) == []
