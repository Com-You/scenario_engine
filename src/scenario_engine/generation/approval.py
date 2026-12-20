"""承認ストア（approvals.json が正本）と承認済み候補 chunk の生成・読込。

未承認・却下の候補は承認済み chunk に入らない。承認操作は冪等で、逆操作は
``GenerationError`` にする。approvals.json を temp→replace で保存した後に
承認済み候補を 1 MiB 以下の連番 chunk へ再生成する。読込時は chunk の連番・
ID 集合・件数に加え、各候補の内容が approvals.json の承認済み候補と完全一致
することを検証する。
"""

from __future__ import annotations

import codecs
import copy
import json
import os
import re
import tempfile
from collections.abc import Callable, Iterable
from pathlib import Path
from typing import TypeGuard

from scenario_engine.generation.models import GenerationError, GenerationPack
from scenario_engine.pool.candidate import Candidate, CandidateError
from scenario_engine.pool.pool import POOL_MAX, load_candidates

APPROVALS_FILE_NAME = "approvals.json"
APPROVALS_MAX_BYTES = 5 * 1024 * 1024
CHUNK_MAX_BYTES = 1024 * 1024
CHUNK_PREFIX = "approved_candidates-"
MAX_ITEMS = 1000
STATUS_VALUES = ("pending", "approved", "rejected")
REJECT_REASONS = frozenset({"human_reject", "schema", "duplicate_lines", "forbidden"})

_STATE_KEYS = frozenset({"next_id", "items"})
_ITEM_KEYS = frozenset({"id", "request_id", "candidate", "status", "reason"})
_CHUNK_NAME_PATTERN = re.compile(r"^approved_candidates-([0-9]{3})\.json$")


