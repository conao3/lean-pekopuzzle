import Pekopuzzle.Solver

namespace Pekopuzzle

/-- Plain data representation of a group or slot for leanfran TypeScript export.
    kind: 0 = row, 1 = col, 2 = region, 3 = 2x2 box (top-left at (idx, idx2)). -/
structure ApiGroup where
  kind : Nat
  idx : Nat
  idx2 : Nat
  deriving Repr

/-- Plain data representation of a deduction step for leanfran TypeScript export.
    rule: 0 = placeSingle, 1 = excludeConflict, 2 = groupContainment,
          3 = commonNeighbor, 4 = subsetExclusion, 5 = mixedHall, 6 = forcingChain. -/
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

/-- Plain data representation of reverse-inferred justification for a player move.
    mode: 0 = not logically deducible yet from prevState,
          1 = direct single-step deduction,
          2 = multi-step lookahead chain. -/
structure ApiMoveExplanation where
  mode : Nat
  level : Nat
  steps : List ApiAction
  deriving Repr

private def toApiGroup {n : Nat} : Group n → ApiGroup
  | .row r => { kind := 0, idx := r.val, idx2 := 0 }
  | .col c => { kind := 1, idx := c.val, idx2 := 0 }
  | .reg g => { kind := 2, idx := g.val, idx2 := 0 }

private def toApiSlot {n : Nat} : Slot n → ApiGroup
  | .group G => toApiGroup G
  | .box2 r c => { kind := 3, idx := r.val, idx2 := c.val }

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
  | .mixedHall Gs₁ Ss₂ _ q =>
    { level := 5, rule := 5, targetRow := q.1.val, targetCol := q.2.val,
      fromRow := 0, fromCol := 0,
      groups1 := Gs₁.map toApiGroup, groups2 := Ss₂.map toApiSlot }
  | .forcingChain G q =>
    { level := 6, rule := 6, targetRow := q.1.val, targetCol := q.2.val,
      fromRow := 0, fromCol := 0, groups1 := [toApiGroup G], groups2 := [] }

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
  | .mixedHall Gs₁ Ss₂ _ _ =>
    (allCoords n).filter fun q =>
      decide (st q.1 q.2 = .unknown) &&
      Ss₂.any fun S => checkActionB b st (.mixedHall Gs₁ Ss₂ S q)
  | .forcingChain G _ =>
    let results := branchResultsForGroup b st G
    (allCoords n).filter fun q =>
      decide (st q.1 q.2 = .unknown) && branchEliminatesB q results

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
    | mixedHall Gs₁ Ss₂ S₀ r0 =>
      simp only [collectBatchTargets, List.mem_filter, Bool.and_eq_true, List.any_eq_true] at hq
      obtain ⟨S, _, hchk⟩ := hq.2.2
      exact checkActionB_sound hchk
    | forcingChain G r0 =>
      simp only [collectBatchTargets, List.mem_filter, Bool.and_eq_true] at hq
      exact forcingChain_of_branchResults hq.2.2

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

/-! ### Deduction level classifier & reverse-inference explainer for player moves -/

private def findPlaceLv1 {n : Nat} (b : Board n) (st : BoardState n) (q : Coord n) :
    Option (Action n) :=
  (allGroups n).findSome? fun G =>
    if checkActionB b st (.placeSingle G q) then some (.placeSingle G q) else none

private def findExcludeLv1 {n : Nat} (b : Board n) (st : BoardState n) (q : Coord n) :
    Option (Action n) :=
  (allCoords n).findSome? fun p =>
    if checkActionB b st (.excludeConflict p q) then some (.excludeConflict p q) else none

private def findExcludeLv2 {n : Nat} (b : Board n) (st : BoardState n) (q : Coord n) :
    Option (Action n) :=
  let regGroups := (allFins n).map Group.reg
  let lineGroups := (allFins n).map Group.row ++ (allFins n).map Group.col
  let qReg := Group.reg (b.region q.1 q.2)
  let qRow := Group.row q.1
  let qCol := Group.col q.2
  let p1 := regGroups.findSome? fun g =>
    if checkActionB b st (.groupContainment g qRow q) then some (.groupContainment g qRow q)
    else if checkActionB b st (.groupContainment g qCol q) then some (.groupContainment g qCol q)
    else none
  match p1 with
  | some act => some act
  | none =>
    lineGroups.findSome? fun line =>
      if checkActionB b st (.groupContainment line qReg q) then some (.groupContainment line qReg q)
      else none

