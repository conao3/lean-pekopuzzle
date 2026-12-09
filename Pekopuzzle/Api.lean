import Pekopuzzle.Solver

namespace Pekopuzzle

/-- Plain data representation of a group for leanfran TypeScript export.
    kind: 0 = row, 1 = col, 2 = region. -/
structure ApiGroup where
  kind : Nat
  idx : Nat
  deriving Repr

/-- Plain data representation of a deduction step for leanfran TypeScript export.
    rule: 0 = placeSingle, 1 = excludeConflict, 2 = groupContainment,
          3 = commonNeighbor, 4 = subsetExclusion. -/
structure ApiAction where
  level : Nat
  rule : Nat
  targetRow : Nat
  targetCol : Nat
  fromRow : Nat
  fromCol : Nat
  groups1 : List ApiGroup
  groups2 : List ApiGroup
  deriving Repr

/-- Plain data representation of a solver result for leanfran TypeScript export. -/
structure ApiSolveResult where
  solved : Bool
  solution : List Nat
  maxLevelUsed : Nat
  trace : List ApiAction
  deriving Repr

private def toApiGroup {n : Nat} : Group n → ApiGroup
  | .row r => { kind := 0, idx := r.val }
  | .col c => { kind := 1, idx := c.val }
  | .reg g => { kind := 2, idx := g.val }

private def toApiAction {n : Nat} : Action n → ApiAction
  | .placeSingle G p =>
    { level := 1, rule := 0, targetRow := p.1.val, targetCol := p.2.val,
      fromRow := 0, fromCol := 0, groups1 := [toApiGroup G], groups2 := [] }
  | .excludeConflict p q =>
    { level := 1, rule := 1, targetRow := q.1.val, targetCol := q.2.val,
      fromRow := p.1.val, fromCol := p.2.val, groups1 := [], groups2 := [] }
  | .groupContainment G₁ G₂ q =>
    { level := 2, rule := 2, targetRow := q.1.val, targetCol := q.2.val,
      fromRow := 0, fromCol := 0, groups1 := [toApiGroup G₁], groups2 := [toApiGroup G₂] }
  | .commonNeighbor G q =>
    { level := 3, rule := 3, targetRow := q.1.val, targetCol := q.2.val,
      fromRow := 0, fromCol := 0, groups1 := [toApiGroup G], groups2 := [] }
  | .subsetExclusion Gs₁ Gs₂ _ q =>
    { level := 4, rule := 4, targetRow := q.1.val, targetCol := q.2.val,
      fromRow := 0, fromCol := 0,
      groups1 := Gs₁.map toApiGroup, groups2 := Gs₂.map toApiGroup }

def boardOfFlat (n : Nat) (hpos : 0 < n) (flatRegions : Array Nat) : Board n where
  region r c :=
    let v := flatRegions.getD (r.val * n + c.val) 0
    if hv : v < n then ⟨v, hv⟩ else ⟨0, hpos⟩

private def stateOfFlat (n : Nat) (flatState : Array Nat) : BoardState n :=
  fun r c =>
    match flatState.getD (r.val * n + c.val) 0 with
    | 1 => .placed
    | 2 => .excluded
    | _ => .unknown

/-- Solve a flat n*n region board purely by Lean-verified deduction rules up to `maxLevel`. -/
def solveFlat (n : Nat) (maxLevel : Nat) (flatRegions : Array Nat) : ApiSolveResult :=
  if hpos : 0 < n then
    if flatRegions.size == n * n then
      let b := boardOfFlat n hpos flatRegions
      let res := solveBoard maxLevel b
      match res.solution with
      | some sol =>
        { solved := true
          solution := (allFins n).map (fun r => (sol r).val)
          maxLevelUsed := res.maxLevelUsed
          trace := res.trace.map toApiAction }
      | none =>
        { solved := false
          solution := []
          maxLevelUsed := res.maxLevelUsed
          trace := res.trace.map toApiAction }
    else
      { solved := false, solution := [], maxLevelUsed := 0, trace := [] }
  else
    { solved := false, solution := [], maxLevelUsed := 0, trace := [] }

/-- Theorem attached directly to the leanfran-exported function `solveFlat`:
    Whenever `solveFlat n maxLevel flatRegions` returns `solved = true`,
    the corresponding board has a provably unique valid solution. -/
theorem solveFlat_unique (n : Nat) (maxLevel : Nat) (flatRegions : Array Nat)
    (hpos : 0 < n) (hsolved : (solveFlat n maxLevel flatRegions).solved = true) :
    ∃ cand : Solution n, HasUniqueSolution (boardOfFlat n hpos flatRegions) cand := by
  unfold solveFlat at hsolved
  rw [dite_eq_left hpos] at hsolved
  split at hsolved
  · dsimp only at hsolved
    cases hsol : (solveBoard maxLevel (boardOfFlat n hpos flatRegions)).solution with
    | none =>
      rw [hsol] at hsolved
      cases hsolved
    | some cand =>
      exact ⟨cand, solveBoard_unique maxLevel (boardOfFlat n hpos flatRegions) cand hsol⟩
  · cases hsolved

private def propagatePlacedConflicts {n : Nat} (b : Board n) (st : BoardState n) : BoardState n :=
  let placed := (allCoords n).filter (fun p => decide (st p.1 p.2 = .placed))
  fun r c =>
    match st r c with
    | .unknown =>
      if placed.any (fun p => conflictsB b p (r, c)) then .excluded else .unknown
    | m => m

private def findLevel1SingleOnly {n : Nat} (b : Board n) (st : BoardState n) : Option (Action n) :=
  (allGroups n).findSome? fun G =>
    match openCells b st G with
    | [p] =>
      if st p.1 p.2 == .unknown then some (Action.placeSingle G p) else none
    | _ => none

/-- Find the next human-friendly verified deduction step from the current player state.
    Mentally propagates conflicts from already-placed pieces first so hints prioritize
    non-trivial deductions (placeSingle / Lv2 / Lv3 / Lv4) over trivial neighbor X marks. -/
def findHintFlat (n : Nat) (maxLevel : Nat) (flatRegions : Array Nat) (flatState : Array Nat) :
    Option ApiAction :=
  if hpos : 0 < n then
    if flatRegions.size == n * n && flatState.size == n * n then
      let b := boardOfFlat n hpos flatRegions
      let st := stateOfFlat n flatState
      let vst := propagatePlacedConflicts b st
      let smartOpt :=
        match findLevel1SingleOnly b vst with
        | some act => some act
        | none =>
          if maxLevel < 2 then none
          else match findLevel2 b vst with
            | some act => some act
            | none =>
              if maxLevel < 3 then none
              else match findLevel3 b vst with
                | some act => some act
                | none =>
                  if maxLevel < 4 then none
                  else findLevel4 b vst
      let chosen :=
        match smartOpt with
        | some act => some act
        | none => findNextAction maxLevel b st
      chosen.map toApiAction
    else none
  else none

/-- Check whether `solCols` is a valid solution for `flatRegions`. -/
def isValidSolutionFlat (n : Nat) (flatRegions : Array Nat) (solCols : Array Nat) : Bool :=
  if hpos : 0 < n then
    if flatRegions.size == n * n && solCols.size == n then
      let b := boardOfFlat n hpos flatRegions
      if solCols.all (fun c => decide (c < n)) then
        let sol : Solution n := fun r =>
          let c := solCols.getD r.val 0
          if hc : c < n then ⟨c, hc⟩ else ⟨0, hpos⟩
        isValidSolutionB b sol
      else false
    else false
  else false

end Pekopuzzle