class ApprovalStore:
    """承認待ち候補の正本（approvals.json）と承認済み chunk を管理する。

    Attributes:
        run_dir: 実行ディレクトリ。
    """

    def __init__(
        self,
        run_dir: str | Path,
        request_ids: Iterable[str],
        pack: GenerationPack,
        max_items: int = MAX_ITEMS,
    ) -> None:
        """引数を検証し、既存の approvals.json があれば読み込む。

        初期化時点では新規ファイルを作成しない。

        Args:
            run_dir: 実行ディレクトリ。
            request_ids: 既知のリクエストID列（重複要素は許容）。
            pack: candidate の participants / 軸検証に使う生成パック。
            max_items: 保持できる最大件数（1〜1000）。

        Raises:
            GenerationError: 引数不正、既存 approvals.json の読込・検証失敗の場合。
        """
        self.run_dir = _require_run_dir(run_dir)
        if not isinstance(pack, GenerationPack):
            raise GenerationError("pack は GenerationPack で指定してください")
        if not _is_int(max_items) or not 1 <= max_items <= MAX_ITEMS:
            raise GenerationError(f"max_items は 1〜{MAX_ITEMS} の整数で指定してください")
        self._request_ids = _require_request_ids(request_ids)
        self._pack = pack
        self._max_items = max_items
        self._cast_ids = frozenset(member.id for member in pack.cast)
        self._axis_keys = frozenset(axis.key for axis in pack.axes)
        self._next_id = 1
        self._items: list[dict] = []
        approvals_path = self.run_dir / APPROVALS_FILE_NAME
        if approvals_path.exists() or approvals_path.is_symlink():
            data = _load_json_file(approvals_path, "approvals.json", APPROVALS_MAX_BYTES)
            self.from_state(data)

    def to_state(self) -> dict:
        """JSON 化可能な状態の深いコピーを返す。

        Returns:
            ``{"next_id": int, "items": [...]}`` の辞書。
        """
        return {"next_id": self._next_id, "items": copy.deepcopy(self._items)}

    def from_state(self, data: object) -> None:
        """状態を検証し、全件成功時のみ内部状態を置き換える。

        Args:
            data: ``to_state`` が返す形式の辞書。

        Raises:
            GenerationError: 型・キー・値域・一意性・candidate 検証のいずれかに
                違反した場合。失敗時は以前の状態を保つ。
        """
        next_id, items = _parse_state(
            data,
            max_items=self._max_items,
            request_ids=self._request_ids,
            validate_candidate=self._validate_candidate,
        )
        self._next_id = next_id
        self._items = items

    def add_pending(self, request_id: str, candidate: Candidate) -> None:
        """候補を pending として追加し、正本と chunk を保存する。

        Args:
            request_id: 既知で未使用のリクエストID（非空文字列）。
            candidate: 追加する検証済み候補。

        Raises:
            GenerationError: request_id 不正・既使用・候補不正・容量超過・
                保存失敗の場合。
        """
        if not isinstance(request_id, str) or not request_id.strip():
            raise GenerationError("request_id は空でない文字列で指定してください")
        if request_id not in self._request_ids:
            raise GenerationError("request_id が既知のリクエストIDにありません")
        if any(item["request_id"] == request_id for item in self._items):
            raise GenerationError("request_id は既に使用されています")
        if not isinstance(candidate, Candidate):
            raise GenerationError("candidate は Candidate で指定してください")
        candidate_data = self._validate_candidate(candidate.to_dict())
        if len(self._items) >= self._max_items:
            raise GenerationError(f"承認待ちは最大{self._max_items}件です")
        new_item = {
            "id": self._next_id,
            "request_id": request_id,
            "candidate": candidate_data,
            "status": "pending",
            "reason": "",
        }
        self._commit(self._next_id + 1, [*self._items, new_item])

    def approve(self, item_id: int) -> None:
        """pending の項目を承認する（承認済みの再実行は no-op）。

        Args:
            item_id: 項目ID（1以上の整数・bool 不可）。

        Raises:
            GenerationError: item_id 不正・不存在・却下済み・保存失敗の場合。
        """
        target_id = _require_item_id(item_id)
        item = self._find_item(target_id)
        status = item["status"]
        if status == "approved":
            return
        if status == "rejected":
            raise GenerationError("却下済みの項目は承認できません")
        updated = {**item, "status": "approved", "reason": ""}
        new_items = [updated if current is item else current for current in self._items]
        self._commit(self._next_id, new_items)

    def reject(self, item_id: int, reason: str) -> None:
        """pending の項目を却下する（同じ理由の再実行は no-op）。

        Args:
            item_id: 項目ID（1以上の整数・bool 不可）。
            reason: 却下理由（``human_reject`` / ``schema`` / ``duplicate_lines`` /
                ``forbidden`` のいずれか）。

        Raises:
            GenerationError: item_id・reason 不正、不存在、承認済み、
                異なる理由での再却下、保存失敗の場合。
        """
        target_id = _require_item_id(item_id)
        if not isinstance(reason, str) or reason not in REJECT_REASONS:
            raise GenerationError("却下理由が語彙外です")
        item = self._find_item(target_id)
        status = item["status"]
        if status == "approved":
            raise GenerationError("承認済みの項目は却下できません")
        if status == "rejected":
            if item["reason"] == reason:
                return
            raise GenerationError("異なる理由で却下済みの項目は変更できません")
        updated = {**item, "status": "rejected", "reason": reason}
        new_items = [updated if current is item else current for current in self._items]
        self._commit(self._next_id, new_items)

    def sync(self) -> None:
        """現在の状態を approvals.json へ保存し、承認済み chunk を再生成する。

        Raises:
            GenerationError: 保存・chunk 再生成に失敗した場合。
        """
        self._save_approvals()
        self._regenerate_chunks()

    def _find_item(self, item_id: int) -> dict:
        """項目IDに対応する項目を返す（不存在は GenerationError）。"""
        for item in self._items:
            if item["id"] == item_id:
                return item
        raise GenerationError("指定された項目IDが存在しません")

    def _validate_candidate(self, data: object) -> dict:
        """candidate を復元・検証し、pack との整合も確認して辞書を返す。

        Raises:
            GenerationError: candidate が不正、または pack の cast / 軸と
                整合しない場合。メッセージに入力の生値は含めない。
        """
        try:
            candidate = Candidate.from_dict(data)
        except CandidateError as exc:
            raise GenerationError("candidate が不正です") from exc
        except RecursionError as exc:
            raise GenerationError("candidate のネストが深すぎます") from exc
        for participant in candidate.participants:
            if participant not in self._cast_ids:
                raise GenerationError("candidate.participants に pack.cast にない ID があります")
        conditions = candidate.conditions
        relationship = conditions.get("relationship") if isinstance(conditions, dict) else None
        if relationship is not None:
            if not isinstance(relationship, dict):
                raise GenerationError("candidate.conditions.relationship が不正です")
            axis = relationship.get("axis")
            if not isinstance(axis, str) or axis not in self._axis_keys:
                raise GenerationError("candidate の relationship 軸が pack.axes にありません")
        return candidate.to_dict()

    def _commit(self, next_id: int, items: list[dict]) -> None:
        """状態を更新して保存する（保存失敗時は元の状態へ戻す）。"""
        old_next_id = self._next_id
        old_items = self._items
        self._next_id = next_id
        self._items = items
        try:
            self._save_approvals()
        except GenerationError:
            self._next_id = old_next_id
            self._items = old_items
            raise
        self._regenerate_chunks()

    def _save_approvals(self) -> None:
        """状態を approvals.json へ temp→replace で保存する。"""
        try:
            payload = json.dumps(self.to_state(), ensure_ascii=False).encode("utf-8")
        except (TypeError, ValueError) as exc:
            raise GenerationError("approvals.json を JSON に変換できません") from exc
        if len(payload) > APPROVALS_MAX_BYTES:
            raise GenerationError(f"approvals.json が {APPROVALS_MAX_BYTES} バイトを超えています")
        _atomic_write_bytes(self.run_dir / APPROVALS_FILE_NAME, payload)

    def _regenerate_chunks(self) -> None:
        """承認済み候補を id 昇順で連番 chunk に書き出し、不要な旧 chunk を削除する。"""
        approved = sorted(
            (item for item in self._items if item["status"] == "approved"),
            key=lambda item: item["id"],
        )
        chunks = _split_candidate_chunks([item["candidate"] for item in approved])
        written: set[str] = set()
        for index, chunk in enumerate(chunks):
            name = f"{CHUNK_PREFIX}{index:03d}.json"
            try:
                payload = json.dumps({"candidates": chunk}, ensure_ascii=False).encode("utf-8")
            except (TypeError, ValueError) as exc:
                raise GenerationError("承認済み chunk を JSON に変換できません") from exc
            if len(payload) > CHUNK_MAX_BYTES:
                raise GenerationError(f"承認済み chunk が {CHUNK_MAX_BYTES} バイトを超えています")
            _atomic_write_bytes(self.run_dir / name, payload)
            written.add(name)
        try:
            entries = list(self.run_dir.glob(f"{CHUNK_PREFIX}*.json"))
        except OSError as exc:
            raise GenerationError("承認済み chunk の一覧を取得できません") from exc
        for entry in entries:
            if entry.name in written:
                continue
            try:
                if entry.is_file() or entry.is_symlink():
                    entry.unlink()
            except OSError as exc:
                raise GenerationError("不要な承認済み chunk を削除できません") from exc