private def findExcludeLv3 {n : Nat} (b : Board n) (st : BoardState n) (q : Coord n) :
    Option (Action n) :=
  (allGroups n).findSome? fun G =>
    if checkActionB b st (.commonNeighbor G q) then some (.commonNeighbor G q) else none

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

private def findExcludeLv4Family {n : Nat} (b : Board n) (st : BoardState n) (q : Coord n)
    (srcGroups : List (Group n)) (proj : Coord n → Group n) : Option (Action n) :=
  let H₀ := proj q
  let active := srcGroups.filterMap fun G =>
    if inGroupB b G q then none
    else
      let cells := groupCells b G
      if cells.any (fun p => decide (st p.1 p.2 = .placed)) then none
      else
        let opens := cells.filter (fun p => decide (st p.1 p.2 ≠ .excluded))
        if opens.isEmpty then none else some (G, dedupListApi (opens.map proj))
  let maxK := min 3 (if active.length ≥ 2 then active.length - 1 else 0)
  (List.range maxK).findSome? fun idx =>
    let k := idx + 2
    (subsetsOfSizeApi k active).findSome? fun pairs =>
      let Gs₂ := dedupListApi (pairs.flatMap Prod.snd)
      let Gs₁ := pairs.map Prod.fst
      if Gs₂.length == k && Gs₂.any (fun H => decide (H = H₀)) &&
         checkActionB b st (.subsetExclusion Gs₁ Gs₂ H₀ q) then
        some (.subsetExclusion Gs₁ Gs₂ H₀ q)
      else none

private def findExcludeLv4 {n : Nat} (b : Board n) (st : BoardState n) (q : Coord n) :
    Option (Action n) :=
  let regGroups := (allFins n).map Group.reg
  let rowGroups := (allFins n).map Group.row
  let colGroups := (allFins n).map Group.col
  match findExcludeLv4Family b st q regGroups (fun p => Group.row p.1) with
  | some act => some act
  | none =>
    match findExcludeLv4Family b st q regGroups (fun p => Group.col p.2) with
    | some act => some act
    | none =>
      match findExcludeLv4Family b st q rowGroups (fun p => Group.reg (b.region p.1 p.2)) with
      | some act => some act
      | none => findExcludeLv4Family b st q colGroups (fun p => Group.reg (b.region p.1 p.2))

private def findExcludeLv5Family {n : Nat} (b : Board n) (st : BoardState n) (q : Coord n)
    (srcGroups : List (Group n)) (allowRow allowCol allowReg : Bool) (maxK : Nat) :
    Option (Action n) :=
  let active := srcGroups.filterMap fun G =>
    if inGroupB b G q then none
    else
      let cells := groupCells b G
      if cells.any (fun p => decide (st p.1 p.2 = .placed)) then none
      else
        let opens := cells.filter (fun p => decide (st p.1 p.2 ≠ .excluded))
        if opens.isEmpty then none else some (G, opens)
  let limit := min maxK (if active.length ≥ 2 then active.length - 1 else 0)
  (List.range limit).findSome? fun idx =>
    let k := idx + 2
    (subsetsOfSizeApi k active).findSome? fun pairs =>
      let unionOpens := pairs.flatMap Prod.snd
      let Gs₁ := pairs.map Prod.fst
      let onCover (Ss₂ : List (Slot n)) : Option (Action n) :=
        Ss₂.findSome? fun S₀ =>
          if checkActionB b st (.mixedHall Gs₁ Ss₂ S₀ q) then
            some (Action.mixedHall Gs₁ Ss₂ S₀ q)
          else none
      searchSlotCover b allowRow allowCol allowReg onCover k unionOpens []

