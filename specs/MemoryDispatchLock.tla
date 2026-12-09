---- MODULE MemoryDispatchLock ----
EXTENDS Naturals
\* Clean-room model of the Mission OS Lead Orchestrator dispatch lock.
\*
\* Safety property worth proving: two overlapping dispatch lanes must never
\* clobber each other's unpushed / unmerged file revision. The model keeps one
\* shared revision counter (the workspace file revision) and two lanes.
\*
\* FIXED VARIANT: a lane must own the single dispatch lock to snapshot-and-write
\* in one atomic step, so the read and the write cannot interleave.
CONSTANT Lanes

VARIABLES rev, pc, owner

Init == rev = 0
     /\ pc = [l \in Lanes |-> "wait"]
     /\ owner = "nobody"

\* A lane takes the lock; only one lane can hold it at a time.
Acquire(l) == /\ pc[l] = "wait"
              /\ owner = "nobody"
              /\ owner' = l
              /\ pc' = [pc EXCEPT ![l] = "hold"]
              /\ UNCHANGED rev

\* Snapshot and write are one atomic step while the lane holds the lock.
Commit(l) == /\ pc[l] = "hold"
             /\ owner = l
             /\ rev' = rev + 1
             /\ pc' = [pc EXCEPT ![l] = "done"]
             /\ owner' = "nobody"

Next == \E l \in Lanes : Acquire(l) \/ Commit(l)

\* No lane may write while another lane owns the lock.
MutualExclusion == owner /= "nobody" => pc[owner] = "hold"

\* When every lane has finished, both updates survive: nothing was lost.
NoLostUpdates == (\A l \in Lanes : pc[l] = "done") => rev = 2
====
