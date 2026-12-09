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

/-- Plain data representation of a grid coordinate for leanfran TypeScript export. -/
structure ApiCoord where
  row : Nat
  col : Nat
  deriving Repr

/-- Plain data representation of a batched hint (one deduction rule firing and all
    currently open target cells justified by it). -/
structure ApiHintBatch where
  action : ApiAction
  targets : List ApiCoord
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

/-- Find the next verified single deduction step strictly from the actual player board state `st`
    (no hidden mental propagation, so hints never skip visible unmarked conflicts). -/
def findHintAction {n : Nat} (maxLevel : Nat) (b : Board n) (st : BoardState n) :
    Option (Action n) :=
  match findNextAction maxLevel b st with
  | none => none
  | some act => if checkActionB b st act then some act else none

/-- Soundness theorem for hints: every action returned by `findHintAction` is a valid
    single deduction step directly on the player's actual visible board state `st`. -/
theorem findHintAction_sound {n : Nat} {maxLevel : Nat} {b : Board n} {st : BoardState n}
    {act : Action n} (h : findHintAction maxLevel b st = some act) :
    Step b st (applyAction st act) := by
  unfold findHintAction at h
  cases hfind : findNextAction maxLevel b st with
  | none =>
    rw [hfind] at h
    cases h
  | some a =>
    rw [hfind] at h
    dsimp only at h
    split at h
    · rename_i hchk
      injection h with hEq
      subst hEq
      exact checkActionB_sound hchk
    · cases h

/-- Find the next verified deduction step strictly from the current visible player state. -/
def findHintFlat (n : Nat) (maxLevel : Nat) (flatRegions : Array Nat) (flatState : Array Nat) :
    Option ApiAction :=
  if hpos : 0 < n then
    if flatRegions.size == n * n && flatState.size == n * n then
      let b := boardOfFlat n hpos flatRegions
      let st := stateOfFlat n flatState
      (findHintAction maxLevel b st).map toApiAction
    else none
  else none

/-- Collect all currently open (`unknown`) target cells justified by the same deduction
    rule instance as `act` directly on the visible board state `st`. -/
def collectBatchTargets {n : Nat} (b : Board n) (st : BoardState n) :
    Action n → List (Coord n)
  | .placeSingle _ p => [p]
  | .excludeConflict p _ =>
    (allCoords n).filter fun q =>
      decide (st q.1 q.2 = .unknown) && checkActionB b st (.excludeConflict p q)
  | .groupContainment G₁ G₂ _ =>
    (allCoords n).filter fun q =>
      decide (st q.1 q.2 = .unknown) && checkActionB b st (.groupContainment G₁ G₂ q)
  | .commonNeighbor G _ =>
    (allCoords n).filter fun q =>
      decide (st q.1 q.2 = .unknown) && checkActionB b st (.commonNeighbor G q)
  | .subsetExclusion Gs₁ Gs₂ _ _ =>
    (allCoords n).filter fun q =>
      decide (st q.1 q.2 = .unknown) &&
      Gs₂.any fun H => checkActionB b st (.subsetExclusion Gs₁ Gs₂ H q)

/-- Find the next verified deduction rule firing and every currently open target cell
    justified by that single rule on the visible board state `st`. -/
def findHintBatch {n : Nat} (maxLevel : Nat) (b : Board n) (st : BoardState n) :
    Option (Action n × List (Coord n)) :=
  match findHintAction maxLevel b st with
  | none => none
  | some act => some (act, collectBatchTargets b st act)

/-- Soundness theorem for batched hints: the primary action and every target cell in the
    returned batch are each justified by a sound single-step deduction on `st`. -/
theorem findHintBatch_sound {n : Nat} {maxLevel : Nat} {b : Board n} {st : BoardState n}
    {act : Action n} {targets : List (Coord n)}
    (h : findHintBatch maxLevel b st = some (act, targets)) :
    Step b st (applyAction st act) ∧
    ∀ q ∈ targets,
      match act with
      | .placeSingle _ _ => Step b st (setMark st q .placed)
      | _ => Step b st (setMark st q .excluded) := by
  unfold findHintBatch at h
  cases hfind : findHintAction maxLevel b st with
  | none =>
    rw [hfind] at h
    cases h
  | some a =>
    rw [hfind] at h
    injection h with hPair
    injection hPair with hAct hTargets
    subst hAct
    subst hTargets
    have hStep := findHintAction_sound hfind
    refine ⟨hStep, ?_⟩
    intro q hq
    cases a with
    | placeSingle G p =>
      simp only [collectBatchTargets, List.mem_singleton] at hq
      subst hq
      exact hStep
    | excludeConflict p r0 =>
      simp only [collectBatchTargets, List.mem_filter, Bool.and_eq_true] at hq
      exact checkActionB_sound hq.2.2
    | groupContainment G₁ G₂ r0 =>
      simp only [collectBatchTargets, List.mem_filter, Bool.and_eq_true] at hq
      exact checkActionB_sound hq.2.2
    | commonNeighbor G r0 =>
      simp only [collectBatchTargets, List.mem_filter, Bool.and_eq_true] at hq
      exact checkActionB_sound hq.2.2
    | subsetExclusion Gs₁ Gs₂ H₀ r0 =>
      simp only [collectBatchTargets, List.mem_filter, Bool.and_eq_true, List.any_eq_true] at hq
      obtain ⟨H, _, hchk⟩ := hq.2.2
      exact checkActionB_sound hchk