private def findExcludeLv5 {n : Nat} (b : Board n) (st : BoardState n) (q : Coord n) :
    Option (Action n) :=
  let regGroups := (allFins n).map Group.reg
  let rowGroups := (allFins n).map Group.row
  let colGroups := (allFins n).map Group.col
  match findExcludeLv5Family b st q regGroups true true false 2 with
  | some act => some act
  | none =>
    match findExcludeLv5Family b st q rowGroups false true true 1 with
    | some act => some act
    | none => findExcludeLv5Family b st q colGroups true false true 1

private def findExcludeLv6 {n : Nat} (b : Board n) (st : BoardState n) (q : Coord n) :
    Option (Action n) :=
  (allGroups n).findSome? fun G =>
    let opens := openCells b st G
    if (opens.length == 2 || opens.length == 3) &&
       !(opens.any fun p => decide (st p.1 p.2 = .placed)) &&
       checkActionB b st (.forcingChain G q) then
      some (.forcingChain G q)
    else none

/-- Reverse-infer the lowest-level direct deduction action (Levels 1-6) that justifies
    excluding `q` from the visible board state `st`. -/
def explainExclude {n : Nat} (b : Board n) (st : BoardState n) (q : Coord n) : Option (Action n) :=
  match findExcludeLv1 b st q with
  | some act => some act
  | none =>
    match findExcludeLv2 b st q with
    | some act => some act
    | none =>
      match findExcludeLv3 b st q with
      | some act => some act
      | none =>
        match findExcludeLv4 b st q with
        | some act => some act
        | none =>
          match findExcludeLv5 b st q with
          | some act => some act
          | none => findExcludeLv6 b st q

/-- Classify the minimum deduction level (1-6) that justifies excluding `q` from `st`,
    or 0 if `q` cannot be logically excluded at Levels 1-6 yet. -/
def classifyExclude {n : Nat} (b : Board n) (st : BoardState n) (q : Coord n) : Nat :=
  match explainExclude b st q with
  | some act => act.level
  | none => 0

private theorem searchSlotCover_sound {n : Nat} {b : Board n} {st : BoardState n} {q : Coord n}
    {allowRow allowCol allowReg : Bool} {onCover : List (Slot n) → Option (Action n)}
    (hon : ∀ Ss act, onCover Ss = some act →
      Step b st (applyAction st act) ∧ applyAction st act = setMark st q .excluded) :
    ∀ (k : Nat) (cells : List (Coord n)) (acc : List (Slot n)) (act : Action n),
      searchSlotCover b allowRow allowCol allowReg onCover k cells acc = some act →
      Step b st (applyAction st act) ∧ applyAction st act = setMark st q .excluded
  | 0, [], acc, act, h => hon acc.reverse act h
  | 0, _ :: _, _, _, h => by cases h
  | 1, [], _, _, h => by cases h
  | 1, p0 :: rest, acc, act, h => by
    simp only [searchSlotCover] at h
    rw [List.findSome?_eq_some_iff] at h
    obtain ⟨_, S, _, _, hS, _⟩ := h
    split at hS
    · exact hon (S :: acc).reverse act hS
    · cases hS
  | k + 2, [], _, _, h => by cases h
  | k + 2, p0 :: rest, acc, act, h => by
    simp only [searchSlotCover] at h
    rw [List.findSome?_eq_some_iff] at h
    obtain ⟨_, S, _, _, hS, _⟩ := h
    exact searchSlotCover_sound hon (k + 1) _ (S :: acc) act hS

private theorem findExcludeLv4Family_sound {n : Nat} {b : Board n} {st : BoardState n} {q : Coord n}
    {srcGroups : List (Group n)} {proj : Coord n → Group n} {act : Action n}
    (h : findExcludeLv4Family b st q srcGroups proj = some act) :
    Step b st (applyAction st act) ∧ applyAction st act = setMark st q .excluded := by
  unfold findExcludeLv4Family at h
  rw [List.findSome?_eq_some_iff] at h
  obtain ⟨_, idx, _, _, hidx, _⟩ := h
  rw [List.findSome?_eq_some_iff] at hidx
  obtain ⟨_, pairs, _, _, hbody, _⟩ := hidx
  dsimp only at hbody
  split at hbody
  · rename_i hcond
    simp only [Bool.and_eq_true] at hcond
    injection hbody with hEq
    subst hEq
    exact ⟨checkActionB_sound hcond.2, rfl⟩
  · cases hbody

