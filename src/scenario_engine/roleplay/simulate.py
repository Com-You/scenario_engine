"""役ごとに別のLLMが演じ、共有の世界で物語を1周ずつ進める。

LLM が決めるのは「どの行動を、誰に、どんな言葉で」だけ。選べる行動の範囲と
関係の変化はプログラムが決める。各役には本人の設定と気持ち、聞こえた会話だけを
渡し、他の役の内心や目標は渡さない。
"""

from __future__ import annotations

import random
import re
import unicodedata
from dataclasses import dataclass

from scenario_engine.roleplay.llm import ChatModel, ModelError
from scenario_engine.roleplay.pack import Act, Activity, Offscreen, Pack
from scenario_engine.roleplay.state import RelationState

LINE_MIN = 2
LINE_MAX = 60
HISTORY_LINES = 6
ATTEMPTS = 3
# 一度に見せる選択肢の数。毎回ちがう一部だけを見せ、同じ行動ばかり選ぶ偏りを防ぐ
OPTIONS_SHOWN = 6
# 別行動で見せる数。起こりやすさの重みで抽選し、同じ過ごし方ばかりになるのを防ぐ
ACTIVITIES_SHOWN = 3
EVENT_CHANCE = 0.5
# 他の周と混ぜたときに話が合わなくなる、その場限りの言及
_CONTEXT_BOUND = re.compile(r"さっき|先ほど|昨日|この前|この間|先週|前に言|前にも|また今度")
# 日本語では使わない簡体字（小型モデルが混ぜることがある）
_NOT_JAPANESE = re.compile(
    "[间门关说时东车见变让长险种谁值侧电话热动发图样务实经对这个们为从无开现进过还语边"
    "达运选单义产亲亿仅仓击带导处头报标权气汉吗兴战户扫扩据择显晓术杀杂风飞马鱼鸟龙，；你她很没呢吧"
    "\uac00-\ud7a3\u0400-\u04ff]"
)
_KANA = re.compile(r"[ぁ-んァ-ヶ]")
_UNWANTED = re.compile(r"[A-Za-z{}\[\]<>/\\_\"“”\n\r]")


@dataclass(frozen=True)
class Move:
    """役が選んだ1つの発言・行動。"""

    act: Act
    target: str
    text: str


def normalize(text: str) -> str:
    """禁止語の照合用に、表記の揺れと空白を取り除く。"""
    return re.sub(r"\s+", "", unicodedata.normalize("NFKC", text)).lower()


def clean_line(text: object, speaker_name: str = "") -> str:
    """前後の空白・「名前：」の前置き・かぎ括弧を外す。文字列でなければ空文字を返す。"""
    if not isinstance(text, str):
        return ""
    stripped = text.strip()
    if speaker_name:
        stripped = re.sub(rf"^{re.escape(speaker_name)}\s*[:：]\s*", "", stripped)
    if stripped.startswith("「") and stripped.endswith("」") and stripped.count("「") == 1:
        stripped = stripped[1:-1].strip()
    return stripped


def line_problem(pack: Pack, speaker: str, target: str, text: str) -> str | None:
    """候補として使えない理由を返す。使えるなら None。"""
    if not LINE_MIN <= len(text) <= LINE_MAX:
        return "length"
    if _NOT_JAPANESE.search(text) or not _KANA.search(text) or _UNWANTED.search(text):
        return "not_japanese"
    if _CONTEXT_BOUND.search(text):
        return "context_bound"
    if any(normalize(word) in normalize(text) for word in pack.blocked_words):
        return "blocked"
    if any(text.startswith(c.name) for c in pack.cast if c.id != target):
        return "wrong_name"
    if any(word in text for word in pack.character(speaker).never_says):
        return "out_of_character"
    labels = [act.label for act in pack.acts] + [odd.label for odd in pack.odd_replies]
    if text in labels or any(len(label) >= 5 and label in text for label in labels):
        return "repeats_instruction"
    if any(
        f"「{act.label}」" in text or act.hint in text or text in act.examples for act in pack.acts
    ):
        return "repeats_instruction"
    return None


