"""役を演じるモデルとの接続。OpenAI 互換の API だけを使う（標準ライブラリのみ）。"""

from __future__ import annotations

import http.client
import json
import os
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol
from urllib.parse import urlsplit

RESPONSE_BYTES_MAX = 256 * 1024


class ModelError(RuntimeError):
    """モデルの呼び出しか応答の失敗。"""


class ChatModel(Protocol):
    """JSON を1つ返すモデルの最小インターフェース。"""

    @property
    def name(self) -> str:
        """記録に残すモデル名。"""
        ...

    def ask(self, system: str, user: str, schema: dict) -> dict:
        """指示と入力を渡し、``schema`` に沿う JSON オブジェクトを受け取る。"""
        ...


def response_format(schema: dict, json_format: str) -> dict:
    """出力を ``schema`` に縛る指定を作る。サーバーによって受け付ける形式が違う。"""
    if json_format == "json_object":  # llama-cpp-python
        return {"type": "json_object", "schema": schema}
    strict = {**schema, "additionalProperties": False}
    return {
        "type": "json_schema",
        "json_schema": {"name": "answer", "strict": True, "schema": strict},
    }


@dataclass(frozen=True)
class OpenAICompatibleModel:
    """OpenAI 互換 ``/chat/completions`` を呼ぶモデル。

    API キーは環境変数から読み、設定ファイル・記録・例外には出さない。
    """

    base_url: str
    model: str
    api_key_env: str = ""
    timeout_sec: float = 120.0
    temperature: float = 0.9
    system_suffix: str = ""
    json_format: str = "json_schema"

    @property
    def name(self) -> str:
        """記録に残すモデル名。"""
        return self.model

    def ask(self, system: str, user: str, schema: dict) -> dict:
        """モデルを1回呼ぶ。

        Raises:
            ModelError: 接続・HTTP・時間切れ・応答形式の失敗。
        """
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system + self.system_suffix},
                {"role": "user", "content": user},
            ],
            "temperature": self.temperature,
            "max_tokens": 200,
            "response_format": response_format(schema, self.json_format),
        }
        headers = {"Content-Type": "application/json"}
        key = os.environ.get(self.api_key_env, "").strip() if self.api_key_env else ""
        if key:
            headers["Authorization"] = f"Bearer {key}"
        request = urllib.request.Request(
            self.base_url.rstrip("/") + "/chat/completions",
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers=headers,
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=self.timeout_sec) as response:
                raw = response.read(RESPONSE_BYTES_MAX + 1)
            if len(raw) > RESPONSE_BYTES_MAX:
                raise ModelError("応答が 256 KiB を超えました")
            content = json.loads(raw)["choices"][0]["message"]["content"]
            data = json.loads(content[content.index("{") : content.rindex("}") + 1])
        except (
            http.client.HTTPException,
            OSError,
            ValueError,
            KeyError,
            IndexError,
            TypeError,
            AttributeError,
        ) as exc:
            raise ModelError(f"{self.model} の応答を使えません: {type(exc).__name__}") from exc
        if not isinstance(data, dict):
            raise ModelError(f"{self.model} の応答がオブジェクトではありません")
        return data


def load_models(
    path: str | Path, role_ids: list[str], temperature: float | None = None
) -> dict[str, ChatModel]:
    """役ごとのモデル設定を読む。

    形式: ``{"役ID": {"base_url": ..., "model": ..., "api_key_env": ...}}``。
    ``temperature`` を渡すと、設定ファイルの値より優先する。

    Raises:
        ValueError: 役の過不足・未知のキー・URL の不正。
    """
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(data, dict) or set(data) != set(role_ids):
        raise ValueError(f"モデル設定の役が一致しません。必要な役: {sorted(role_ids)}")
    models: dict[str, ChatModel] = {}
    for role_id, row in data.items():
        allowed = {"base_url", "model", "api_key_env", "timeout_sec", "temperature"}
        allowed |= {"system_suffix", "json_format"}
        if not isinstance(row, dict) or set(row) - allowed or not {"base_url", "model"} <= set(row):
            raise ValueError(f"{role_id} のモデル設定のキーが不正です")
        if row.get("json_format", "json_schema") not in ("json_schema", "json_object"):
            raise ValueError(f"{role_id} の json_format が不正です")
        parsed = urlsplit(str(row["base_url"]))
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise ValueError(f"{role_id} の base_url は http(s) の URL で指定してください")
        if temperature is not None:
            row = {**row, "temperature": temperature}
        models[role_id] = OpenAICompatibleModel(**row)
    return models