def load_approved_candidates(run_dir: str | Path) -> list[Candidate]:
    """承認済み chunk を連番順に読み込み、検証済みの候補列を返す。

    approvals.json の構造と承認済み ID 集合を検証し、chunk の連番・欠番・
    ID 重複・総件数・承認集合との一致に加え、各候補の内容が approvals.json の
    承認済み候補（正準辞書）と完全一致することを確認する。承認済み項目間で
    candidate.id が重複している場合も拒否する。

    Args:
        run_dir: 実行ディレクトリ。

    Returns:
        承認済み候補のリスト（chunk 連番順・JSON の並び順）。

    Raises:
        GenerationError: approvals.json 不在・不正、chunk の連番不正・欠番、
            ID 重複・件数超過・承認集合不一致・内容不一致、候補検証失敗の場合。
            いずれのメッセージにも入力の生値は含めない。
    """
    directory = _require_run_dir(run_dir)
    approvals_path = directory / APPROVALS_FILE_NAME
    if not (approvals_path.exists() or approvals_path.is_symlink()):
        raise GenerationError(f"{APPROVALS_FILE_NAME} が存在しません")
    data = _load_json_file(approvals_path, APPROVALS_FILE_NAME, APPROVALS_MAX_BYTES)
    _next_id, items = _parse_state(
        data,
        max_items=MAX_ITEMS,
        request_ids=None,
        validate_candidate=None,
    )
    approved = [item for item in items if item["status"] == "approved"]
    approved_ids = [item["candidate"]["id"] for item in approved]
    if len(set(approved_ids)) != len(approved_ids):
        raise GenerationError("approvals.json の承認済み候補 ID が重複しています")
    approved_by_id = {item["candidate"]["id"]: item["candidate"] for item in approved}
    approved_id_set = set(approved_ids)
    try:
        entries = list(directory.glob(f"{CHUNK_PREFIX}*.json"))
    except OSError as exc:
        raise GenerationError("承認済み chunk の一覧を取得できません") from exc
    numbered: list[tuple[int, Path]] = []
    for entry in entries:
        match = _CHUNK_NAME_PATTERN.fullmatch(entry.name)
        if match is None:
            continue
        numbered.append((int(match.group(1)), entry))
    numbered.sort(key=lambda pair: pair[0])
    numbers = [number for number, _entry in numbered]
    if numbers != list(range(len(numbers))):
        raise GenerationError("承認済み chunk の連番が欠番または飛び番です")
    loaded: list[Candidate] = []
    seen: set[str] = set()
    for _number, entry in numbered:
        try:
            chunk = load_candidates(entry)
        except CandidateError as exc:
            raise GenerationError("承認済み chunk を読み込めません") from exc
        for candidate in chunk:
            if candidate.id in seen:
                raise GenerationError("承認済み chunk に候補 ID の重複があります")
            seen.add(candidate.id)
            expected = approved_by_id.get(candidate.id)
            if expected is None:
                raise GenerationError("承認済み chunk が approvals.json の承認集合と一致しません")
            if candidate.to_dict() != expected:
                raise GenerationError(
                    "承認済み chunk の内容が approvals.json の承認済み候補と一致しません"
                )
            loaded.append(candidate)
        if len(loaded) > POOL_MAX:
            raise GenerationError(f"承認済み候補は最大{POOL_MAX}件にしてください")
    if not numbered:
        if approved:
            raise GenerationError("承認済み候補がありますが chunk がありません")
        return []
    if set(seen) != approved_id_set or len(loaded) != len(approved_ids):
        raise GenerationError("承認済み chunk が approvals.json の承認集合と一致しません")
    return loaded


