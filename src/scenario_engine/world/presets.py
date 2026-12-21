"""プリセット設定（1部: 日本一編 eスポーツ部活）。"""

from scenario_engine.world.models import AxisDef, CharacterDef
from scenario_engine.world.sim import WorldSettings


def part1_preset(seed: int = 42) -> WorldSettings:
    """1部イメージの初期設定を返す。

    Args:
        seed: 再現用シード。

    Returns:
        eスポーツ部の日常を題材にした世界設定。
    """
    characters = [
        CharacterDef(
            id="player",
            name="蒼井ハヤト",
            gender="male",
            personality="新人だが負けず嫌い。素直で努力家。",
            speech="まっすぐで熱い。感情が言葉に乗りやすい。",
            goal="地区予選を勝ち抜いて日本一を目指す",
            forbidden="相手を見下す発言はしない",
            is_player=True,
            romance_interest="any",
            romance_tendency=30,
            sociability=65,
            catchphrase="よし、やるぞ",
            role="選手",
            first_person="俺",
            honorific="さん",
        ),
        CharacterDef(
            id="minato",
            name="橘ミナト",
            gender="female",
            personality="冷静な監督。観察眼が鋭く、短く的確に指摘する。",
            speech="丁寧だが歯切れが良い。褒め言葉は少ない代わりに重い。",
            goal="チームを全国大会へ導く。選手の成長を見守る",
            forbidden="選手同士を露骨に比較しない",
            romance_interest="none",
            romance_tendency=0,
            sociability=45,
            catchphrase="短く言うわね",
            role="監督",
            first_person="私",
            honorific="君",
        ),
        CharacterDef(
            id="akagi",
            name="赤城リョウタ",
            gender="male",
            personality="自信過剰に見えて、負けず嫌いな熱血型ライバル。",
            speech="大きく啖呵を切るが、負けると素直に認める。",
            goal="ハヤトに勝って地区のエースの座を証明する",
            forbidden="言い訳をしない",
            romance_interest="any",
            romance_tendency=15,
            sociability=80,
            catchphrase="負けねえからな",
            role="選手",
            first_person="俺",
            honorific="お前",
        ),
        CharacterDef(
            id="sena",
            name="瀬名ユキ",
            gender="female",
            personality="同級生マネージャー。明るく世話好きで、部室の空気を和ませる。",
            speech="柔らかく、よく笑う。困っている人を見ると放っておけない。",
            goal="チームの勝利を裏側から支える。全員の健康管理",
            forbidden="個人の弱みを部外に漏らさない",
            romance_interest="any",
            romance_tendency=45,
            sociability=90,
            catchphrase="大丈夫、任せて",
            role="マネージャー",
            first_person="私",
            honorific="さん",
        ),
        CharacterDef(
            id="kurogane_jr",
            name="黒羽レン",
            gender="male",
            personality="無口な実力者。寡黙だが、仲間を見捨てない。",
            speech="短い言葉が多く、感情はあまり表に出さない。",
            goal="静かに実力を証明する。チームに必要とされたい",
            forbidden="自分の過去を詳しく語らない",
            romance_interest=["male", "female"],
            romance_tendency=20,
            sociability=35,
            catchphrase="…それで？",
            role="選手",
            first_person="俺",
            honorific="先輩",
        ),
    ]
    axes = [
        AxisDef(key="affinity", label="好感度", enabled=True, initial=50),
        AxisDef(key="trust", label="信頼", enabled=True, initial=45),
        AxisDef(key="romance", label="恋愛好感", enabled=True, initial=30, gate="mutual_interest"),
    ]
    places = ["部室", "アリーナ控室", "ゲーセン", "屋上", "商店街"]
    return WorldSettings(
        characters=characters,
        axes=axes,
        places=places,
        seed=seed,
        title="1部 日本一編（eスポーツ部活）",
        theme="地球で機甲バトルがeスポーツとして成立した世界。緩い部活の空気感から日本一を目指す。",
        world_rules="公式戦はアリーナでの1対1。部室・控室・ゲーセン等で日常を過ごし、時間帯ごとに行動する。恋愛は設定と双方向の合致がある場合のみ進展する。",
        victory_condition="地区予選を勝ち抜き、日本一の座を懸けた戦いに臨むこと。",
    )
