# flow: 鉄屑の戦記 第1部 日本一編（全ノード表）

エンディングから逆算した設計。執筆前に本表どおりにのみ書くこと。

## ノード一覧（ID・内容・メッセージ数・遷移）

| ID | 内容 | 通数 | 遷移 |
|---|---|---|---|
| start | 部室の朝。ハヤトの初登校と監督の出迎え | 3 | 選択肢3（下記） |
| n_rush | 無謀な特攻宣言 | 2 | -> e_bad_rush |
| e_bad_rush 【BAD】 | 初戦3秒KO | 2+ED | 終端 |
| n_solo | 作戦無視の独断宣言 | 2 | -> e_bad_solo |
| e_bad_solo 【BAD】 | 孤独な暴走で敗北 | 2+ED | 終端 |
| n_practice | ミナトの指導で基礎練習 | 3 | 選択肢2 |
| n_consult | セナへの相談（信頼の芽） | 3 | -> n_match1 |
| n_alone | 独りで鍛える | 2 | -> n_match1 |
| n_match1 | 地区予選1回戦（実況） | 3 | 選択肢2 |
| n_risk1 | 接近戦で劣勢 | 2 | 選択肢2 |
| n_win1 | 仲間連携で1回戦突破 | 3 | -> n_semi |
| e_bad_collapse 【BAD】 | 無理攻めで連携崩壊し敗北 | 2+ED | 終端 |
| n_semi | 準決勝・対アカギ（実況と煽り） | 3 | 選択肢2 |
| n_semi_mid | 連携が噛み合い劣勢を挽回 | 3 | -> n_friend |
| n_semi_solo | 独断攻撃で孤立 | 2 | -> e_bad_collapse |
| n_friend | チーム内の小さなすれ違い（セナとミナト） | 3 | 選択肢2 |
| n_bond | 声をかけて和解 | 3 | -> n_final_open |
| n_bond_silent | 見守る（静かな決意） | 2 | -> n_final_open |
| n_final_open | 全国決勝。レン登場（実況） | 4 | -> n_final_mid |
| n_final_mid | レンの圧に押される | 3 | -> n_final_timing |
| n_final_timing 【タイミング】 | 決め手のタイミングミニゲーム | 1+MG | 成功-> n_climax / 失敗-> e_bad_final |
| n_climax | 一瞬を掴む決着 | 3 | -> e_clear_champion |
| e_bad_final 【BAD】 | あと一歩届かず敗北 | 2+ED | 終端 |
| e_clear_champion 【CLEAR】 | 日本一！監督・仲間との抱擁 | 3+ED | 終端 |

## 選択肢の定義

- start: 「練習に励む」-> n_practice / 「無謀に突っ込む」-> n_rush / 「作戦を無視する」-> n_solo
- n_practice: 「相談する」-> n_consult / 「独りで鍛える」-> n_alone
- n_match1: 「距離を保つ」-> n_win1 / 「近づいて攻める」-> n_risk1
- n_risk1: 「仲間を信じる」-> n_win1 / 「無理に攻める」-> e_bad_collapse
- n_semi: 「連携を呼びかける」-> n_semi_mid / 「独断で攻める」-> n_semi_solo
- n_friend: 「声をかける」-> n_bond / 「見守る」-> n_bond_silent

## ASCIIフロー

```text
start ─┬─ 練習に励む ─ n_practice ─┬─ 相談する ── n_consult ─┐
       │                          └─ 独りで鍛える n_alone ──┤
       │                                                     v
       │                                              n_match1 ─┬─ 距離を保つ ────────┐
       │                                                        └─ 近づいて攻める n_risk1 ─┬─ 信頼する ─┤
       │                                                                                      └─ 無理する -> e_bad_collapse
       ├─ 無謀に突っ込む ─ n_rush -> e_bad_rush
       └─ 作戦を無視する ─ n_solo -> e_bad_solo
n_win1 -> n_semi ─┬─ 連携を呼びかける -> n_semi_mid ─ n_friend ─┬─ 声をかける -> n_bond ─┐
                  └─ 独断で攻める -> n_semi_solo -> e_bad_collapse                        │
                                        n_bond_silent（見守る）─────────────────────────┘
n_final_open -> n_final_mid -> n_final_timing ─┬─ 成功 -> n_climax -> e_clear_champion
                                                 └─ 失敗 -> e_bad_final
```

## 実績通数（最終稿・2026-12-16実測）

start 3 / n_rush 2 / e_bad_rush 3 / n_solo 2 / e_bad_solo 3 / n_practice 3 / n_consult 3 /
n_alone 4 / n_match1 3 / n_risk1 4 / n_win1 4 / e_bad_collapse 4 / n_semi 3 / n_semi_mid 3 /
n_semi_solo 4 / n_friend 3 / n_bond 3 / n_bond_silent 4 / n_final_open 4 / n_final_mid 3 /
n_final_timing 1（+ミニゲーム）/ n_climax 5 / e_bad_final 4 / e_clear_champion 4
合計79メッセージ・2,143字。設計時通数からの差分はレビュー修正（反復の書き換え・決勝の山場追加・タップ数調整）の結果。

## 設計制約チェック

- [x] 最短クリアルート: start(3)+choice + n_practice(3)+choice + n_consult(3) + n_match1(3)+choice + n_win1(3) + n_semi(3)+choice + n_semi_mid(3) + n_friend(3)+choice + n_bond(3) + n_final_open(4) + n_final_mid(3) + n_final_timing(1) + n_climax(3) + e_clear(3) ≒ 40タップ前後（15〜45の範囲）
- [x] 即死BAD 2個（開始から選択肢込みで6タップ以内）
- [x] 全BADに「次に生きるヒント」あり（各ED本文にヒント台詞を残す）
- [x] 冒頭10タップ以内に最初の選択肢（start末尾）
- [x] 総文字数見込み: 全メッセージ約65本 × 平均32字 ≒ 2,100字