def _is_int(value: object) -> TypeGuard[int]:
    """bool を除く整数かどうか。"""
    return isinstance(value, int) and not isinstance(value, bool)


def _require_run_dir(run_dir: object) -> Path:
    """run_dir を検証して Path へ変換する。"""
    if not isinstance(run_dir, (str, Path)) or (isinstance(run_dir, str) and not run_dir.strip()):
        raise GenerationError("run_dir はパス文字列または Path で指定してください")
    return Path(run_dir)


def _require_request_ids(request_ids: object) -> frozenset[str]:
    """request_ids を検証し、重複を除いた集合を返す。"""
    if isinstance(request_ids, (str, bytes)) or not isinstance(request_ids, Iterable):
        raise GenerationError("request_ids は文字列の集合で指定してください")
    ids: set[str] = set()
    for item in request_ids:
        if not isinstance(item, str) or not item.strip():
            raise GenerationError("request_ids の要素は空でない文字列で指定してください")
        ids.add(item)
    return frozenset(ids)


def _require_item_id(item_id: object) -> int:
    """item_id（1以上の整数・bool 不可）を検証して返す。"""
    if not _is_int(item_id) or item_id < 1:
        raise GenerationError("item_id は1以上の整数で指定してください")
    return item_id


def _parse_state(
    data: object,
    *,
    max_items: int,
    request_ids: frozenset[str] | None,
    validate_candidate: Callable[[object], dict] | None,
) -> tuple[int, list[dict]]:
    """承認状態を一括検証し、``(next_id, items)`` を返す。"""
    if not isinstance(data, dict):
        raise GenerationError("approvals: オブジェクトで指定してください")
    if set(data) != _STATE_KEYS:
        raise GenerationError("approvals: キーは next_id と items のみにしてください")
    next_id = data["next_id"]
    if not _is_int(next_id) or next_id < 1:
        raise GenerationError("approvals.next_id は1以上の整数で指定してください")
    raw_items = data["items"]
    if not isinstance(raw_items, list):
        raise GenerationError("approvals.items はリストで指定してください")
    if len(raw_items) > max_items:
        raise GenerationError(f"approvals.items は最大{max_items}件にしてください")
    items: list[dict] = []
    seen_ids: set[int] = set()
    seen_request_ids: set[str] = set()
    for index, raw in enumerate(raw_items):
        label = f"approvals.items[{index}]"
        if not isinstance(raw, dict):
            raise GenerationError(f"{label} はオブジェクトで指定してください")
        if set(raw) != _ITEM_KEYS:
            raise GenerationError(f"{label} のキーが不正です")
        item_id = raw["id"]
        if not _is_int(item_id) or item_id < 1:
            raise GenerationError(f"{label}.id は1以上の整数で指定してください")
        if item_id in seen_ids:
            raise GenerationError(f"{label}.id が重複しています")
        seen_ids.add(item_id)
        request_id = raw["request_id"]
        if not isinstance(request_id, str) or not request_id.strip():
            raise GenerationError(f"{label}.request_id は空でない文字列で指定してください")
        if request_ids is not None and request_id not in request_ids:
            raise GenerationError(f"{label}.request_id が既知のリクエストIDにありません")
        if request_id in seen_request_ids:
            raise GenerationError(f"{label}.request_id が重複しています")
        seen_request_ids.add(request_id)
        status = raw["status"]
        if not isinstance(status, str) or status not in STATUS_VALUES:
            raise GenerationError(f"{label}.status が不正です")
        reason = _validate_reason(status, raw["reason"], label)
        if validate_candidate is not None:
            candidate_data = validate_candidate(raw["candidate"])
        else:
            candidate_data = _validate_candidate_basic(raw["candidate"], label)
        items.append(
            {
                "id": item_id,
                "request_id": request_id,
                "candidate": candidate_data,
                "status": status,
                "reason": reason,
            }
        )
    if items:
        max_id = max(item["id"] for item in items)
        if next_id < max_id + 1:
            raise GenerationError("approvals.next_id は最大 id + 1 以上にしてください")
    return next_id, items


