-- Fixture C: invariant violated (check = counterexample SAT expected).
sig A { f: lone A }
check HasSelfLoop { all a: A | a not in a.f } for 3 expect 1
