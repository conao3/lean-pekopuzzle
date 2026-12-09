import Pekopuzzle.State

namespace Pekopuzzle

def PairwiseDisjointGroups {n : Nat} (b : Board n) (Gs : List (Group n)) : Prop :=
  Gs.Nodup ∧ ∀ G ∈ Gs, ∀ H ∈ Gs, G ≠ H → ∀ p : Coord n, ¬ (inGroup b G p ∧ inGroup b H p)

/-- Single-step direct deduction rules for 1-Star Star Battle (Levels 1-5). -/
inductive BaseStep {n : Nat} (b : Board n) : BoardState n → BoardState n → Prop where
  /-- Level 1a: If a group has only one non-excluded cell `p`, place at `p`. -/
  | placeSingle (st : BoardState n) (G : Group n) (p : Coord n)
      (hpG : inGroup b G p)
      (honly : ∀ q : Coord n, inGroup b G q → q ≠ p → st q.1 q.2 = .excluded) :
      BaseStep b st (setMark st p .placed)

  /-- Level 1b: Any cell conflicting with an already placed cell can be excluded. -/
  | excludeConflict (st : BoardState n) (p q : Coord n)
      (hp : st p.1 p.2 = .placed)
      (hconf : conflicts b p q) :
      BaseStep b st (setMark st q .excluded)

  /-- Level 2: Line-Region / Group Containment.
      If every non-excluded cell of group `G₁` belongs to group `G₂`,
      then any cell in `G₂ \ G₁` can be excluded. -/
  | groupContainment (st : BoardState n) (G₁ G₂ : Group n) (q : Coord n)
      (hsub : ∀ p : Coord n, inGroup b G₁ p → st p.1 p.2 ≠ .excluded → inGroup b G₂ p)
      (hq₂ : inGroup b G₂ q)
      (hq₁ : ¬ inGroup b G₁ q) :
      BaseStep b st (setMark st q .excluded)

  /-- Level 3: Common 8-Neighbor Elimination.
      If `q` is strictly adjacent (`isAdjacent`, so `q ≠ p`) to every non-excluded cell
      of group `G`, then `q` can be excluded. -/
  | commonNeighbor (st : BoardState n) (G : Group n) (q : Coord n)
      (hadj : ∀ p : Coord n, inGroup b G p → st p.1 p.2 ≠ .excluded → isAdjacent p q) :
      BaseStep b st (setMark st q .excluded)

  /-- Level 4: Hall / Subset Exclusion.
      If all non-excluded cells of `k` pairwise-disjoint groups `Gs₁` lie inside
      the union of `k` groups `Gs₂`, then any cell in `Gs₂` outside `Gs₁` can be excluded. -/
  | subsetExclusion (st : BoardState n) (Gs₁ Gs₂ : List (Group n)) (H₀ : Group n) (q : Coord n)
      (hdisj : PairwiseDisjointGroups b Gs₁)
      (hlen : Gs₁.length = Gs₂.length)
      (hsub : ∀ G ∈ Gs₁, ∀ p : Coord n, inGroup b G p → st p.1 p.2 ≠ .excluded →
        ∃ H ∈ Gs₂, inGroup b H p)
      (hH₀ : H₀ ∈ Gs₂)
      (hqH₀ : inGroup b H₀ q)
      (hqOut : ∀ G ∈ Gs₁, ¬ inGroup b G q) :
      BaseStep b st (setMark st q .excluded)

  /-- Level 5: Mixed Hall Exclusion.
      Generalizes Hall exclusion to arbitrary capacity-1 slots `Ss₂` (rows, columns,
      regions, and 2x2 boxes). -/
  | mixedHall (st : BoardState n) (Gs₁ : List (Group n)) (Ss₂ : List (Slot n))
      (S₀ : Slot n) (q : Coord n)
      (hdisj : PairwiseDisjointGroups b Gs₁)
      (hlen : Gs₁.length = Ss₂.length)
      (hsub : ∀ G ∈ Gs₁, ∀ p : Coord n, inGroup b G p → st p.1 p.2 ≠ .excluded →
        ∃ S ∈ Ss₂, inSlot b S p)
      (hS₀ : S₀ ∈ Ss₂)
      (hqS₀ : inSlot b S₀ q)
      (hqOut : ∀ G ∈ Gs₁, ¬ inGroup b G q) :
      BaseStep b st (setMark st q .excluded)

/-- Reflexive transitive closure of direct deduction steps (Levels 1-5). -/
inductive BaseSteps {n : Nat} (b : Board n) : BoardState n → BoardState n → Prop where
  | refl (st : BoardState n) : BaseSteps b st st
  | tail {st₁ st₂ st₃ : BoardState n} : BaseSteps b st₁ st₂ → BaseStep b st₂ st₃ → BaseSteps b st₁ st₃

/-- Single-step deduction rules for 1-Star Star Battle (Levels 1-6). -/
inductive Step {n : Nat} (b : Board n) : BoardState n → BoardState n → Prop where
  /-- Levels 1-5 direct deduction step. -/
  | base {st₁ st₂ : BoardState n} : BaseStep b st₁ st₂ → Step b st₁ st₂

  /-- Level 6: Forcing Chain / Branch Elimination.
      If assuming each non-excluded candidate `p` of group `G` leads via Levels 1-5
      deductions to either a contradiction or the exclusion of `q`, then `q` can be excluded. -/
  | forcingChain (st : BoardState n) (G : Group n) (q : Coord n)
      (hbranch : ∀ p : Coord n, inGroup b G p → st p.1 p.2 ≠ .excluded →
        ∃ st' : BoardState n, BaseSteps b (setMark st p .placed) st' ∧
          (IsContradiction b st' ∨ st' q.1 q.2 = .excluded)) :
      Step b st (setMark st q .excluded)

/-- Reflexive transitive closure of deduction steps (a finite deduction chain). -/
inductive Steps {n : Nat} (b : Board n) : BoardState n → BoardState n → Prop where
  | refl (st : BoardState n) : Steps b st st
  | tail {st₁ st₂ st₃ : BoardState n} : Steps b st₁ st₂ → Step b st₂ st₃ → Steps b st₁ st₃

/-- Buggy version of Level 3 that forgets `q ≠ p` (uses `isAdjacentBuggy`). -/
inductive BuggyCommonNeighborStep {n : Nat} (b : Board n) : BoardState n → BoardState n → Prop where
  | commonNeighborBuggy (st : BoardState n) (G : Group n) (q : Coord n)
      (hadj : ∀ p : Coord n, inGroup b G p → st p.1 p.2 ≠ .excluded → isAdjacentBuggy p q) :
      BuggyCommonNeighborStep b st (setMark st q .excluded)

end Pekopuzzle
