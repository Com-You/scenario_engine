"""世界シミュレーションのデータモデルと設定検証。"""

from dataclasses import dataclass, field


class SettingsError(ValueError):
    """設定不正（軸の数が範囲外など）。"""


@dataclass(frozen=True)
class AxisDef:
    """パラメータ軸の定義（好感度・信頼などの向き付き数値）。

    Attributes:
        key: 軸の識別子（effects の対象やUI表示に使う）。
        label: 表示名。
        enabled: 有効かどうか。追加数に上限は無い（有効な軸は1個以上必要）。
        initial: 初期値の中心（0〜100）。
        gate: 変化を許す条件の種別。``None`` はゲート無し（ただし key が
            ``romance`` の場合は従来互換で ``mutual_interest`` とみなす）。
            ``mutual_interest`` は双方の恋愛関心が合致するときだけ変化させる。
    """

    key: str
    label: str
    enabled: bool = True
    initial: int = 50
    gate: str | None = None


@dataclass(frozen=True)
class CharacterDef:
    """キャラ固定設定（公開情報と私的設定を分けて持つ）。

    Attributes:
        id: 識別子。
        name: 表示名。
        gender: 性別表記（恋愛対象判定に使う）。
        personality: 性格の文章。
        speech: 口調の文章。
        goal: 目標の文章。
        forbidden: 禁止事項・触れてはいけないこと。
        is_player: プレイヤー役（自動エージェントが操作する）かどうか。
        romance_interest: 恋愛対象の性別指定。"any"=制限なし、"none"=対象なし。
            それ以外は性別の文字列またはリスト。
        romance_tendency: 恋愛に寄る傾向（0〜100）。ゲート判定に使う。
        sociability: 社交性（0〜100）。行動選択の重みに使う。
        model: LLM役に使うモデル指定（"provider/model" 形式）。空欄は既定モデル。
        catchphrase: 口癖（台詞テンプレートの {a_catch} / {b_catch} に差し込まれる）。
        role: 役割名（監督・選手・マネージャー等。テンプレートの a_role/b_role 条件に使う）。
        first_person: 一人称（台詞テンプレートの {a_first} / {b_first} に差し込まれる）。
        honorific: 相手への呼称（台詞テンプレートの {a_honorific} / {b_honorific} に差し込まれる）。
    """

    id: str
    name: str
    gender: str = "female"
    personality: str = ""
    speech: str = ""
    goal: str = ""
    forbidden: str = ""
    is_player: bool = False
    romance_interest: str | list[str] = "any"
    romance_tendency: int = 20
    sociability: int = 50
    model: str = ""
    catchphrase: str = ""
    role: str = ""
    first_person: str = "私"
    honorific: str = "さん"


@dataclass
class Episode:
    """世界の真実としての出来事（誰もが知っているわけではない）。

    Attributes:
        id: 出来事ID。
        tick: 発生したtick番号。
        day_label: 日の表示。
        slot_label: 時間帯の表示。
        place: 場所。
        kind: 種類（interaction / practice / action など）。
        participants: 参加者ID。
        witnesses: 目撃者ID（参加者を含む）。
        summary: 出来事の要約（世界の真実側の文面）。
        dialogue: 台詞行のリスト（speaker_id と text）。
        effects: 適用した変化量の記録（from_id, to_id, axis, delta）。
    """

    id: int
    tick: int
    day_label: str
    slot_label: str
    place: str
    kind: str
    participants: list[str]
    witnesses: list[str]
    summary: str
    dialogue: list[dict] = field(default_factory=list)
    effects: list[dict] = field(default_factory=list)
    flags: list[str] = field(default_factory=list)


@dataclass
class CharacterMemory:
    """キャラごとの分離された記憶（知っていることだけを持つ）。

    Attributes:
        witnessed: 自分が目撃・参加した出来事ID。
        heard: 伝聞で知った出来事ID（出典は episode の dialogue 側に残る）。
    """

    witnessed: list[int] = field(default_factory=list)
    heard: list[int] = field(default_factory=list)
    witnessed_set: set[int] = field(default_factory=set, init=False, repr=False)
    heard_set: set[int] = field(default_factory=set, init=False, repr=False)

    def __post_init__(self) -> None:
        """所属判定用の集合をリストから作る。"""
        self.witnessed_set = set(self.witnessed)
        self.heard_set = set(self.heard)


def validate_axes(axes: list[AxisDef]) -> list[AxisDef]:
    """軸の有効数を検証し、有効な軸だけを返す。

    Args:
        axes: 全軸定義。

    Returns:
        enabled な軸のリスト（順序は入力順。先頭が primary）。

    Raises:
        SettingsError: 有効な軸が0個、key/label が空、または key が重複。
    """
    keys = [a.key for a in axes]
    if len(set(keys)) != len(keys):
        raise SettingsError("パラメータ軸の key が重複しています")
    if any(not a.key.strip() or not a.label.strip() for a in axes):
        raise SettingsError("パラメータ軸の key と名前は空にできません")
    enabled = [a for a in axes if a.enabled]
    if len(enabled) < 1:
        raise SettingsError("パラメータ軸は1個以上有効にしてください（追加数に上限はありません）")
    return enabled


def romance_allowed(a: CharacterDef, b: CharacterDef) -> bool:
    """A→B の恋愛要素が設定上許されるか（双方向の関心が必要）。

    Args:
        a: 関心を持つ側。
        b: 対象側。

    Returns:
        両者の romance_interest が互いに合致する場合 True。
    """

    def interested(src: CharacterDef, dst: CharacterDef) -> bool:
        interest = src.romance_interest
        if interest == "none":
            return False
        if interest == "any":
            return True
        if isinstance(interest, list):
            return dst.gender in interest
        return dst.gender == interest

    return interested(a, b) and interested(b, a)
