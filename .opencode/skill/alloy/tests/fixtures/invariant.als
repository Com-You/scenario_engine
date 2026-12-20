-- Fixture B: invariant holds (check = UNSAT expected).
sig Counter { val: Int }
fact NonNeg { all c: Counter | c.val >= 0 }
check Invariant { all c: Counter | c.val >= 0 } for 3