def _system_prompt(pack: Pack, speaker: str, mood: str) -> str:
    me = pack.character(speaker)
    others = "、".join(c.name for c in pack.cast if c.id != speaker)
    return (
        f"あなたは物語の登場人物「{me.name}」を演じる。{me.name}として考え、日本語だけで話す。\n"
        f"世界: {pack.world}\n性格: {me.personality}\n話し方: {me.speech}\n目標: {me.goal}\n"
        + (f"今日の気分: {mood}\n" if mood else "")
        + f"ほかの登場人物: {others}\n"
        "決まり: 台詞は声に出す言葉だけを40文字以内で書き、自分の名前を前に付けない。"
        "過去の出来事や、ここに無い固有名詞は出さない。性的・差別的な内容は書かない。"
        "選んだ行動と台詞の意味を必ず一致させる。JSONだけを返す。"
    )


class RoleActor:
    """役1つと、その役だけを担当するモデル。"""

    def __init__(self, pack: Pack, role_id: str, model: ChatModel) -> None:
        """担当する役とモデルを決める。"""
        self.pack = pack
        self.role_id = role_id
        self.model = model
        self.rejected: dict[str, int] = {}

    def choose(
        self,
        options: list[tuple[Act, str]],
        state: RelationState,
        history: list[dict],
        rng: random.Random,
        mood: str = "",
    ) -> Move | None:
        """選択肢から行動を1つ選び、台詞を書く。使える応答が無ければ None。

        Args:
            options: 選べる（行動, 相手）の組。並びは偏りを避けるため混ぜて見せる。
            state: 今の関係。本人の気持ちだけを読む。
            history: 本人に聞こえた会話。
            rng: この周の乱数。
            mood: 今日の気分。
        """
        shown = list(options)
        rng.shuffle(shown)
        shown = shown[:OPTIONS_SHOWN]
        user = self._user_prompt(shown, state, history)
        schema = {
            "type": "object",
            "properties": {
                "n": {"type": "integer", "enum": list(range(1, len(shown) + 1))},
                "text": {"type": "string"},
            },
            "required": ["n", "text"],
        }
        system = _system_prompt(self.pack, self.role_id, mood)
        for _ in range(ATTEMPTS):
            try:
                data = self.model.ask(system, user, schema)
            except ModelError:
                self._reject("model_error")
                continue
            number = data.get("n")
            if (
                not isinstance(number, int)
                or isinstance(number, bool)
                or not 1 <= number <= len(shown)
            ):
                self._reject("bad_number")
                continue
            act, target = shown[number - 1]
            text = clean_line(data.get("text"), self.pack.character(self.role_id).name)
            problem = line_problem(self.pack, self.role_id, target, text)
            if problem is not None:
                self._reject(problem)
                continue
            return Move(act, target, text)
        return None

    def choose_activity(
        self,
        options: list[tuple[Activity, str]],
        state: RelationState,
        history: list[dict],
        rng: random.Random,
        *,
        period: str,
        solo: bool,
        mood: str = "",
    ) -> tuple[Act, str] | None:
        """プレイヤーのいない間に、誰と何をするかを選ぶ。一人で過ごすなら None。"""
        left = list(options)
        shown: list[tuple[Act, str]] = []
        while left and len(shown) < ACTIVITIES_SHOWN:
            weights = [activity.weight for activity, _ in left]
            index = rng.choices(range(len(left)), weights)[0]
            activity, to = left.pop(index)
            shown.append((activity.act, to))
        lines = [
            *self._situation(state, history),
            f"今は{period}の自由な時間。性格と気持ちに合う過ごし方を1つ選ぶ:",
        ]
        for number, (act, target) in enumerate(shown, 1):
            lines.append(
                f"{number}. {self.pack.character(target).name}と: {act.label}（{act.hint}）"
            )
        if solo:
            lines.append("0. 一人で過ごす")
        lines.append('形式: {"n": 番号}')
        numbers = list(range(0 if solo else 1, len(shown) + 1))
        schema = {
            "type": "object",
            "properties": {"n": {"type": "integer", "enum": numbers}},
            "required": ["n"],
        }
        system = _system_prompt(self.pack, self.role_id, mood)
        for _ in range(ATTEMPTS):
            try:
                picked = self.model.ask(system, "\n".join(lines), schema).get("n")
            except ModelError:
                self._reject("model_error")
                continue
            if not isinstance(picked, int) or isinstance(picked, bool) or picked not in numbers:
                self._reject("bad_number")
                continue
            return shown[picked - 1] if picked else None
        return None

    def _reject(self, reason: str) -> None:
        self.rejected[reason] = self.rejected.get(reason, 0) + 1

    def _situation(self, state: RelationState, history: list[dict]) -> list[str]:
        """本人の気持ちと、本人に聞こえた会話。"""
        labels = {band.id: band.label for band in self.pack.bands}
        lines = [f"場面: {self.pack.scene_name}。{self.pack.opening}", "あなたの気持ち:"]
        for other in self.pack.cast:
            if other.id == self.role_id:
                continue
            band = labels[state.band(self.role_id, other.id)]
            status = self.pack.status_label(state.status(self.role_id, other.id))
            lines.append(f"- {other.name}: {band}。{status}")
        lines.append("ここまでの会話:")
        recent = history[-HISTORY_LINES:]
        lines += [self._history_line(item) for item in recent] or ["（まだ誰も話していない）"]
        return lines

    def _user_prompt(
        self, shown: list[tuple[Act, str]], state: RelationState, history: list[dict]
    ) -> str:
        lines = self._situation(state, history)
        lines.append("次の行動を1つ選び、その台詞を書く:")
        for number, (act, target) in enumerate(shown, 1):
            name = self.pack.character(target).name
            lines.append(f"{number}. {name}に対して「{act.label}」: {act.hint}")
            if len(shown) == 1:
                lines.append(f"この台詞だけを読んだ人にも「{act.label}」だと伝わるよう、")
                lines.append("驚きや相づちだけで終わらせず、はっきり言葉にする。")
                if act.examples:
                    examples = "".join(f"「{text}」" for text in act.examples)
                    lines.append(f"意味の例（同じ文は使わず、自分の話し方で書く）: {examples}")
        lines.append('形式: {"n": 番号, "text": "台詞"}')
        return "\n".join(lines)

    def _history_line(self, item: dict) -> str:
        if item["kind"] in ("beat", "event"):
            return f"（{item['text']}）"
        speaker = self.pack.character(item["speaker"]).name
        target = self.pack.character(item["to"]).name
        return f"{speaker}→{target}: {item['text']}"