private theorem findExcludeLv5Family_sound {n : Nat} {b : Board n} {st : BoardState n} {q : Coord n}
    {srcGroups : List (Group n)} {allowRow allowCol allowReg : Bool} {maxK : Nat} {act : Action n}
    (h : findExcludeLv5Family b st q srcGroups allowRow allowCol allowReg maxK = some act) :
    Step b st (applyAction st act) ∧ applyAction st act = setMark st q .excluded := by
  unfold findExcludeLv5Family at h
  rw [List.findSome?_eq_some_iff] at h
  obtain ⟨_, idx, _, _, hidx, _⟩ := h
  rw [List.findSome?_eq_some_iff] at hidx
  obtain ⟨_, pairs, _, _, hGs, _⟩ := hidx
  dsimp only at hGs
  apply searchSlotCover_sound (onCover := fun Ss₂ =>
    Ss₂.findSome? fun S₀ =>
      if checkActionB b st (.mixedHall (pairs.map Prod.fst) Ss₂ S₀ q) then
        some (Action.mixedHall (pairs.map Prod.fst) Ss₂ S₀ q)
      else none) ?_ _ _ _ act hGs
  intro Ss₂ a ha
  rw [List.findSome?_eq_some_iff] at ha
  obtain ⟨_, S₀, _, _, hS₀, _⟩ := ha
  split at hS₀
  · rename_i hchk
    injection hS₀ with hEq
    subst hEq
    exact ⟨checkActionB_sound hchk, rfl⟩
  · cases hS₀

/-- Soundness theorem for reverse-inferred move explanation: every action returned by
    `explainExclude` is a provably sound `Step` that excludes `q` from `st`. -/
theorem explainExclude_sound {n : Nat} {b : Board n} {st : BoardState n} {q : Coord n}
    {act : Action n} (h : explainExclude b st q = some act) :
    Step b st (applyAction st act) ∧ applyAction st act = setMark st q .excluded := by
  unfold explainExclude at h
  cases h1 : findExcludeLv1 b st q with
  | some a1 =>
    rw [h1] at h; injection h with hEq; subst hEq
    unfold findExcludeLv1 at h1
    rw [List.findSome?_eq_some_iff] at h1
    obtain ⟨_, p, _, _, hp, _⟩ := h1
    split at hp
    · rename_i hchk
      injection hp with hEq; subst hEq
      exact ⟨checkActionB_sound hchk, rfl⟩
    · cases hp
  | none =>
    rw [h1] at h
    cases h2 : findExcludeLv2 b st q with
    | some a2 =>
      rw [h2] at h; injection h with hEq; subst hEq
      unfold findExcludeLv2 at h2
      dsimp only at h2
      split at h2
      · rename_i a2' h2a
        injection h2 with hEq; subst hEq
        rw [List.findSome?_eq_some_iff] at h2a
        obtain ⟨_, g, _, _, hg, _⟩ := h2a
        split at hg
        · rename_i hchk
          injection hg with hEq; subst hEq
          exact ⟨checkActionB_sound hchk, rfl⟩
        · split at hg
          · rename_i hchk
            injection hg with hEq; subst hEq
            exact ⟨checkActionB_sound hchk, rfl⟩
          · cases hg
      · rw [List.findSome?_eq_some_iff] at h2
        obtain ⟨_, line, _, _, hl, _⟩ := h2
        split at hl
        · rename_i hchk
          injection hl with hEq; subst hEq
          exact ⟨checkActionB_sound hchk, rfl⟩
        · cases hl
    | none =>
      rw [h2] at h
      cases h3 : findExcludeLv3 b st q with
      | some a3 =>
        rw [h3] at h; injection h with hEq; subst hEq
        unfold findExcludeLv3 at h3
        rw [List.findSome?_eq_some_iff] at h3
        obtain ⟨_, G, _, _, hG, _⟩ := h3
        split at hG
        · rename_i hchk
          injection hG with hEq; subst hEq
          exact ⟨checkActionB_sound hchk, rfl⟩
        · cases hG
      | none =>
        rw [h3] at h
        cases h4 : findExcludeLv4 b st q with
        | some a4 =>
          rw [h4] at h; injection h with hEq; subst hEq
          unfold findExcludeLv4 at h4
          dsimp only at h4
          split at h4
          · rename_i a4' h4a; injection h4 with hEq; subst hEq
            exact findExcludeLv4Family_sound h4a
          · split at h4
            · rename_i a4' h4b; injection h4 with hEq; subst hEq
              exact findExcludeLv4Family_sound h4b
            · split at h4
              · rename_i a4' h4c; injection h4 with hEq; subst hEq
                exact findExcludeLv4Family_sound h4c
              · exact findExcludeLv4Family_sound h4
        | none =>
          rw [h4] at h
          cases h5 : findExcludeLv5 b st q with
          | some a5 =>
            rw [h5] at h; injection h with hEq; subst hEq
            unfold findExcludeLv5 at h5
            dsimp only at h5
            split at h5
            · rename_i a5' h5a; injection h5 with hEq; subst hEq
              exact findExcludeLv5Family_sound h5a
            · split at h5
              · rename_i a5' h5b; injection h5 with hEq; subst hEq
                exact findExcludeLv5Family_sound h5b
              · exact findExcludeLv5Family_sound h5
          | none =>
            rw [h5] at h
            unfold findExcludeLv6 at h
            rw [List.findSome?_eq_some_iff] at h
            obtain ⟨_, G, _, _, hG, _⟩ := h
            dsimp only at hG
            split at hG
            · rename_i hcond
              simp only [Bool.and_eq_true] at hcond
              injection hG with hEq; subst hEq
              exact ⟨checkActionB_sound hcond.2, rfl⟩
            · cases hG