/-- Find the next verified batched hint directly from the flat visible player state. -/
def findHintBatchFlat (n : Nat) (maxLevel : Nat) (flatRegions : Array Nat) (flatState : Array Nat) :
    Option ApiHintBatch :=
  if hpos : 0 < n then
    if flatRegions.size == n * n && flatState.size == n * n then
      let b := boardOfFlat n hpos flatRegions
      let st := stateOfFlat n flatState
      match findHintBatch maxLevel b st with
      | none => none
      | some (act, targets) =>
        some {
          action := toApiAction act
          targets := targets.map fun p => { row := p.1.val, col := p.2.val }
        }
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

/-! ### Deduction level classifier for gamification (live scoring of player moves) -/

private def checkExcludeLv1 {n : Nat} (b : Board n) (st : BoardState n) (q : Coord n) : Bool :=
  (allCoords n).any fun p => checkActionB b st (.excludeConflict p q)

private def checkExcludeLv2 {n : Nat} (b : Board n) (st : BoardState n) (q : Coord n) : Bool :=
  let regGroups := (allFins n).map Group.reg
  let lineGroups := (allFins n).map Group.row ++ (allFins n).map Group.col
  let qReg := Group.reg (b.region q.1 q.2)
  let qRow := Group.row q.1
  let qCol := Group.col q.2
  regGroups.any (fun g =>
    checkActionB b st (.groupContainment g qRow q) ||
    checkActionB b st (.groupContainment g qCol q)) ||
  lineGroups.any (fun line => checkActionB b st (.groupContainment line qReg q))

private def checkExcludeLv3 {n : Nat} (b : Board n) (st : BoardState n) (q : Coord n) : Bool :=
  (allGroups n).any fun G => checkActionB b st (.commonNeighbor G q)

private def subsetsOfSizeApi {α : Type} : Nat → List α → List (List α)
  | 0, _ => [[]]
  | _ + 1, [] => []
  | k + 1, x :: xs =>
    (subsetsOfSizeApi k xs).map (fun s => x :: s) ++ subsetsOfSizeApi (k + 1) xs

private def dedupListApi {α : Type} [DecidableEq α] : List α → List α
  | [] => []
  | x :: xs =>
    let rest := dedupListApi xs
    if rest.any (fun y => decide (y = x)) then rest else x :: rest

private def checkExcludeLv4Family {n : Nat} (b : Board n) (st : BoardState n) (q : Coord n)
    (srcGroups : List (Group n)) (proj : Coord n → Group n) : Bool :=
  let H₀ := proj q
  let active := srcGroups.filter fun G =>
    !inGroupB b G q && !(groupCells b G).any (fun p => decide (st p.1 p.2 = .placed))
  let maxK := min 3 (if active.length ≥ 2 then active.length - 1 else 0)
  (List.range maxK).any fun idx =>
    let k := idx + 2
    (subsetsOfSizeApi k active).any fun Gs₁ =>
      let unionOpens := Gs₁.flatMap (fun G => openCells b st G)
      if unionOpens.isEmpty then false
      else
        let Gs₂ := dedupListApi (unionOpens.map proj)
        Gs₂.length == k &&
        Gs₂.any (fun H => decide (H = H₀)) &&
        checkActionB b st (.subsetExclusion Gs₁ Gs₂ H₀ q)

private def checkExcludeLv4 {n : Nat} (b : Board n) (st : BoardState n) (q : Coord n) : Bool :=
  let regGroups := (allFins n).map Group.reg
  let rowGroups := (allFins n).map Group.row
  let colGroups := (allFins n).map Group.col
  checkExcludeLv4Family b st q regGroups (fun p => Group.row p.1) ||
  checkExcludeLv4Family b st q regGroups (fun p => Group.col p.2) ||
  checkExcludeLv4Family b st q rowGroups (fun p => Group.reg (b.region p.1 p.2)) ||
  checkExcludeLv4Family b st q colGroups (fun p => Group.reg (b.region p.1 p.2))

/-- Classify the minimum deduction level (1-4) that justifies excluding `q` from `st`,
    or 0 if `q` cannot be logically excluded at Levels 1-4 yet. -/
def classifyExclude {n : Nat} (b : Board n) (st : BoardState n) (q : Coord n) : Nat :=
  if checkExcludeLv1 b st q then 1
  else if checkExcludeLv2 b st q then 2
  else if checkExcludeLv3 b st q then 3
  else if checkExcludeLv4 b st q then 4
  else 0