def run_once(pack: Pack, actors: dict[str, RoleActor], seed: int) -> dict:
    """物語を始まりから結末まで1周進め、記録を返す。

    Args:
        pack: 設定パック。
        actors: 役IDごとの演者。全役が必要。
        seed: 初期の関係・順番・気分を決める乱数の種。

    Returns:
        JSON 化できる周の記録（出来事の列、始まりと終わりの関係、結末）。
    """
    if set(actors) != {c.id for c in pack.cast}:
        raise ValueError("actors は全役ぶん必要です")
    rng = random.Random(seed)
    state = RelationState(pack, rng)
    moods = {c.id: rng.choice(c.moods) if c.moods else "" for c in pack.cast}
    record: dict = {
        "pack": pack.id,
        "scene": pack.scene_id,
        "seed": seed,
        "models": {role: actor.model.name for role, actor in actors.items()},
        "moods": moods,
        "start": state.snapshot(),
        "events": [],
    }
    events: list[dict] = record["events"]
    order: list[str] = []
    for round_number in range(1, pack.rounds + 1):
        for beat in pack.active_beats:
            if beat.round == round_number:
                events.append({"kind": "beat", "round": round_number, "text": beat.text})
        if pack.events and rng.random() < EVENT_CHANCE:
            _play_event(pack, actors, state, events, rng, moods, round_number)
        if pack.offscreen and rng.random() * 100 < pack.offscreen.chance:
            _pass_time(pack, pack.offscreen, actors, state, events, rng, moods, round_number)
        if not order:
            order = [c.id for c in pack.cast]
            rng.shuffle(order)
        speaker = order.pop()
        openers = [
            (act, c.id)
            for c in pack.cast
            if c.id != speaker
            for act in state.allowed(speaker, c.id, None)
        ]
        move = _turn(actors[speaker], openers, state, events, rng, moods[speaker], round_number)
        if move is None:
            continue
        replies = [(act, speaker) for act in state.allowed(move.target, speaker, move.act.id)]
        _turn(
            actors[move.target],
            replies,
            state,
            events,
            rng,
            moods[move.target],
            round_number,
            previous=move.act.id,
        )
    record["end"] = state.snapshot()
    record["ending"] = state.ending().id
    return record


