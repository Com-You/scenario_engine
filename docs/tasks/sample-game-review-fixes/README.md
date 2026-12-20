# Tasks: sample-game-review-fixes

- ループ: `docs/loop/sample-game-review-fixes.md`（L4）
- 正本: `docs/spec/part1-sample-game.md` / `docs/design/part1-sample-game.md`
- 出所: 6視点レビュー（プレイヤー体験・物語/キャラ・エンジニアリング・QA・UX/アクセシビリティ・セキュリティ）
- 対象は `sample_game/part1_japan1/` と `src/scenario_engine/sample_game_export.py`、テストのみ。基盤層と `data/*.json` は変更しない。

## 共通の不変条件

- 単一HTML・実行時 LLM なし・外部アセットなし・依存追加なし・決定的（`Math.random` / `Date.now` をロジックに使わない）。
- 状態更新は engine の純関数のみ。UI は表示と入力のみ。
- `RULES` を単一正本とし、UI は数値を複製しない。
- 既存セーブ `part1_sample_game_save_v2` / コレクション `part1_sample_collection_v1` の形式は読み込み互換を維持（不正は破壊しない）。

## 実装契約（P0 = [重大]/[警告]、P1 = 安全に閉じられる [提案]）

### Engine（`src/engine.js`）

| ID | 優先 | 内容 |
|---|---|---|
| E1 | P0 | **NPC 配置の1tick遅れ**: `resolveTick` の開始時と、tick を進める全経路（story/action/match/decision 以外で増える経路）の終了時に `syncLocations` し、返す state の `locations` を新 tick の配置にする。`performAction` の talk も同様。`placeBeatAvailable` は現 tick の配置で判定する。 |
| E2 | P0 | **validator 不整合**: `feelings` へは既知キャラ・既知軸のみ書く（未知はスキップ）。`pairHistory` も既知ペアのみ。`tick` は 24 を超えない（クランプ）。`deserializeState` が受理する範囲をエンジン自身が逸脱しない。 |
| E3 | P1 | `resolveTick` で `pumpStory` が `event=null` のとき `r.state` を返す（`s` を捨てない）。 |
| E4 | P0 | **試合フロー**: 最終ラウンド後の `finishMatch` は必ず `match=null`・`bracket` 更新・`result` を設定して成功を返す（早期 return で空結果を返さない）。二重呼び出しは `ok:false`。 |
| E5 | P0 | **決勝後の進行**: 決勝終了後は `forceStory=true` を立て、`resolveTick` はエンディングまでストーリーだけを解決する（自由行動・朝ボードを挟まない）。 |
| E6 | P0 | **交流の空振り**: 同席者がいない、または条件に合う場面が無い場合、tick を消費せず関係値も変えない。event は `{type:"action", actionType:"talk", noTalk:true, lines, place, tick}` を返す（state は tick 以外不要に変えず、log 追記のみ可）。 |
| E7 | P0 | **練習3メニューの差別化**: `suguri`=実力 +9（体力<20 は +3）・体力 -12 / `renkei`=同席 NPC が必要（不在は `ok:false`）で affinity +2, trust +2（相手→自分は +1）・体力 -8 / `chousei`=体力 +12（上限100）・実力 +2。`RULES` に `RENKEI_AFFINITY`(2)/`RENKEI_TRUST`(2)/`RENKEI_STAMINA_COST`(8)/`CHOUSEI_STAMINA_GAIN`(12)/`CHOUSEI_SKILL_GAIN`(2) を追加。 |
| E8 | P0 | **コレクション**: `mergeCollection` は保存上限（cards/titles 各100・clears 10000）を超えないよう切り詰め、`serializeCollection` は常に `parseCollection` で受理される文字列を返す。`isValidCollection(raw) -> boolean` を追加（parse の可否を例外なしで判定）。 |
| E9 | P0 | **セーブの資源上限**: `deserializeState` は生文字列が 256 KiB 超なら `ok:false`。`sceneLastUsed` / `pairHistory` / `story.lastFired` のキー数上限を validator とエンジンで一致させ、超過は保存側で切り詰める・読込側は `ok:false`。 |
| E10 | P0 | **後日談の到達性**: `epi_none` は最大関係スコアが 130 未満のとき。`epi_sena_romance` はユキ romance >= 40 かつ `ユキに本音`。 |
| E11 | P1 | **「なし」判定**: 軸合計ではなく**軸ごとに初期値と比較**し、全員・全軸が初期値のときだけ「なし」（+5/−5 の相殺で誤判定しない）。 |
| E12 | P1 | 絆の寄与を `avgBond * 0.3`（試合式）へ。design を更新する。 |
| E13 | P0 | `timingGaugePeriod(state, kind) -> number` を公開（基本周期 1600ms、`kurogane_analyze` 発動中は ×1.1 の 1760ms）。UI はこれを使う。 |

