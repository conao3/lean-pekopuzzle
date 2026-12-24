import Assay.Generators

/-! Mutation audit of the final solution check and of writes to the flat board state. -/

open Pekopuzzle

set_option assay.failOnHole true

/-- Decide the five conditions one by one, without `isValidSolutionB`. -/
instance {n : Nat} (b : Board n) (sol : Solution n) : Decidable (ValidSolution b sol) :=
  decidable_of_iff
    ((∀ r₁ r₂ : Fin n, sol r₁ = sol r₂ → r₁ = r₂) ∧
      (∀ c : Fin n, ∃ r : Fin n, sol r = c) ∧
      (∀ r₁ r₂ : Fin n, b.region r₁ (sol r₁) = b.region r₂ (sol r₂) → r₁ = r₂) ∧
      (∀ g : Fin n, ∃ r : Fin n, b.region r (sol r) = g) ∧
      (∀ r₁ r₂ : Fin n, r₁ ≠ r₂ → ¬ isAdjacent (r₁, sol r₁) (r₂, sol r₂)))
    ⟨fun ⟨h₁, h₂, h₃, h₄, h₅⟩ => ⟨h₁, h₂, h₃, h₄, h₅⟩,
      fun ⟨h₁, h₂, h₃, h₄, h₅⟩ => ⟨h₁, h₂, h₃, h₄, h₅⟩⟩

/-- A 4x4 board is the smallest above 1x1 with a valid solution, so random placements reach both
    outcomes of the check. -/
theorem isValidSolutionB_four (b : Board 4) (sol : Solution 4) :
    isValidSolutionB b sol = true ↔ ValidSolution b sol :=
  isValidSolutionB_eq_true_iff b sol

/-- `toBoardState_setFlat` read at one cell of a 3x3 board. -/
theorem setFlat_three (marks : Fin 9 → CellMark) (p : Coord 3) (m : CellMark) (r c : Fin 3) :
    toBoardState 3 (setFlat (Array.ofFn marks) p m) r c =
      setMark (toBoardState 3 (Array.ofFn marks)) p m r c := by
  rw [toBoardState_setFlat (by simp)]

set_option assay.samples 4000 in
#assay isValidSolutionB using isValidSolutionB_four
#assay setFlat cellIdx using setFlat_three