def _pass_time(
    pack: Pack,
    rule: Offscreen,
    actors: dict[str, RoleActor],
    state: RelationState,
    events: list[dict],
    rng: random.Random,
    moods: dict[str, str],
    round_number: int,
) -> None:
    """プレイヤーのいない時間を1つ進める。ほかの役が、それぞれ誰と何をするかを選ぶ。"""
    period = rng.choice(rule.periods)
    for _ in range(period.moves):
        free = [c.id for c in pack.cast if not c.is_player]
        rng.shuffle(free)
        while free:
            source = free.pop()
            options = [
                (item, to) for to in free for item in state.activities(source, to, period.id)
            ]
            if not options:
                continue
            chosen = actors[source].choose_activity(
                options,
                state,
                _heard(events, source),
                rng,
                period=period.label,
                solo=rng.random() * (rule.solo + 100) < rule.solo,
                mood=moods[source],
            )
            if chosen is None:
                continue
            act, target = chosen
            free.remove(target)
            _spend_time(pack, rule, actors, state, events, rng, moods, round_number, source, chosen)


def _spend_time(
    pack: Pack,
    rule: Offscreen,
    actors: dict[str, RoleActor],
    state: RelationState,
    events: list[dict],
    rng: random.Random,
    moods: dict[str, str],
    round_number: int,
    source: str,
    chosen: tuple[Act, str],
) -> None:
    """2人で行動し、そのあと会話を交わす。2人以外には聞こえない。"""
    act, target = chosen
    names = {"from": pack.character(source).name, "to": pack.character(target).name}
    present = [source, target]
    events.append(
        {
            "kind": "event",
            "round": round_number,
            "speaker": source,
            "to": target,
            "act": act.id,
            "text": act.memory.format(**names),
            "present": present,
        }
    )
    state.apply(source, target, act, offscreen=True)
    first, second = target, source
    for _ in range(rule.talk):
        openers = [(a, second) for a in state.allowed(first, second, None, offscreen=True)]
        move = _turn(
            actors[first], openers, state, events, rng, moods[first], round_number, present=present
        )
        if move is None:
            return
        replies = [(a, first) for a in state.allowed(second, first, move.act.id, offscreen=True)]
        if replies:
            _turn(
                actors[second],
                replies,
                state,
                events,
                rng,
                moods[second],
                round_number,
                previous=move.act.id,
                present=present,
            )
        first, second = second, first


def _heard(events: list[dict], role_id: str) -> list[dict]:
    """その役に聞こえた出来事。``present`` がある出来事は、その場にいた役だけが知る。"""
    return [
        event
        for event in events
        if event["kind"] != "skip" and role_id in event.get("present", [role_id])
    ]


def _play_event(
    pack: Pack,
    actors: dict[str, RoleActor],
    state: RelationState,
    events: list[dict],
    rng: random.Random,
    moods: dict[str, str],
    round_number: int,
) -> None:
    """ゲーム側の出来事を1つ起こし、された側に反応させる。"""
    event = rng.choice(pack.events)
    source, target = rng.sample([c.id for c in pack.cast], 2)
    names = {"from": pack.character(source).name, "to": pack.character(target).name}
    events.append(
        {
            "kind": "event",
            "round": round_number,
            "speaker": source,
            "to": target,
            "act": event.id,
            "text": event.memory.format(**names),
        }
    )
    state.apply(source, target, event)
    replies = [(act, source) for act in state.allowed(target, source, event.id)]
    if replies:
        mood = moods[target]
        _turn(actors[target], replies, state, events, rng, mood, round_number, previous=event.id)


def _turn(
    actor: RoleActor,
    options: list[tuple[Act, str]],
    state: RelationState,
    events: list[dict],
    rng: random.Random,
    mood: str,
    round_number: int,
    previous: str | None = None,
    present: list[str] | None = None,
) -> Move | None:
    move = actor.choose(options, state, _heard(events, actor.role_id), rng, mood)
    if move is None:
        events.append({"kind": "skip", "round": round_number, "speaker": actor.role_id})
        return None
    events.append(
        {
            "kind": "line",
            "round": round_number,
            "speaker": actor.role_id,
            "to": move.target,
            "act": move.act.id,
            "previous": previous,
            "band": state.band(actor.role_id, move.target),
            "status": state.status(actor.role_id, move.target),
            "text": move.text,
            "model": actor.model.name,
        }
        | ({"present": present} if present else {})
    )
    state.apply(actor.role_id, move.target, move.act, offscreen=present is not None)
    return move
