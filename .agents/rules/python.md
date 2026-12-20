---
trigger: glob
description: "Python コードを触るときに適用。"
globs: "*.py, *.pyi"
---

# Python コーディングガイド(バックエンド)

フレームワーク非依存。**モデルが標準で守れること(PEP8 の命名等)は書かず、プロジェクトとして決めることだけを定義する。**

## ツールチェーン【要編集: プロジェクト開始時に確定】
- lint / フォーマット: ruff(`ruff check` + `ruff format`)標準
- 型チェック: mypy または pyright の**どちらか**をプロジェクトで選び、AGENTS.md の検証コマンドに記載する
- Python バージョン: 【要編集】例: 3.11 以降

## テスト実行

- `uv.lock` があるプロジェクトは `uv run pytest`、`uv run ruff check`、`uv run ruff format --check` を使う（環境の自動解決）
- インストール系（`uv add`/`uv sync`/`uv pip`）は承認ゲート対象。`uv run` は pytest/ruff 等の実行用途のみ

## Docstring(Google スタイル必須)

公開モジュール・公開クラス・公開関数には Google スタイルの docstring を書く。記述は日本語 OK。

```python
def get_user(user_id: int) -> User | None:
    """ユーザーを1件取得する。

    Args:
        user_id: 取得対象のユーザーID。

    Returns:
        見つかった場合は User。存在しない場合は None。

    Raises:
        DatabaseError: DB 接続に失敗した場合。
    """
```

ルール:
- 1行目は動詞で終わる要約(「〜する。」)
- 引数なし・戻り値 None の自明なケースでも省略しない(`Args:` / `Returns:` を書く)
- 例外を送出するなら `Raises:` を書く
- プライベート関数(先頭 `_`)には1行要約だけでよい

### Docstring 厳格モード（任意）

<!-- 出典: マルチテナント SaaS 還流 (2026-09-07) -->

プロジェクトが AGENTS.md で厳格モードを宣言した場合のみ適用。既定は上記「プライベートは1行要約可」のまま。

- 公開・非公開を問わず docstring を付ける
- 1行要約だけで終わらせない
- Args は `引数名 (型): 説明`
- Pydantic DTO はクラス docstring に `Attributes:` を書き、`Field(description=...)` と矛盾させない

## 型ヒント
- 公開関数・クラスの引数・戻り値は型ヒント必須(`-> None` も明記)
- `Any` は最終手段。構造化データは dataclass / Pydantic model で表現する(dict で持ち回らない)
- `Optional[X]` より `X | None`(Python 3.10+ 表記)

## エラー処理
- `except:`(裸)/ 空 except / `except Exception: pass` 禁止
- 捕捉する例外は具体的な型に絞る。再送出するときは `raise ... from e`
- アプリ固有の例外は共通基底クラス(例: `AppError`)から派生させる

## プロジェクト構成【要編集】
```
pyproject.toml
src/<package>/
tests/
```

- 依存関係は pyproject.toml + lockfile で管理。新規依存の追加は事前にユーザーへ確認(security.md)。実行・pip/uv 規律は `python-venv-discipline.md`
- テスト方針は testing-policy.md、検知力は testing-detection-power.md、セキュリティは security.md に従う
