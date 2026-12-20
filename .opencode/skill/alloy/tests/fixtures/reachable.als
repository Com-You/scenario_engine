-- Fixture A: reachability (run = SAT expected).
sig Node { edge: set Node }
pred cyclic { some n: Node | n in n.^edge }
run cyclic for 3
