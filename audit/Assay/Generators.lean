import Leanassay
import Pekopuzzle

/-! Random boards for the mutation audit. -/

open Pekopuzzle Plausible

/-- Tabulate random region IDs, so that a sampled board is a fixed value. -/
private def randomCells (n count : Nat) (h : 0 < n) : Gen (Array (Fin n)) := do
  let mut cells := #[]
  for _ in [0:count] do
    let v ← Gen.choose Nat 0 (n - 1) (Nat.zero_le _)
    cells := cells.push ⟨v.val % n, Nat.mod_lt _ h⟩
  return cells

private def rowBoard (n : Nat) : Board n := ⟨fun r _ => r⟩

/-- Half of the boards have one region per row, so that random placements can be valid. -/
instance (n : Nat) : Arbitrary (Board n) where
  arbitrary := do
    if h : 0 < n then
      if (← Gen.chooseAny Bool) then return rowBoard n
      let cells ← randomCells n (n * n) h
      return ⟨fun r c => cells.getD (r.val * n + c.val) ⟨0, h⟩⟩
    else return rowBoard n

instance {n : Nat} (p q : Coord n) : Decidable (isAdjacent p q) := by
  unfold isAdjacent; infer_instance

instance {n : Nat} (b : Board n) (G : Group n) (p : Coord n) : Decidable (inGroup b G p) := by
  cases G <;> unfold inGroup <;> infer_instance