def _validate_reason(status: str, reason: object, label: str) -> str:
    """status と reason の整合を検証して reason を返す。"""
    if not isinstance(reason, str):
        raise GenerationError(f"{label}.reason は文字列で指定してください")
    if status in ("pending", "approved"):
        if reason != "":
            raise GenerationError(f"{label}.reason は {status} のとき空文字にしてください")
        return reason
    if reason not in REJECT_REASONS:
        raise GenerationError(f"{label}.reason が語彙外です")
    return reason


def _validate_candidate_basic(data: object, label: str) -> dict:
    """pack を持たない読込で candidate を復元・検証して辞書を返す。

    Raises:
        GenerationError: candidate が不正、またはネストが深すぎる場合。
            メッセージに入力の生値は含めない。
    """
    try:
        candidate = Candidate.from_dict(data)
    except CandidateError as exc:
        raise GenerationError(f"{label}.candidate が不正です") from exc
    except RecursionError as exc:
        raise GenerationError(f"{label}.candidate のネストが深すぎます") from exc
    return candidate.to_dict()


def _split_candidate_chunks(candidates: list[dict]) -> list[list[dict]]:
    """候補列を 1 chunk の UTF-8 サイズが上限以下の連続チャンクへ分割する。"""
    if not candidates:
        return []
    base_size = len(json.dumps({"candidates": []}, ensure_ascii=False).encode("utf-8"))
    chunks: list[list[dict]] = []
    current: list[dict] = []
    current_size = base_size
    for candidate in candidates:
        try:
            element = json.dumps(candidate, ensure_ascii=False).encode("utf-8")
        except (TypeError, ValueError) as exc:
            raise GenerationError("承認済み候補を JSON に変換できません") from exc
        single_size = base_size + len(element)
        if single_size > CHUNK_MAX_BYTES:
            raise GenerationError(f"承認済み候補1件が {CHUNK_MAX_BYTES} バイトを超えています")
        extra = len(element) + (2 if current else 0)
        if current and current_size + extra > CHUNK_MAX_BYTES:
            chunks.append(current)
            current = [candidate]
            current_size = single_size
        else:
            current.append(candidate)
            current_size += extra
    if current:
        chunks.append(current)
    return chunks


