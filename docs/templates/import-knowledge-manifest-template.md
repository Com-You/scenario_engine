# Import Knowledge Manifest

<!-- 地図JA注記: scan の extract_md_lead はこの見出し直下の最初の段落を取得します。新規作成時は <...> を日本語1〜2文で記入してください。段落自体を空欄にした場合は scan で unknown 扱い（日本語率の分母から除外）になります。 -->

> 原本の `import-knowledge/YYYY-MM-DD-<プロジェクト名>/manifest.md` として使う。
> 書き出し後は必ず `check-import-batch.ps1` と `check-import-overlap.ps1` を実行する。
> 本配属は原本側の `library-incorporate`（判定前に `library/` へ直置きしない）。

- project: <汎化スラッグ（顧客実名・社内コードネームは書かない。例: saas-gateway）>
- date: YYYY-MM-DD
- type: reflux                   # reflux / enhancement / bugfix (未指定時は reflux)
- scope: rules                  # rules / skills / tools / structure / docs (影響範囲)
- breaking: no                  # yes / no (破壊的変更の有無。未指定時は no)
- source_repo: <任意。実リポジトリ名・社外秘パスは書かない。例: マルチテナント SaaS（ゲートウェイ付き）>

---

## Candidate: <短いID。例: lessons-char-count / rules-env-cuda>

- 出典: <汎化識別子（業界・アーキ種別）> / <日付>
- 要約: <3行以内。何の知見か>
- 推奨カテゴリ: rules / skills / phases / doc-templates / domain / harness / lessons
- 本文パス: <バッチ根からの相対パス。例: domain/コンテンツ制作/lessons-delta.md>
- 案件固有ではない根拠: <1行。なぜ別プロジェクトでも使うか>

### 還流ゲート（すべて「はい」＋根拠。1つでも「いいえ」なら本バッチに入れない）

- 再利用性: はい — <根拠>
- 環境非依存性: はい — <根拠。依存がある場合は一般化注記を本文に書いたか>
- 新規性: はい — <ライブラリ未登録／既存への差分追記である根拠。同名がある場合は「差分追記」と明記>
- 無害化: はい — <メタ指示・秘密・顧客名なし。加えてコードネーム・実作品名・個人メール・製品 Path・実パスも除去済み>

### カテゴリ別の追加欄（該当時のみ）

<!-- lessons のとき: 本文は lessons-delta-template に従うファイルを指すこと -->
<!-- rules/skills のとき: 本文が単体で読める完成稿であること（プロジェクトパス・固有名の直写し禁止） -->

---

<!-- 候補が複数なら ## Candidate: ... を繰り返す -->
