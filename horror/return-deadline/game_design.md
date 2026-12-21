# game_design: 返却期限（実装契約）

- ループ: `docs/loop/return-deadline.md`（L4）
- 正本: 本ファイル＋`bible.md`。プレイアブル実装は `horror/return-deadline/`。
- 制約: 単一HTML・実行時LLMなし・外部アセットなし（CSS/インラインSVG/Web Audio 合成のみ）・依存なし・決定的（`hash(seed, ...)` のみ、`Math.random`/`Date.now` をロジックに使わない）。
- 参照: `終端TERMINUS` の game_docs 構成を踏襲（内容は本作オリジナル）。

## 1. 状態（state v1）

```json
{
  "version": 1,
  "seed": 1,
  "night": 1,
  "clock": 1380,
  "turn": 0,
  "scene": "parking",
  "flags": {"f_tape": 0, "f_diary": 0, "f_cam": 0, "f_slips": 0, "f_member": false, "f_receipt": false, "f_phone": false, "f_pin": false, "f_shelf": false, "f_box": false, "f_burn": false, "f_exit": false, "f_hide": false, "f_gave_midori": false, "f_manager_given": false, "f_mirror_name": false, "f_sister_returned": false, "f_clockout": false},
  "items": [],
  "corrosion": 0,
  "tapePos": 0,
  "log": []
}
```

- `clock` は分（その日の0:00基準: 23:00=1380、翌0:00=1440、翌4:44=1724）。`turn` は行動数（0〜34）。
- 永続（別キー `return_deadline_meta_v1`）: `{loop, slipsSeen, tapePos, seenEndings, seenVignettes, readLines}`。周回で物理フラグ・所持品は初期化し、テープ位置・予約票・到達 END・既読のみ引き継ぐ。
- セーブ: 手動3スロット＋オート1（`return_deadline_save_1..3`, `_auto`）。ラッパ `{slot, label, savedAt, state}`。各 64 KiB 上限。不正は `ok:false` で非破壊。

## 2. 時間と行動

- 1行動 = 10分。開始 23:00（turn 0）。turn 34 到達、または clock ≥ 1724（翌4:44）で判定（`resolveNightEnding`）。
- 業務フェーズ（23:00〜0:00・最初の6行動）: `work_returns`（返却処理）/ `work_rewind`（巻き戻し）/ `work_shelve`（棚戻し）/ `work_register`（レジ締め）/ `work_trash`（ゴミ出し）/ `work_phone`（予約電話）。3種以上こなすと探索が解禁（`f_reg=silver` 等は持たず、`workDone` セットで管理。3種未満でも 0:00 で探索へ移るが、レジ締め未完了なら金庫・店長室鍵は入手不可）。
- 探索フェーズ（0:00〜4:44）: 場面間の移動と場面内の行動。各行動は 10 分消費（`consume: true`）。会話・閲覧のみは時間を消費しない。
- 侵蝕（0〜5）: 視聴ブース滞在・暗所探索・「四番」接触で +1。ラジオ（レジ）と缶コーヒー（休憩室・3本）で -1。3 で幻覚文、5 で END-C が確定候補。
- 時計が 4:44 になったら即時に `resolveNightEnding` を実行し、エンディング画面へ。

## 3. 場面と遷移

| ID | 名前 | 接続先 | 主な行動 |
|---|---|---|---|
| parking | 駐車場 | entrance | 出勤、ゴミ出し、焼却炉（END-F補助） |
| entrance | 玄関・返却ポスト | sales | 返却、貼り紙を読む、非常口（END-A） |
| sales | 売り場 | entrance, register, booth, toilet | 棚整理、テープ探索、消灯イベント |
| register | レジ | sales, backroom | レジ締め、電話、台帳、ラジオ（回復）、金庫 |
| booth | 視聴ブース | sales | テープ再生（P1）、鏡、侵蝕増 |
| backroom | バックヤード | register, basement | 日誌、監視カメラ（P3）、休憩、店長室（鍵） |
| toilet | トイレ | sales | セーブ、鏡イベント |
| basement | 地下保管庫 | backroom | テープ山、零番棚、対決 |
| managerRoom | 店長室 | backroom | 名簿、伝票、店長との対話 |
| incinerator | 焼却炉 | parking | 焼却（END-F） |

- 場面移動は画面のフェード＋暗転（UI）。移動自体は時間を消費しない（探索1回としてカウントする場合は `consume` を設定）。
- 場面ごとに背景（CSS/SVG）と OSD（場所・時刻）が変わる。

## 4. フラグ・アイテム