def _atomic_write_bytes(path: Path, data: bytes) -> None:
    """同一ディレクトリの一意な一時ファイルへ書いてから replace する。

    一時ファイルは ``tempfile.mkstemp`` で排他作成するため、固定名の
    ``.tmp`` を事前に用意されたリンクへ書き込む余地がない。``os.replace`` は
    ディレクトリエントリを置換するので、既存の ``path`` がシンボリックリンクや
    ハードリンクでもリンク先を書き換えない。
    """
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
    except OSError as exc:
        raise GenerationError("出力ディレクトリを作成できません") from exc
    temp_path: Path | None = None
    try:
        fd, temp_name = tempfile.mkstemp(prefix=f".{path.name}.", suffix=".tmp", dir=path.parent)
        temp_path = Path(temp_name)
        with os.fdopen(fd, "wb") as handle:
            handle.write(data)
        os.replace(temp_path, path)
    except OSError as exc:
        if temp_path is not None:
            _remove_quietly(temp_path)
        raise GenerationError(f"ファイルを書き込めません: {path.name}") from exc


def _remove_quietly(path: Path) -> None:
    """失敗時の一時ファイルを片付け、削除失敗は無視する（原エラーを優先）。"""
    try:
        path.unlink()
    except OSError:
        # 片付け不能でも原エラーを送出する。
        return


def _reject_json_constant(value: str) -> object:
    """NaN / Infinity を拒否する（json.loads の parse_constant）。"""
    raise GenerationError(f"NaN / Infinity は使用できません: {value}")


def _load_json_file(path: Path, label: str, max_bytes: int) -> object:
    """JSON ファイルを検証付きで読み込む（サイズ・BOM・NaN を拒否）。"""
    try:
        if not path.is_file():
            raise GenerationError(f"{label} がファイルとして存在しません")
        if path.stat().st_size > max_bytes:
            raise GenerationError(f"{label} は {max_bytes} バイト以下にしてください")
        raw = path.read_bytes()
    except GenerationError:
        raise
    except OSError as exc:
        raise GenerationError(f"{label} を読み込めません: {exc}") from exc
    if raw.startswith(codecs.BOM_UTF8):
        raise GenerationError(f"{label} は BOM なし UTF-8 にしてください")
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise GenerationError(f"{label} は UTF-8 で読み込める形式にしてください") from exc
    try:
        return json.loads(text, parse_constant=_reject_json_constant)
    except GenerationError:
        raise
    except json.JSONDecodeError as exc:
        raise GenerationError(f"{label} の JSON が不正です: {exc}") from exc
    except RecursionError as exc:
        raise GenerationError(f"{label} のネストが深すぎます") from exc
