import Pekopuzzle.Model

namespace Pekopuzzle

inductive CellMark where
  | unknown
  | placed
  | excluded
  deriving DecidableEq, Repr, BEq

abbrev BoardState (n : Nat) := Fin n → Fin n → CellMark

def initState (n : Nat) : BoardState n :=
  fun _ _ => .unknown

def setMark {n : Nat} (st : BoardState n) (p : Coord n) (m : CellMark) : BoardState n :=
  fun r c => if (r, c) = p then m else st r c

def Compatible {n : Nat} (st : BoardState n) (sol : Solution n) : Prop :=
  (∀ r c, st r c = .placed → sol r = c) ∧
  (∀ r c, st r c = .excluded → sol r ≠ c)

theorem initState_compatible {n : Nat} (sol : Solution n) :
    Compatible (initState n) sol := by
  constructor
  · intro r c h; cases h
  · intro r c h; cases h

theorem compatible_setMark_placed {n : Nat} {st : BoardState n} {sol : Solution n} {p : Coord n}
    (hcomp : Compatible st sol) (hp : sol p.1 = p.2) :
    Compatible (setMark st p .placed) sol := by
  constructor
  · intro r c h
    unfold setMark at h
    split at h
    · rename_i heq
      cases heq
      exact hp
    · exact hcomp.1 r c h
  · intro r c h
    unfold setMark at h
    split at h
    · cases h
    · exact hcomp.2 r c h

theorem compatible_setMark_excluded {n : Nat} {st : BoardState n} {sol : Solution n} {p : Coord n}
    (hcomp : Compatible st sol) (hp : sol p.1 ≠ p.2) :
    Compatible (setMark st p .excluded) sol := by
  constructor
  · intro r c h
    unfold setMark at h
    split at h
    · cases h
    · exact hcomp.1 r c h
  · intro r c h
    unfold setMark at h
    split at h
    · rename_i heq
      cases heq
      exact hp
    · exact hcomp.2 r c h

def IsComplete {n : Nat} (st : BoardState n) (cand : Solution n) : Prop :=
  ∀ r : Fin n, st r (cand r) = .placed

theorem complete_forces_solution {n : Nat} {st : BoardState n} {cand sol : Solution n}
    (hcomp : Compatible st sol) (hdone : IsComplete st cand) :
    sol = cand := by
  funext r
  exact hcomp.1 r (cand r) (hdone r)

def IsContradiction {n : Nat} (b : Board n) (st : BoardState n) : Prop :=
  ∃ G : Group n, ∀ p : Coord n, inGroup b G p → st p.1 p.2 = .excluded

theorem contradiction_no_solution {n : Nat} {b : Board n} {st : BoardState n} {sol : Solution n}
    (hval : ValidSolution b sol) (hcomp : Compatible st sol) :
    ¬ IsContradiction b st := by
  intro hcontra
  obtain ⟨G, hG⟩ := hcontra
  obtain ⟨p, hpG, hps⟩ := group_exists_placed b sol hval G
  exact hcomp.2 p.1 p.2 (hG p hpG) hps

end Pekopuzzle