### UI（`src/main.js` / `styles.css` / `index.html`）

| ID | 優先 | 内容 |
|---|---|---|
| U1 | P0 | **会話の読み上げ**: 確定表示された台詞だけを入れる `aria-live="polite"` の領域（sr-only 可）を設ける。タイプ中は通知せず、全文表示時に1行ずつ追加。 |
| U2 | P0 | **フォーカス管理**: オーバーレイを開くたびに「次へ」へフォーカスし、閉じたら開く前の要素へ戻す。画面遷移時は遷移先の見出し（h1/h2）へ。メニューは `aria-modal` に合わせて開いている間背後を `inert`（またはキー入力を遮断）し、Esc で戻す。 |
| U3 | P0 | **タップ領域・文字**: `.axis-tab` とミニマップのノードを 44px 以上。`npc-mood` は 0.75rem 以上、マップラベルは 11px 以上。 |
| U4 | P0 | **ゲージの非視覚化**: ゲージに `role="slider"` / `aria-valuemin=0` / `aria-valuemax=100` / `aria-valuenow`（100ms 間隔で更新）と可視の数値表示を付ける。Enter/Space の停止は維持。 |
| U5 | P0 | **バイト結果**: `#work-result` に精度・獲得資金を表示し、閉じる前に1フレーム以上見えるようにする。 |
| U6 | P0 | **タイムラインの live region**: 毎回全件を再通知しない。最新1件だけを通知する領域に分離。 |
| U7 | P0 | **破損セーブ**: 生値があって復元不能なら「セーブデータを読み込めませんでした（データは保持しています）」と新規開始の案内を表示。無言で「ありません」にしない。 |
| U8 | P0 | **破損コレクション**: `isValidCollection` が false なら `part1_sample_collection_v1.corrupt` へ退避してから空で再開し、一度だけ注意を表示。以後の保存を止めない。 |
| U9 | P1 | reduced-motion ではタイプライターを即時全文表示。 |
| U10 | P1 | `#toast` は先に表示してから text を設定。 |
| U11 | P1 | ミュートボタンの `aria-label` に現在状態（消音中/音あり）を含める。 |
| U12 | P1 | 軸タブに矢印キーと roving tabindex、`role="tabpanel"` 連携。メイン画面に `h1`。ブラケットに `role="group"` と aria-label。 |
| U13 | P0 | **はじめから**: 有効セーブがある場合は確認ダイアログを出し、OK のときだけ上書き。 |
| U14 | P0 | **試合失敗**: `finishMatch` / `startMatch` / `submitTiming` / `chooseStrategy` の戻り値を検査し、`ok:false` なら試合画面に留まりエラーを表示（`res.state` だけで成功扱いしない）。 |
| U15 | P0 | **決勝ラウンド台詞**: 各ラウンド完了後に `roundLines[round-1]` を表示する（最後だけにしない）。 |
| U16 | P0 | **決勝後**: `forceStory` 中／決勝消化後は行動パネルを出さず「エピローグ」表示にする。ヘッダは6日目以降を表示しない（最大5日目、またはエピローグ表記）。 |
| U17 | P1 | 日付・時間帯の計算は `engine.slotLabel` / `dayLabel` を使い、main.js の二重実装を除く。 |
| U18 | P0 | コレクションの `valid` 死コードを解消（U8 と一体）。 |
| U19 | P1 | `--muted-2` のコントラストを AA 以上へ。 |
| U20 | P1 | タイトルの「はじめから」で既存セーブを消す前に確認（U13 と同じ）。 |