- 所持品（最大6）: 懐中電灯、店長室鍵、テープ#0、予約票束、監視テープ、缶コーヒー。
- 主要フラグ: bible の決定表に対応。`workDone`: `{"returns":true, ...}` を flags 内に持たず、`state.workDone` セットで管理（state v1 に `"workDone": []` を追加）。
- 鍵: 店長室鍵（レジ締め後）、地下暗証（P4）、焼却炉の南京錠（予約票7枚）。

## 5. パズル

1. **P1 VHS カウンタ**: ブースでテープ#0 を再生。メモの値（17:43 / 23:45 / 04:44）に対し「早送り」「巻き戻し」でカウンタを合わせ、3つ成功で `f_tape` が 1→2→3。カウンタは数値で保存。
2. **P2 予約票×会員台帳**: 売り場・バックヤード・レジ周辺から予約票を7枚集め（`f_slips` 0〜7）、台帳の会員カードで電話番号の無い「会員187」を特定 → `f_member=true`、電話番号入手。
3. **P3 監視カメラ**: 閉店後（0:00以降）にバックヤードで確認。タイムスタンプが一日ずれている。早送りで 2:22 に「もう一人の自分」、3:33 に地下扉の開放を目撃 → `f_cam` 1→2。
4. **P4 電話＋暗証番号**: `f_member` 後にレジの電話で 187 に発信 → 留守電（自分の声）「暗証はいつもの日付」、日誌に「三月三日」→ 地下扉のキーパッドに `0333` → `f_pin=true`。

ヒントは段階的に出す。誤答でソフトロックしない（何度でも入力可、時間は消費しない）。

## 6. エンディング決定表（優先順）

| 優先 | ID | 種別 | 条件 |
|---|---|---|---|
| 1 | H 貸出中 | TRUE | `f_shelf && f_slips==7 && loop>=3` |
| 2 | G 巻き戻し | HIDDEN | `f_mirror_name && f_tape>=2` |
| 3 | E 手渡し | NORMAL | `f_gave_midori` |
| 4 | D 返却済み | NORMAL | `f_sister_returned` |
| 5 | F 閉店 | BAD | `f_manager_given` |
| 6 | C 早送り | BAD | `f_tape==3 || corrosion>=5` |
| 7 | B 延滞 | BAD | `f_hide` |
| 8 | A 定時退勤 | BAD | 既定（上記すべて不成立） |

- 各 END にタイトル・本文・ヒントを持たせる。回収はメタの `seenEndings`。ギャラリーで未回収は `???`＋ヒント。

## 7. UI と DOM 契約

- `#app[data-screen="title|game|ending|gallery|settings|save"]`、`#stage[data-scene][data-clock]`。
- `#text-box`（タイプライター・`aria-live="polite"`）、`#choices`（`button` 44px以上）、`#hud-clock`、`#hud-turn`、`#hud-corrosion`、`#hud-items`、`#map-toggle`、`#backlog`、`#btn-skip`、`#btn-auto`、`#save-slots [data-slot]`、`#gallery-list [data-ending-id]`、`#settings-modal`。
- VHS オーバーレイ（走査線・OSD 時刻・グレイン）、場面転換フェード、蛍光灯の点滅は 3Hz 以下・`prefers-reduced-motion` と「光量抑制」設定で停止。
- 音: Web Audio 合成（環境音＋SE）。初回クリックで開始、音量・ミュートは `return_deadline_settings_v1`。

## 8. テスト

- Node `horror/return-deadline/tests/engine.test.cjs`: 状態遷移・時間・フラグ・決定表の全8行＋境界・パズル正解/誤答・セーブ往復/破損・周回引き継ぎ・決定性。
- Node `.../content.test.cjs`: コンテンツ参照（全 action の goto/requires が実在、全 END に本文、シーン接続の閉包、文字量）。
- Node `.../dom_wiring.test.cjs`: index.html と ui.js の ID 契約・`</script`/`</style` 不在・外部 URL 不在（SVG 名前空間は許可）。
- `tests/test_return_deadline.py`: Node 3ファイルを実行（失敗非握り潰し）＋ build スクリプト（`horror/return-deadline/build.py`）の単一HTML生成・外部参照なし・再現性。
- 実ブラウザ: タイトル→開始→業務→移動→会話→パズル→エンディング→ギャラリー→設定→セーブ/再開。

## 9. 優先順位

- must: 場面遷移・時計・業務/探索・フラグ/所持品・侵蝕・P1・P4・決定表8 END・セーブ/周回・VHS UI・文字送り・選択肢・効果音数種・ミュート・キーボード・モバイル・reduced-motion・光量抑制・ギャラリー・設定・テスト一式・実ブラウザ確認。
- nice: P2/P3 の完全版、NG+ 限定台詞、エンディング演出の段階化、紙吹雪。
- won't: 3D、外部フォント/画像、旋律 BGM、追跡AI、ボイス、実行時LLM、クラウドセーブ、多言語。
