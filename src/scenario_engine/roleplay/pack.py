"""設定パック（ゲームごとに差し替える入力）の読み込みと検証。

世界観・ベースの流れ・キャラクター・行動の種類・結末を1つの JSON にまとめる。
基盤のコードは特定のゲームの語彙を持たず、すべてこのパックから受け取る。
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

PACK_BYTES_MAX = 1024 * 1024
TIERS = ("matsu", "take", "ume")
FREE = "free"
TAKEN = "taken"
END_BOND = "end"
FEELING_MIN = 0
FEELING_MAX = 100


class PackError(ValueError):
    """設定パックの内容が不正。"""


@dataclass(frozen=True)
class Band:
    """気持ちの段階。``min``〜``max``（両端を含む）の関係値に付ける名前。"""

    id: str
    label: str
    min: int
    max: int


@dataclass(frozen=True)
class Bond:
    """気持ちとは別に、2人の間に結ばれる特別な関係（相棒・師弟・恋人など）。

    ``exclusive`` なら、同じ関係を同時に2人とは結べない。
    """

    id: str
    label: str
    exclusive: bool


@dataclass(frozen=True)
class Character:
    """役の設定。

    ``is_player`` の役は、事前生成ではLLMが演じ、ゲーム中は人間が操作する。
    ``moods`` は周ごとに1つ選ぶ「今日の気分」で、同じモデルでも展開を散らす。
    ``never_says`` は役の口調に合わない言葉で、これを含む台詞は候補にしない。
    """

    id: str
    name: str
    personality: str
    speech: str
    goal: str
    is_player: bool
    moods: tuple[str, ...] = ()
    never_says: tuple[str, ...] = ()


@dataclass(frozen=True)
class Act:
    """行動の種類。

    Attributes:
        id: 識別子。
        label: 表示名。SLM・LLM への選択肢にも使う。
        hint: どんな発言・行動かの説明。
        replies_to: 返事として使える直前の行動。空なら自分から始める行動。
        bands: 使える気持ちの段階。
        statuses: 使える関係の状態（``free`` / 特別な関係の ID / ``taken``）。
        self_delta: 行動した側の、相手への関係値の変化。
        other_delta: された側の、行動した人への関係値の変化。
        status_change: 結ぶ特別な関係の ID。``end`` なら解消する。None なら変えない。
        examples: 言い方の例。ゲーム中に、自由入力を行動へ対応づける手がかりにする。
        memory: 後まで覚えておく出来事としての書き方。``{from}`` と ``{to}`` に名前が入る。
    """

    id: str
    label: str
    hint: str
    replies_to: tuple[str, ...]
    bands: tuple[str, ...]
    statuses: tuple[str, ...]
    self_delta: int
    other_delta: int
    status_change: str | None
    examples: tuple[str, ...] = ()
    memory: str = ""


@dataclass(frozen=True)
class Period:
    """プレイヤーが別行動をとる時間の区切り（放課後、休日など）。

    Attributes:
        id: 識別子。
        label: 表示名。
        moves: この区切りの間に、ほかの役が動く回数。
    """

    id: str
    label: str
    moves: int


@dataclass(frozen=True)
class Activity:
    """プレイヤーのいない間に、役が自分で選ぶ行動。

    Attributes:
        act: 行動の中身。
        periods: できる時間の区切り。
        who: 自分から誘える役。
        weight: 起こりやすさ（%）。100 が標準。
    """

    act: Act
    periods: tuple[str, ...]
    who: tuple[str, ...]
    weight: int = 100


@dataclass(frozen=True)
class Offscreen:
    """プレイヤーのいない間の進み方。

    Attributes:
        periods: 時間の区切り。
        activities: 役が選べる行動。
        talk: 行動のあとに交わす会話の往復数。
        pace: 関係の変わる速さ（%）。100 でプレイヤーの前と同じ。
        solo: 一人で過ごすことの起こりやすさ（%）。0 なら選べない。
        variety: 展開のばらつき（%）。大きいほど、SLM の一押し以外も選ばれる。
        bond_changes: 特別な関係を結んだり解消したりしてよいか。
        uses_round: 別行動で、物語のやり取りの回数を1つ使うか。
        chance: 事前の生成で、1回のやり取りごとに別行動の時間をはさむ割合（%）。
    """

    periods: tuple[Period, ...]
    activities: tuple[Activity, ...]
    talk: int = 1
    pace: int = 100
    solo: int = 100
    variety: int = 300
    bond_changes: bool = True
    uses_round: bool = True
    chance: int = 50


@dataclass(frozen=True)
class Beat:
    """必ず通る場面。``round`` 回目のやり取りの前に地の文として入る。"""

    round: int
    text: str


@dataclass(frozen=True)
class Ending:
    """結末。``when`` の条件をすべて満たすと選ばれる（空は常に成立）。"""

    id: str
    label: str
    text: str
    when: tuple[dict, ...]


@dataclass(frozen=True)
class OddReply:
    """用意した行動に近くない入力への反応の段階。"""

    id: str
    label: str
    hint: str
    delta: int


@dataclass(frozen=True)
class Pack:
    """検証済みの設定パック。"""

    id: str
    title: str
    world: str
    scene_id: str
    scene_name: str
    opening: str
    rounds: int
    tier: str
    beats: tuple[Beat, ...]
    fixed_ending: str | None
    initial_feeling: int
    initial_spread: int
    bands: tuple[Band, ...]
    cast: tuple[Character, ...]
    acts: tuple[Act, ...]
    events: tuple[Act, ...]
    bonds: tuple[Bond, ...]
    offscreen: Offscreen | None
    odd_replies: tuple[OddReply, ...]
    silence: str
    blocked_words: tuple[str, ...]
    blocked_reply: str
    endings: tuple[Ending, ...]
    raw: dict

    def character(self, character_id: str) -> Character:
        """ID から役を返す。"""
        for character in self.cast:
            if character.id == character_id:
                return character
        raise PackError(f"未知の役です: {character_id!r}")

    def act(self, act_id: str) -> Act:
        """ID から行動の種類を返す。"""
        for act in self.acts:
            if act.id == act_id:
                return act
        raise PackError(f"未知の行動です: {act_id!r}")

    def cue(self, cue_id: str) -> Act:
        """行動、ゲーム側の出来事、別行動中の行動のどれかを ID から返す。"""
        activities = self.offscreen.activities if self.offscreen else ()
        for event in (*self.events, *(activity.act for activity in activities)):
            if event.id == cue_id:
                return event
        return self.act(cue_id)

    @property
    def statuses(self) -> tuple[str, ...]:
        """2人の間の関係が取りうる状態。"""
        taken = (TAKEN,) if any(bond.exclusive for bond in self.bonds) else ()
        return (FREE, *(bond.id for bond in self.bonds), *taken)

    def status_label(self, status: str) -> str:
        """関係の状態を、LLM に見せる言葉にする。特別な関係を使わないゲームでは空。"""
        if not self.bonds:
            return ""
        if status == FREE:
            return "特別な関係はない"
        if status == TAKEN:
            names = "・".join(bond.label for bond in self.bonds if bond.exclusive)
            return f"どちらかに別の{names}がいる"
        return next(bond.label for bond in self.bonds if bond.id == status) + "の関係"

    def band_of(self, value: int) -> str:
        """関係値から気持ちの段階の ID を返す。"""
        for band in self.bands:
            if band.min <= value <= band.max:
                return band.id
        raise PackError(f"関係値に対応する段階がありません: {value}")

    @property
    def active_beats(self) -> tuple[Beat, ...]:
        """松・竹だけが使う、必ず通る場面。"""
        return self.beats if self.tier in ("matsu", "take") else ()

    @property
    def active_ending(self) -> str | None:
        """松だけが使う、固定された結末の ID。"""
        return self.fixed_ending if self.tier == "matsu" else None


def _obj(value: object, label: str, keys: set[str], optional: set[str] | None = None) -> dict:
    if not isinstance(value, dict):
        raise PackError(f"{label} はオブジェクトで指定してください")
    missing = keys - set(value)
    unknown = set(value) - keys - (optional or set())
    if missing or unknown:
        raise PackError(f"{label} のキーが不正です: 不足={sorted(missing)} 未知={sorted(unknown)}")
    return value


def _text(value: object, label: str, maximum: int = 2000) -> str:
    if not isinstance(value, str) or not value.strip() or len(value) > maximum:
        raise PackError(f"{label} は1〜{maximum}文字の文字列で指定してください")
    return value


def _int(value: object, label: str, low: int, high: int) -> int:
    if not isinstance(value, int) or isinstance(value, bool) or not low <= value <= high:
        raise PackError(f"{label} は {low}〜{high} の整数で指定してください: {value!r}")
    return value


def _items(value: object, label: str, low: int, high: int) -> list:
    if not isinstance(value, list) or not low <= len(value) <= high:
        raise PackError(f"{label} は {low}〜{high} 件のリストで指定してください")
    return value


def _choices(value: object, label: str, allowed: set[str]) -> tuple[str, ...]:
    items = tuple(_text(item, label, 100) for item in _items(value, label, 0, 100))
    unknown = set(items) - allowed
    if unknown or len(set(items)) != len(items):
        raise PackError(f"{label} に未知の値か重複があります: {sorted(unknown)}")
    return items


def _unique(ids: list[str], label: str) -> set[str]:
    if len(set(ids)) != len(ids):
        raise PackError(f"{label} の id が重複しています")
    return set(ids)


def _parse_bands(value: object) -> tuple[Band, ...]:
    bands = []
    expected = FEELING_MIN
    for item in _items(value, "bands", 1, 10):
        data = _obj(item, "bands の要素", {"id", "label", "min", "max"})
        low = _int(data["min"], "bands.min", expected, FEELING_MAX)
        if low != expected:
            raise PackError("bands は 0 から隙間なく並べてください")
        high = _int(data["max"], "bands.max", low, FEELING_MAX)
        bands.append(
            Band(
                _text(data["id"], "bands.id", 50),
                _text(data["label"], "bands.label", 50),
                low,
                high,
            )
        )
        expected = high + 1
    if expected != FEELING_MAX + 1:
        raise PackError("bands は 100 まで隙間なく並べてください")
    _unique([band.id for band in bands], "bands")
    return tuple(bands)


def _parse_bonds(value: object) -> tuple[Bond, ...]:
    bonds = []
    for item in _items(value, "bonds", 0, 10):
        data = _obj(item, "bonds の要素", {"id", "label"}, {"exclusive"})
        exclusive = data.get("exclusive", False)
        if not isinstance(exclusive, bool):
            raise PackError("bonds.exclusive は真偽値で指定してください")
        bonds.append(
            Bond(
                _text(data["id"], "bonds.id", 50),
                _text(data["label"], "bonds.label", 20),
                exclusive,
            )
        )
    ids = _unique([bond.id for bond in bonds], "bonds")
    if ids & {FREE, TAKEN, END_BOND}:
        raise PackError(f"bonds.id に {FREE} / {TAKEN} / {END_BOND} は使えません")
    return tuple(bonds)


def _memory(value: object) -> str:
    text = _text(value, "memory", 100)
    if "{from}" not in text or "{to}" not in text:
        raise PackError("memory には {from} と {to} を入れてください")
    return text


def _parse_events(value: object) -> tuple[Act, ...]:
    """ゲーム側で起きる出来事（回復した、かばったなど）。台詞は持たず、関係だけを動かす。"""
    events = []
    for item in _items(value, "events", 0, 50):
        keys = {"id", "label", "hint", "self_delta", "other_delta", "memory"}
        row = _obj(item, "events の要素", keys)
        events.append(
            Act(
                id=_text(row["id"], "events.id", 50),
                label=_text(row["label"], "events.label", 50),
                hint=_text(row["hint"], "events.hint", 300),
                replies_to=(),
                bands=(),
                statuses=(),
                self_delta=_int(row["self_delta"], "self_delta", -100, 100),
                other_delta=_int(row["other_delta"], "other_delta", -100, 100),
                status_change=None,
                memory=_memory(row["memory"]),
            )
        )
    return tuple(events)


def _parse_offscreen(
    value: object, cast: tuple[Character, ...], band_ids: set[str], bonds: tuple[Bond, ...]
) -> Offscreen | None:
    """プレイヤーのいない間の進み方。省略すると、この仕組みを使わない。"""
    if value is None:
        return None
    options = {"talk", "pace", "solo", "bond_changes", "uses_round", "chance", "variety"}
    data = _obj(value, "offscreen", {"periods", "activities"}, options)
    periods = []
    for item in _items(data["periods"], "offscreen.periods", 1, 20):
        row = _obj(item, "offscreen.periods の要素", {"id", "label"}, {"moves"})
        periods.append(
            Period(
                _text(row["id"], "periods.id", 50),
                _text(row["label"], "periods.label", 50),
                _int(row.get("moves", 1), "periods.moves", 1, 5),
            )
        )
    _unique([period.id for period in periods], "offscreen.periods")
    period_ids = {period.id for period in periods}
    others = {character.id for character in cast if not character.is_player}
    statuses = {FREE, *(bond.id for bond in bonds)}
    if any(bond.exclusive for bond in bonds):
        statuses.add(TAKEN)
    keys = {"id", "label", "hint", "self_delta", "other_delta", "memory"}
    activities = []
    for item in _items(data["activities"], "offscreen.activities", 1, 50):
        row = _obj(
            item, "activities の要素", keys, {"periods", "who", "bands", "statuses", "weight"}
        )
        act = Act(
            id=_text(row["id"], "activities.id", 50),
            label=_text(row["label"], "activities.label", 50),
            hint=_text(row["hint"], "activities.hint", 300),
            replies_to=(),
            bands=_choices(row.get("bands", sorted(band_ids)), "activities.bands", band_ids),
            statuses=_choices(
                row.get("statuses", sorted(statuses)), "activities.statuses", statuses
            ),
            self_delta=_int(row["self_delta"], "self_delta", -100, 100),
            other_delta=_int(row["other_delta"], "other_delta", -100, 100),
            status_change=None,
            memory=_memory(row["memory"]),
        )
        activities.append(
            Activity(
                act,
                _choices(row.get("periods", sorted(period_ids)), "activities.periods", period_ids),
                _choices(row.get("who", sorted(others)), "activities.who", others),
                _int(row.get("weight", 100), "activities.weight", 1, 10000),
            )
        )
    flags = {}
    for name in ("bond_changes", "uses_round"):
        flags[name] = data.get(name, True)
        if not isinstance(flags[name], bool):
            raise PackError(f"offscreen.{name} は true か false にしてください")
    return Offscreen(
        periods=tuple(periods),
        activities=tuple(activities),
        talk=_int(data.get("talk", 1), "offscreen.talk", 0, 5),
        pace=_int(data.get("pace", 100), "offscreen.pace", 0, 300),
        solo=_int(data.get("solo", 100), "offscreen.solo", 0, 10000),
        variety=_int(data.get("variety", 300), "offscreen.variety", 10, 1000),
        chance=_int(data.get("chance", 50), "offscreen.chance", 0, 100),
        **flags,
    )


def _parse_acts(
    value: object, band_ids: set[str], bonds: tuple[Bond, ...], event_ids: list[str]
) -> tuple[Act, ...]:
    bond_ids = {bond.id for bond in bonds}
    statuses = {FREE, *bond_ids, *({TAKEN} if any(bond.exclusive for bond in bonds) else ())}
    items = _items(value, "acts", 2, 60)
    keys = {"id", "label", "hint", "self_delta", "other_delta"}
    optional = {"replies_to", "bands", "statuses", "status_change", "examples", "memory"}
    rows = [_obj(item, "acts の要素", keys, optional) for item in items]
    ids = _unique([_text(row["id"], "acts.id", 50) for row in rows] + event_ids, "acts と events")
    _unique([_text(row["label"], "acts.label", 50) for row in rows], "acts.label")
    acts = []
    for row in rows:
        change = row.get("status_change")
        if change is not None and change not in {*bond_ids, END_BOND}:
            raise PackError(f"status_change が不正です: {change!r}")
        acts.append(
            Act(
                id=row["id"],
                label=row["label"],
                hint=_text(row["hint"], "acts.hint", 300),
                replies_to=_choices(row.get("replies_to", []), "replies_to", ids),
                bands=_choices(row.get("bands", sorted(band_ids)), "acts.bands", band_ids),
                statuses=_choices(row.get("statuses", sorted(statuses)), "acts.statuses", statuses),
                self_delta=_int(row["self_delta"], "self_delta", -100, 100),
                other_delta=_int(row["other_delta"], "other_delta", -100, 100),
                status_change=change,
                examples=tuple(
                    _text(item, "acts.examples", 60)
                    for item in _items(row.get("examples", []), "acts.examples", 0, 5)
                ),
                memory=_memory(row["memory"]) if "memory" in row else "",
            )
        )
    return tuple(acts)


def _parse_cast(value: object) -> tuple[Character, ...]:
    cast = []
    keys = {"id", "name", "personality", "speech", "goal"}
    for item in _items(value, "cast", 2, 20):
        data = _obj(item, "cast の要素", keys, {"is_player", "moods", "never_says"})
        is_player = data.get("is_player", False)
        if not isinstance(is_player, bool):
            raise PackError("is_player は真偽値で指定してください")
        texts = {key: _text(data[key], f"cast.{key}") for key in keys}
        moods = tuple(_text(m, "moods", 100) for m in _items(data.get("moods", []), "moods", 0, 50))
        never = tuple(
            _text(word, "never_says", 20)
            for word in _items(data.get("never_says", []), "never_says", 0, 50)
        )
        cast.append(Character(**texts, is_player=is_player, moods=moods, never_says=never))
    _unique([character.id for character in cast], "cast")
    if sum(character.is_player for character in cast) != 1:
        raise PackError("プレイヤー役はちょうど1人にしてください")
    return tuple(cast)


def _parse_endings(
    value: object, cast_ids: set[str], band_ids: set[str], bond_ids: set[str]
) -> tuple[Ending, ...]:
    endings = []
    for item in _items(value, "endings", 1, 100):
        data = _obj(item, "endings の要素", {"id", "label", "text", "when"})
        when = []
        for raw in _items(data["when"], "endings.when", 0, 20):
            cond = _obj(raw, "endings.when の要素", {"pair"}, {"status", "band"})
            pair = _choices(cond["pair"], "endings.pair", cast_ids)
            if len(pair) != 2 or not ({"status", "band"} & set(cond)):
                raise PackError("endings.when は2人の pair と status か band が必要です")
            if "status" in cond and cond["status"] not in bond_ids:
                raise PackError(f"endings.status が未知の関係です: {cond['status']!r}")
            if "band" in cond and cond["band"] not in band_ids:
                raise PackError(f"endings.band が未知です: {cond['band']!r}")
            when.append(dict(cond))
        endings.append(
            Ending(
                _text(data["id"], "endings.id", 50),
                _text(data["label"], "endings.label", 100),
                _text(data["text"], "endings.text"),
                tuple(when),
            )
        )
    _unique([ending.id for ending in endings], "endings")
    if endings[-1].when:
        raise PackError("最後の結末は条件なし（when が空）にしてください")
    return tuple(endings)


def parse_pack(value: object) -> Pack:
    """JSON 由来の値を検証して ``Pack`` にする。

    Raises:
        PackError: 形式・範囲・参照のどれかが不正な場合。
    """
    data = _obj(
        value,
        "pack",
        {"id", "title", "world", "scene", "flow", "relations", "cast", "acts"}
        | {"odd_replies", "silence", "blocked", "endings"},
        {"events", "offscreen"},
    )
    scene = _obj(data["scene"], "scene", {"id", "name"})
    flow = _obj(data["flow"], "flow", {"tier", "opening", "rounds"}, {"beats", "ending"})
    relations = _obj(data["relations"], "relations", {"initial", "spread", "bands"}, {"bonds"})
    blocked = _obj(data["blocked"], "blocked", {"words", "reply"})
    if flow["tier"] not in TIERS:
        raise PackError(f"flow.tier は {TIERS} のどれかにしてください")
    bands = _parse_bands(relations["bands"])
    band_ids = {band.id for band in bands}
    cast = _parse_cast(data["cast"])
    bonds = _parse_bonds(relations.get("bonds", []))
    events = _parse_events(data.get("events", []))
    acts = _parse_acts(data["acts"], band_ids, bonds, [event.id for event in events])
    offscreen = _parse_offscreen(data.get("offscreen"), cast, band_ids, bonds)
    if offscreen is not None:
        ids = [cue.id for cue in (*acts, *events, *(a.act for a in offscreen.activities))]
        _unique(ids, "acts・events・activities")
    endings = _parse_endings(
        data["endings"], {c.id for c in cast}, band_ids, {bond.id for bond in bonds}
    )
    rounds = _int(flow["rounds"], "flow.rounds", 1, 100)
    beats = []
    for item in _items(flow.get("beats", []), "flow.beats", 0, 50):
        beat = _obj(item, "flow.beats の要素", {"round", "text"})
        beats.append(
            Beat(_int(beat["round"], "beat.round", 1, rounds), _text(beat["text"], "beat.text"))
        )
    fixed = flow.get("ending")
    if fixed is not None and fixed not in {ending.id for ending in endings}:
        raise PackError(f"flow.ending が未知の結末です: {fixed!r}")
    if flow["tier"] == "matsu" and fixed is None:
        raise PackError("松（matsu）では flow.ending が必要です")
    if flow["tier"] in ("matsu", "take") and not beats:
        raise PackError("松・竹では flow.beats（必ず通る場面）が必要です")
    odd = []
    for item in _items(data["odd_replies"], "odd_replies", 1, 10):
        row = _obj(item, "odd_replies の要素", {"id", "label", "hint", "delta"})
        odd.append(
            OddReply(
                _text(row["id"], "odd.id", 50),
                _text(row["label"], "odd.label", 50),
                _text(row["hint"], "odd.hint", 300),
                _int(row["delta"], "odd.delta", -100, 0),
            )
        )
    _unique([row.id for row in odd], "odd_replies")
    words = tuple(_text(w, "blocked.words", 50) for w in _items(blocked["words"], "words", 0, 500))
    pack = Pack(
        id=_text(data["id"], "id", 50),
        title=_text(data["title"], "title", 100),
        world=_text(data["world"], "world", 4000),
        scene_id=_text(scene["id"], "scene.id", 50),
        scene_name=_text(scene["name"], "scene.name", 100),
        opening=_text(flow["opening"], "flow.opening"),
        rounds=rounds,
        tier=flow["tier"],
        beats=tuple(beats),
        fixed_ending=fixed,
        initial_feeling=_int(relations["initial"], "initial", FEELING_MIN, FEELING_MAX),
        initial_spread=_int(relations["spread"], "spread", 0, 50),
        bands=bands,
        cast=cast,
        acts=acts,
        events=events,
        bonds=bonds,
        offscreen=offscreen,
        odd_replies=tuple(odd),
        silence=_text(data["silence"], "silence", 200),
        blocked_words=words,
        blocked_reply=_text(blocked["reply"], "blocked.reply", 200),
        endings=endings,
        raw=data,
    )
    _check_reachable(pack)
    return pack


def _check_reachable(pack: Pack) -> None:
    """どの関係でも、始める行動とその返事が必ず1つ以上あることを確かめる。"""
    for band in pack.bands:
        for status in pack.statuses:
            openers = [
                a
                for a in pack.acts
                if not a.replies_to and band.id in a.bands and status in a.statuses
            ]
            if not openers:
                raise PackError(f"自分から始める行動がありません: {band.id}/{status}")
    for opener in (a for a in pack.acts if not a.replies_to):
        for band in pack.bands:
            for status in pack.statuses:
                if not any(
                    opener.id in a.replies_to and band.id in a.bands and status in a.statuses
                    for a in pack.acts
                ):
                    raise PackError(f"返事がありません: {opener.id} {band.id}/{status}")


def load_pack(path: str | Path) -> Pack:
    """設定パックのファイルを読む。

    Raises:
        PackError: 大きすぎる・JSON でない・内容が不正な場合。
        OSError: ファイルを読めない場合。
    """
    source = Path(path)
    if source.stat().st_size > PACK_BYTES_MAX:
        raise PackError("設定パックが 1 MiB を超えています")
    try:
        data = json.loads(source.read_text(encoding="utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise PackError(f"設定パックを JSON として読めません: {exc}") from exc
    return parse_pack(data)
