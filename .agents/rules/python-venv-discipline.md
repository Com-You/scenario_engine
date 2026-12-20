---
trigger: model_decision
description: "Python の仮想環境作成・依存追加・pip 実行時に適用。"
---

<!-- 出典: マルチテナント SaaS 還流 (2026-09-07) -->
# Python 仮想環境・パッケージ規律

エージェントがグローバル環境を汚染したり、未承認の依存を足したりしないためのルール。  
`python.md` の補足（ツールチェーン運用）。

## 絶対ルール

1. **Python / pytest は仮想環境経由で実行する**
   - Windows: `.venv\Scripts\python -m pytest ...`
   - Linux/macOS: `.venv/bin/python -m pytest ...`
   - `pytest` やシステムの `python` を直接呼ばない

2. **パッケージインストールは勝手に行わない**
   - `pip install` / `uv add` / `uv pip install` / `python -m pip install` は禁止
   - 不足ライブラリは**ユーザーに報告し、確認を取ってから**入れる
   - 依存の正本は `pyproject.toml`（+ lockfile）

3. **グローバルを汚染しない**
   - `pip install --user` も禁止
   - 仮想環境外での `python -m pip install` も禁止

## 良い例 / 悪い例

```bat
:: ✅
.venv\Scripts\python -m pytest tests/unit --tb=short -q

:: ❌ グローバルの pytest が使われる可能性
pytest tests/unit

:: ❌ 未承認インストール
pip install some-package
uv add some-package
```
