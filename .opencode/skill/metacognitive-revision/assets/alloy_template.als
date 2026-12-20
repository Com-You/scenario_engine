module op_preserves_invariant_template
/* テンプレート: 「ある操作が不変条件を保つか」を、naive版(穴がある実装)とproper版(穴を塞いだ実装)で比較する。
   必ず次の3点セットを置く（この3つが揃って初めて「検証した」と言える）:
     ① Naive_Preserves  が反例を出す  … この検証は問題を検出できる（ネガティブコントロール）
     ② Proper_Preserves が反例を出さない … 修正版は不変条件を保つ
     ③ Reachable        が SAT         … 「操作が実際に起きる実行」が存在する（空虚でない）
   落とし穴: var sig の中に静的フィールドを置くと空虚になりやすい。
            存在の変化は「静的な原子 + var sig X in Y（可変の部分集合）」で表す。 */

sig User {}
var sig LiveUser in User {}                      // 存在の変化は可変の部分集合で表す
sig Doc { var owner: lone User }                 // 参照（操作で付け替えるべき）

pred Inv  { all d: Doc | some d.owner => d.owner in LiveUser }          // 不変条件: 持ち主は生存ユーザー
pred Init { Inv and (some d: Doc | some d.owner) and #LiveUser > 1 }
pred stutter { LiveUser' = LiveUser and owner' = owner }

pred deleteNaive[u: User]  { u in LiveUser and LiveUser' = LiveUser - u and owner' = owner }                // 参照を付け替えない
pred deleteProper[u: User] { u in LiveUser and LiveUser' = LiveUser - u and owner' = owner - (Doc -> u) }  // 参照も同時に外す

check Naive_Preserves  { (Init and always (stutter or some u: User | deleteNaive[u]))  => always Inv } for 3 but 1..4 steps
check Proper_Preserves { (Init and always (stutter or some u: User | deleteProper[u])) => always Inv } for 3 but 1..4 steps
run   Reachable        { Init and always (stutter or some u: User | deleteProper[u]) and eventually (#LiveUser' < #LiveUser) } for 3 but 1..4 steps
