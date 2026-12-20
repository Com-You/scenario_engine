# Alloy クイックスタート（コマンドラインで検証する）

> ライブラリ配布先では正本ランナー `tools/agent/alloy/run-alloy.ps1`（`alloy`スキル）を使うのが正。以下の生`java -jar`手順はランナー未導入時の代替。時相はbounded（`for N steps`）のみ可。complete/unboundedは対象外と明記する。

仕様・スキーマ・操作手順の論理的な抜けを、実装前に探すための手順。**実際に実行して**結果を確認する（頭の中で「たぶん通る」とは言わない）。

## 目次
1. 準備と実行
2. 結果の読み方
3. モデルの組み立て方（戦略）
4. 時相モデル（Alloy 6）の書き方
5. 落とし穴（実際に踏んだもの）
6. 報告に書くこと

## 1. 準備と実行

```bash
java -version                                   # Javaが必要（OpenJDK 21で確認）
# Alloy 6 の配布jar（GitHub Releasesの org.alloytools.alloy.dist.jar。サンドボックスのネットワーク許可に github.com が必要）
curl -sL -o alloy.jar https://github.com/AlloyTools/org.alloytools.alloy/releases/download/v6.2.0/org.alloytools.alloy.dist.jar
java -jar alloy.jar exec -f -q -o out_dir -t text model.als      # -f: 出力先を上書き, -q: 静かに, -t text: テキスト形式
python scripts/alloy_summarize.py out_dir                          # receipt.json を集計して表示
```
ダウンロードできない場合は、ネットワーク設定（許可ドメイン）の更新が必要だとユーザーに伝える。バージョンは、実行時点で入手できる安定版に合わせる。

`--expect` で期待を機械判定できる（ネガティブコントロールの自動化）:
```bash
python scripts/alloy_summarize.py out_dir --expect Naive_Preserves=cex --expect Proper_Preserves=pass --expect Reachable=sat
```

## 2. 結果の読み方
| コマンド | 結果 | 意味 |
| :-- | :-- | :-- |
| `check` | 反例あり | 主張が破れる実例が見つかった。**設計の穴**（またはモデル化の誤り。反例を読んで判断する） |
| `check` | 反例なし | **探索範囲内では**破れない。証明ではない。`run` で空虚でないことを確認するまで信用しない |
| `run` | SAT（充足可能） | その状況が成立する実行が存在する（非空虚性の証拠） |
| `run` | UNSAT | 制約が矛盾している、または厳しすぎる。この場合 `check` の結果は信用できない |

出力ディレクトリの `receipt.json` の `commands.<名前>.solution[].instances` が空かどうかで判定する（`alloy_summarize.py` がやっている）。

## 3. モデルの組み立て方（戦略）

1. **v0: 元の仕様をそのまま形式化する。** 追加の制約を入れず、元の文書に書いてある制約だけにする。次に、守られるべき性質を `check` で書く。反例が出たものが、元仕様の抜け。
2. **v1: 反例を読み、設計上の不変条件を `fact` に足す。** 足した後、導出されるはずの性質を再度 `check` する（制約として入れたものを同じ検査で確かめても自明なので、**導出される性質**を新たに検査する）。
3. **v2以降: まだ残る反例を直す。** 直接のケースだけ禁止していて、推移的なケースが残る、などはここで見つかる。
4. **非空虚性の `run` を併置する。** 例: 「同じ名前で型違いが共存できる」「別プロジェクトが同じ実体を共有できる」。UNSATなら制約が過剰。
5. 修正前後の履歴を残す（v0→v1→v2）。報告で「添付のままでは15項目が破れた」と言える。

### 操作の検証は「naive／partial／proper」の比較
- **naive**: 元の記述どおりの実装（例: 状態だけ更新し、参照は付け替えない）。
- **partial**: 一部だけ直した実装（例: 参照は付け替えるが、証拠の付け替えを忘れる）。
- **proper**: 全部を同一トランザクションで行う実装。
- 3つを同じ不変条件で検査し、naive・partialで反例が出て、properで出ないことを確認する。`assets/alloy_template.als` がひな形。

## 4. 時相モデル（Alloy 6）の書き方
- 可変の関係: `var` フィールド（例: `sig Doc { var owner: lone User }`）。
- **存在の変化（削除・追加）は「静的な原子の集合」＋「可変の部分集合」で表す**: `sig User {}` と `var sig LiveUser in User {}`。
- 次状態は `'`（プライム）: `LiveUser' = LiveUser - u`。何も変えないステップは `stutter` を定義して `always (stutter or 操作)` に入れる。
- 不変条件の検査: `check { (Init and always (stutter or 操作)) => always Inv } for 4 but 1..6 steps`。
- 時相演算子: `always`、`eventually`、`once`（過去のどこかで）、`after`。
- 関係の付け替えは集合の内包表記で書ける: `owner' = {d: Doc, u: User | (d.owner != x and u = d.owner) or (d.owner = x and u = y)}`。

## 5. 落とし穴（実際に踏んだもの）

| 症状 | 原因 | 対処 |
| :-- | :-- | :-- |
| **すべての `check` が反例なし、`run` が UNSAT**（空虚） | `var sig` の中に静的フィールドを置いた（警告 "Static field inside variable sig"）。存在が変わる操作が表現できなかった | 静的な原子＋`var sig X in Y` に作り直す。**警告を読み飛ばさない** |
| 構文エラー（行頭付近） | `sed` で冒頭のコメントを置換し、`*/` を閉じ忘れた | 自動置換の後は必ず実行し直す。コメント内は短く |
| 「Subset operator is redundant」警告 | 述語の型が噛み合っていない（Canon と Inc を比べるなど）。この結果は意味のない `run` UNSAT を生む | 警告の左右の型を見て式を直す |
| `run` が UNSAT なのに制約は正しいはず | `run` の述語自体が型の誤りで常に偽 | 述語をより単純な形に分解して、どの条件で偽になるかを探す |
| 制約として入れた性質を `check` して「通った」 | 自明（制約そのもの） | **導出される性質**を検査する。表では「制約として組み込んだ」と「導出性質を検査した」を区別する |
| 全体で一意の `key` を `sig Key` で表すと、型違いの同名が共存できない | 元仕様の過剰制約（これが抜けの発見そのもの） | `run` で共存可否を調べ、`(type, scope, key)` 単位の一意性に直す |
| 反例が出たがモデルの誤りかもしれない | 反例は「モデル上の」実例 | 反例のインスタンスを読み、現実の実装で起き得るかを判断する。起き得ないならモデルの制約を補う |

## 6. 報告に書くこと
- 使ったAlloyのバージョンと、各モデル（v0…）の役割。
- 探索範囲（scope、ステップ数）。**証明ではない**こと。
- ネガティブコントロール（naiveで反例が出た）と非空虚性（`run`がSAT）を確認したこと。
- **モデル化していないもの**（テキスト内容、LLMの正しさ、性能、並行実行、SQLの文法）。
- 途中で空虚だったモデルがあれば、その事実と直した経緯。

## 前提条件

- 要 `harness-alloy` パック（配布先 `tools/agent/alloy/`、optional）。未導入時はランナーが exit 3 で導線を出す。