### Content（`src/game_content.js`）

| ID | 優先 | 内容 |
|---|---|---|
| C1 | P0 | 準決勝 `resultLose` を p1_06（勝利固定）と矛盾しない「辛勝/突破」の語りに書き直す（例: 判定は僅差でも連携で押し切った）。 |
| C2 | P0 | `roundLines` をラウンド数に揃える（region 1・semi 2・final 3）。各ラウンドで意味のある1本にする。 |
| C3 | P1 | 自コンテンツ内の「短く言うわね」を最大2回に絞る（基盤データ側は変更しない）。 |
| C4 | P1 | 決勝 `intro` に、p1_05 のレンとの助言と「さっきまで同じ輪にいた」対比を1行入れる。 |
| C5 | P1 | 決勝の最終ラウンド台詞で、選んだ決断（`final`）の言葉を1行回収する。 |
| C6 | P0 | 練習3メニューの説明を、E7 の実際の効果（素振り=実力/連携=絆/調整=回復＋基礎）に合わせる。 |

### Python（`src/scenario_engine/sample_game_export.py`）

| ID | 優先 | 内容 |
|---|---|---|
| P1 | P0 | `_EXTERNAL_REFERENCE_PATTERNS` に `form action` と `srcset`（外部 http(s)・プロトコル相対）を追加。 |
| P2 | P1 | インライン化の `html.replace(tag, inline, 1)` を `html.replace(tag, lambda _: inline, 1)` にし、内容中の `$&` 等の解釈を避ける。 |
| P3 | P1 | `index.html` の CSP meta（`default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:` 等）を dist に残す設計にする（UI 担当の index.html と整合）。 |

### Tests（独立テスト担当）

| ID | 優先 | 内容 |
|---|---|---|
| T1 | P0 | `dom_wiring` の ID 収集を `$("id")` の bare-id 形式にも対応させ、収集件数が十分多いこと（例 >50）を表明（現在は `["app"]` のみで空振り）。 |
| T2 | P0 | save/load の未固定フィールド（`sceneLastUsed`, `pairHistory`, `supportUsed`, `decisions.yuki`, `tick>24`, `match` 詳細, `ending`）に未知 ID・型不正・上限制限を追加。 |
| T3 | P0 | ミニマップは `data.places` の全件が `g[data-place]` として生成されることを集合比較で表明。 |
| T4 | P0 | `index.html` のタグ順序（styles, data, content, engine, main）を配列で完全一致表明。 |
| T5 | P0 | `timingGaugePeriod` の 1600 / 1760（解析サポート時）を表明。 |
| T6 | P0 | E6（交流空振りで tick 不変）、E7（練習3メニューの差）、E5（決勝後は行動不可でエンディング到達）、E8（コレクション上限切り詰め・`isValidCollection`）、E9（256 KiB 超・キー数上限）、E10（`epi_none` 130 未満・`epi_sena_romance` 40）の回帰。 |
| T7 | P0 | `parseCollection` の受理上限（cards 100・title 100字・clears 10000）。 |
| T8 | P1 | Node ラッパは `pass` 件数の下限を表明（テスト削除に鈍くならない）。 |

## 進行メモ

- 実装は「Engine」「UI」「Content」「Python」の4担当に分け、独立テストは別担当が契約から書く。
- 修正後に `verify.ps1`、`review-architecture.ps1 -FailOn warning`、実ブラウザ通し確認、ペルソナ実装ゲートを行う。
- 基盤データ（`data/*.json`）と `src/scenario_engine/{domain,pool,selection,story,world,generation}` は変更しない。