/-- Soundness theorem for move scoring: whenever `classifyExclude` awards a positive
    deduction level (1-6) for excluding `q`, that exclusion is a provably sound `Step`. -/
theorem classifyExclude_sound {n : Nat} {b : Board n} {st : BoardState n} {q : Coord n}
    (hpos : 0 < classifyExclude b st q) :
    Step b st (setMark st q .excluded) := by
  unfold classifyExclude at hpos
  cases hex : explainExclude b st q with
  | none =>
    rw [hex] at hpos
    dsimp only at hpos
    omega
  | some act =>
    obtain ⟨hstep, happly⟩ := explainExclude_sound hex
    rwa [happly] at hstep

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

/-- Classify the deduction level (1-6) of a player move at `(r, c)` with `mark`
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
              -- Otherwise check minimum deduction level (1..6) from `prevFlatState` needed to force `q`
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
                    | none =>
                      match runUntilPlaced 5 b q fuel arr 0 with
                      | some lv => lv
                      | none =>
                        match runUntilPlaced 6 b q fuel arr 0 with
                        | some lv => lv
                        | none => 1
          else 0
        else 0
      else 0
    else 0
  else 0

private def actionTarget {n : Nat} : Action n → Coord n
  | .placeSingle _ p => p
  | .excludeConflict _ q => q
  | .groupContainment _ _ q => q
  | .commonNeighbor _ q => q
  | .subsetExclusion _ _ _ q => q
  | .mixedHall _ _ _ q => q
  | .forcingChain _ q => q

private def actionDeps {n : Nat} (b : Board n) : Action n → List (Coord n)
  | .placeSingle G _ => groupCells b G
  | .excludeConflict p _ => [p]
  | .groupContainment G₁ _ _ => groupCells b G₁
  | .commonNeighbor G _ => groupCells b G
  | .subsetExclusion Gs₁ _ _ _ => Gs₁.flatMap (groupCells b)
  | .mixedHall Gs₁ _ _ _ => Gs₁.flatMap (groupCells b)
  | .forcingChain _ _ => allCoords n