/-- Soundness theorem for move scoring: whenever `classifyExclude` awards a positive
    deduction level (1-4) for excluding `q`, that exclusion is a provably sound `Step`. -/
theorem classifyExclude_sound {n : Nat} {b : Board n} {st : BoardState n} {q : Coord n}
    (hpos : 0 < classifyExclude b st q) :
    Step b st (setMark st q .excluded) := by
  unfold classifyExclude at hpos
  split at hpos
  · rename_i h1
    unfold checkExcludeLv1 at h1
    rw [List.any_eq_true] at h1
    obtain ⟨p, _, hp⟩ := h1
    exact checkActionB_sound hp
  · split at hpos
    · rename_i h2
      unfold checkExcludeLv2 at h2
      simp only [Bool.or_eq_true, List.any_eq_true] at h2
      rcases h2 with ⟨g, _, hg | hg⟩ | ⟨line, _, hl⟩
      · exact checkActionB_sound hg
      · exact checkActionB_sound hg
      · exact checkActionB_sound hl
    · split at hpos
      · rename_i h3
        unfold checkExcludeLv3 at h3
        rw [List.any_eq_true] at h3
        obtain ⟨G, _, hG⟩ := h3
        exact checkActionB_sound hG
      · split at hpos
        · rename_i h4
          unfold checkExcludeLv4 at h4
          simp only [Bool.or_eq_true] at h4
          have extractFam : ∀ (src : List (Group n)) (proj : Coord n → Group n),
              checkExcludeLv4Family b st q src proj = true →
              Step b st (setMark st q .excluded) := by
            intro src proj hfam
            unfold checkExcludeLv4Family at hfam
            simp only [List.any_eq_true] at hfam
            obtain ⟨_, _, Gs₁, _, hbody⟩ := hfam
            split at hbody
            · cases hbody
            · simp only [Bool.and_eq_true] at hbody
              exact checkActionB_sound hbody.2
          rcases h4 with ((h4a | h4b) | h4c) | h4d
          · exact extractFam _ _ h4a
          · exact extractFam _ _ h4b
          · exact extractFam _ _ h4c
          · exact extractFam _ _ h4d
        · omega

private def runUntilPlaced {n : Nat} (maxLevel : Nat) (b : Board n) (target : Coord n) :
    Nat → Array CellMark → Nat → Option Nat
  | 0, _, _ => none
  | fuel + 1, arr, maxLvl =>
    let st := toBoardState n arr
    if st target.1 target.2 == .placed then
      some (max 1 maxLvl)
    else
      match findNextAction maxLevel b st with
      | none => none
      | some act =>
        if checkActionB b st act then
          let nextArr := applyActionFlat arr act
          let nextMax := max maxLvl act.level
          if (toBoardState n nextArr) target.1 target.2 == .placed then
            some (max 1 nextMax)
          else
            runUntilPlaced maxLevel b target fuel nextArr nextMax
        else none

private def stateToFlatArray (n : Nat) (flatState : Array Nat) : Array CellMark :=
  Array.ofFn (n := n * n) fun i =>
    match flatState.getD i.val 0 with
    | 1 => .placed
    | 2 => .excluded
    | _ => .unknown

/-- Classify the deduction level (1-4) of a player move at `(r, c)` with `mark`
    (`1 = place`, `2 = exclude`) from `prevFlatState`. Returns `0` if not justified. -/
def classifyMoveFlat (n : Nat) (flatRegions : Array Nat) (prevFlatState : Array Nat)
    (r c mark : Nat) : Nat :=
  if hpos : 0 < n then
    if flatRegions.size == n * n && prevFlatState.size == n * n then
      if hr : r < n then
        if hc : c < n then
          let b := boardOfFlat n hpos flatRegions
          let q : Coord n := (⟨r, hr⟩, ⟨c, hc⟩)
          if mark == 2 then
            let st := stateOfFlat n prevFlatState
            classifyExclude b st q
          else if mark == 1 then
            let st := stateOfFlat n prevFlatState
            -- Direct Lv1 single placement?
            if (allGroups n).any (fun G => checkActionB b st (.placeSingle G q)) then 1
            else
              -- Otherwise check minimum deduction level (1..4) from `prevFlatState` needed to force `q`
              let arr := stateToFlatArray n prevFlatState
              let fuel := 2 * n * n + 8
              match runUntilPlaced 1 b q fuel arr 0 with
              | some lv => lv
              | none =>
                match runUntilPlaced 2 b q fuel arr 0 with
                | some lv => lv
                | none =>
                  match runUntilPlaced 3 b q fuel arr 0 with
                  | some lv => lv
                  | none =>
                    match runUntilPlaced 4 b q fuel arr 0 with
                    | some lv => lv
                    | none => 1
          else 0
        else 0
      else 0
    else 0
  else 0

end Pekopuzzle
