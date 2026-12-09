---- MODULE MemoryDispatchLockBuggy ----
EXTENDS Naturals
\* Clean-room model of the Mission OS Lead Orchestrator dispatch WITHOUT a lock.
\*
\* BUGGY VARIANT: each lane snapshots the shared revision, edits its copy, and
\* writes its own snapshot + 1 back. Two lanes that snapshot before either
\* writes both write "1", so one lane's unpushed work is silently lost.
CONSTANT Lanes

VARIABLES rev, snap, pc

Init == rev = 0
     /\ snap = [l \in Lanes |-> 0]
     /\ pc = [l \in Lanes |-> "snapshot"]

Snapshot(l) == /\ pc[l] = "snapshot"
              /\ snap' = [snap EXCEPT ![l] = rev]
              /\ pc' = [pc EXCEPT ![l] = "write"]
              /\ UNCHANGED rev

Write(l) == /\ pc[l] = "write"
            /\ rev' = snap[l] + 1
            /\ pc' = [pc EXCEPT ![l] = "done"]
            /\ UNCHANGED snap

Next == \E l \in Lanes : Snapshot(l) \/ Write(l)

\* Both lanes finishing must leave the revision at 2; the race leaves it at 1.
NoLostUpdates == (\A l \in Lanes : pc[l] = "done") => rev = 2
====