private def pruneTraceForTarget {n : Nat} (b : Board n) (target : Coord n)
    (trace : List (Action n)) : List (Action n) :=
  let rec go (rev : List (Action n)) (needed : List (Coord n)) (kept : List (Action n)) :
      List (Action n) :=
    match rev with
    | [] => kept
    | act :: rest =>
      let t := actionTarget act
      if needed.any (fun p => decide (p = t)) then
        go rest (actionDeps b act ++ needed) (act :: kept)
      else
        go rest needed kept
  go trace.reverse [target] []

private def runUntilMarkTrace {n : Nat} (maxLevel : Nat) (b : Board n)
    (target : Coord n) (desired : CellMark) :
    Nat → Array CellMark → List (Action n) → Option (List (Action n))
  | 0, _, _ => none
  | fuel + 1, arr, acc =>
    let st := toBoardState n arr
    if st target.1 target.2 == desired then
      some acc.reverse
    else
      match findNextAction maxLevel b st with
      | none => none
      | some act =>
        if checkActionB b st act then
          let nextArr := applyActionFlat arr act
          let nextAcc := act :: acc
          if (toBoardState n nextArr) target.1 target.2 == desired then
            some nextAcc.reverse
          else
            runUntilMarkTrace maxLevel b target desired fuel nextArr nextAcc
        else none

private def findMinimalTrace {n : Nat} (b : Board n) (target : Coord n) (desired : CellMark)
    (arr : Array CellMark) (fuel : Nat) : Option (List (Action n)) :=
  ([1, 2, 3, 4, 5, 6] : List Nat).findSome? fun lv =>
    runUntilMarkTrace lv b target desired fuel arr []

/-- Reverse-infer why a player's move at `(r, c)` with `mark` (`1 = place`, `2 = exclude`)
    can be deduced from `prevFlatState`. Returns either a direct single-step deduction
    (`mode = 1`), a minimal pruned multi-step lookahead chain (`mode = 2`), or `mode = 0`
    if not yet logically deducible from `prevFlatState`. -/
def explainMoveFlat (n : Nat) (flatRegions : Array Nat) (prevFlatState : Array Nat)
    (r c mark : Nat) : ApiMoveExplanation :=
  if hpos : 0 < n then
    if flatRegions.size == n * n && prevFlatState.size == n * n then
      if hr : r < n then
        if hc : c < n then
          let b := boardOfFlat n hpos flatRegions
          let q : Coord n := (⟨r, hr⟩, ⟨c, hc⟩)
          let st0 := setMark (stateOfFlat n prevFlatState) q .unknown
          if mark == 2 then
            match explainExclude b st0 q with
            | some act =>
              { mode := 1, level := act.level, steps := [toApiAction act] }
            | none =>
              let arr0 := setFlat (stateToFlatArray n prevFlatState) q .unknown
              let fuel := 2 * n * n + 8
              match findMinimalTrace b q .excluded arr0 fuel with
              | some rawTrace =>
                let chain := pruneTraceForTarget b q rawTrace
                let lv := chain.foldl (fun acc a => max acc a.level) 1
                let mode := if chain.length == 1 then 1 else 2
                { mode := mode, level := lv, steps := chain.map toApiAction }
              | none => { mode := 0, level := 0, steps := [] }
          else if mark == 1 then
            match findPlaceLv1 b st0 q with
            | some act =>
              { mode := 1, level := 1, steps := [toApiAction act] }
            | none =>
              let arr0 := setFlat (stateToFlatArray n prevFlatState) q .unknown
              let fuel := 2 * n * n + 8
              match findMinimalTrace b q .placed arr0 fuel with
              | some rawTrace =>
                let chain := pruneTraceForTarget b q rawTrace
                let lv := chain.foldl (fun acc a => max acc a.level) 1
                let mode := if chain.length == 1 then 1 else 2
                { mode := mode, level := lv, steps := chain.map toApiAction }
              | none => { mode := 0, level := 0, steps := [] }
          else { mode := 0, level := 0, steps := [] }
        else { mode := 0, level := 0, steps := [] }
      else { mode := 0, level := 0, steps := [] }
    else { mode := 0, level := 0, steps := [] }
  else { mode := 0, level := 0, steps := [] }

end Pekopuzzle
