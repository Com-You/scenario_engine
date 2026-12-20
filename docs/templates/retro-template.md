---
goal: <ゴール名>
status: done / stopped
iterations_used: <実施反復数>
hard_limit_hit: none / iterations / budget / time
created: YYYY-MM-DD
---

# Retro: <ゴール名>

<!-- 地図JA注記: scan の extract_md_lead はこの見出し直下の最初の段落を取得します。新規作成時は <...> を日本語1〜2文で記入してください。段落自体を空欄にした場合は scan で unknown 扱い（日本語率の分母から除外）になります。 -->

> ループ完走/停止時の振り返り。ここで得た教訓は次のループスペック修正案と、
> ライブラリ還流候補(import-knowledge → library-incorporate)の2方向へ使う。

## サマリー
結果を2〜3行(達成したもの / 中断した理由)。

## 数値
| 指標 | 値 |
|---|---|
| 反復数 | |
| タスク消化数 / 総タスク数 | |
| verify 失敗回数(うち同一原因連続) | |
| 空回り(進捗ゼロ)連続の最大 / `no_progress` 停止有無 | |
| ハンドオフ(停止)回数と主な理由 | |
| ボード審査: 全員無指摘通過の割合(L4時) | |
| 分離審査率: 分離実行ゲート数 / 全ゲート数(L3/L4時) | |

## つまずきとパターン
- 何が詰まったか:
- 同じ指摘・失敗が再発しなかったか:
- verify 失敗の典型パターン:
- 形式だけ通ってしまった審査・チェック:

## 次のループで変えること(loop-spec 修正案)
- [ ] (例: max_iterations の見直し、マイルストーン再分割、受け入れ基準の具体化、ワークフロー構成の見直し(ノード分割・失敗時戻り先の変更))

## プロジェクト資産への反映提案(AI は直接編集しない。人間承認制)
- rules への追記案:
- AGENTS.md への追記案:
- templates への追記案:

## ライブラリ還流候補(import-knowledge → library-incorporate)
- 他プロジェクトでも通用する教訓: (還流時は manifest テンプレ + check-import-batch)
