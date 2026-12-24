import Pekopuzzle.Solver

namespace Pekopuzzle

/-- Kind of a group or slot, exported as a TypeScript string literal union. -/
inductive ApiGroupKind where
  | row
  | col
  | region
  | box2
  deriving DecidableEq, Repr

/-- Deduction rule of an exported step, named after the constructors of `Action`. -/
inductive ApiRule where
  | placeSingle
  | excludeConflict
  | groupContainment
  | commonNeighbor
  | commonConflict
  | subsetExclusion
  | mixedHall
  deriving DecidableEq, Repr

/-- How a player move is justified: `undetermined` when it is not deducible yet, `direct`
    for a single deduction step, and `chain` for a multi-step lookahead. -/
inductive ApiExplanationMode where
  | undetermined
  | direct
  | chain
  deriving DecidableEq, Repr

/-- Plain data representation of a group or slot for leanfran TypeScript export.
    A row, column, or region is identified by `idx`; a 2x2 box has its top-left cell
    at `(idx, idx2)`. -/
structure ApiGroup where
  kind : ApiGroupKind
  idx : Nat
  idx2 : Nat
  deriving Repr

/-- Plain data representation of a deduction step for leanfran TypeScript export. -/
structure ApiAction where
  level : Nat
  rule : ApiRule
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

/-- Plain data representation of reverse-inferred justification for a player move. -/
structure ApiMoveExplanation where
  mode : ApiExplanationMode
  level : Nat
  steps : List ApiAction
  deriving Repr

private def toApiGroup {n : Nat} : Group n → ApiGroup
  | .row r => { kind := .row, idx := r.val, idx2 := 0 }
  | .col c => { kind := .col, idx := c.val, idx2 := 0 }
  | .reg g => { kind := .region, idx := g.val, idx2 := 0 }

private def toApiSlot {n : Nat} : Slot n → ApiGroup
  | .group G => toApiGroup G
  | .box2 r c => { kind := .box2, idx := r.val, idx2 := c.val }

private def toApiAction {n : Nat} : Action n → ApiAction
  | .placeSingle G p =>
    { level := 1, rule := .placeSingle, targetRow := p.1.val, targetCol := p.2.val,
      fromRow := 0, fromCol := 0, groups1 := [toApiGroup G], groups2 := [] }
  | .excludeConflict p q =>
    { level := 1, rule := .excludeConflict, targetRow := q.1.val, targetCol := q.2.val,
      fromRow := p.1.val, fromCol := p.2.val, groups1 := [], groups2 := [] }
  | .groupContainment G₁ G₂ q =>
    { level := 2, rule := .groupContainment, targetRow := q.1.val, targetCol := q.2.val,
      fromRow := 0, fromCol := 0, groups1 := [toApiGroup G₁], groups2 := [toApiGroup G₂] }
  | .commonNeighbor G q =>
    { level := 3, rule := .commonNeighbor, targetRow := q.1.val, targetCol := q.2.val,
      fromRow := 0, fromCol := 0, groups1 := [toApiGroup G], groups2 := [] }
  | .commonConflict G q =>
    { level := 3, rule := .commonConflict, targetRow := q.1.val, targetCol := q.2.val,
      fromRow := 0, fromCol := 0, groups1 := [toApiGroup G], groups2 := [] }
  | .subsetExclusion Gs₁ Gs₂ _ q =>
    { level := 4, rule := .subsetExclusion, targetRow := q.1.val, targetCol := q.2.val,
      fromRow := 0, fromCol := 0,
      groups1 := Gs₁.map toApiGroup, groups2 := Gs₂.map toApiGroup }
  | .mixedHall Gs₁ Ss₂ _ q =>
    { level := 5, rule := .mixedHall, targetRow := q.1.val, targetCol := q.2.val,
      fromRow := 0, fromCol := 0,
      groups1 := Gs₁.map toApiGroup, groups2 := Ss₂.map toApiSlot }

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

private def validFlatRegions (n : Nat) (flatRegions : Array Nat) : Bool :=
  flatRegions.size == n * n && flatRegions.all (fun v => decide (v < n))

/-- Solve a flat n*n region board purely by Lean-verified deduction rules up to `maxLevel`. -/
def solveFlat (n : Nat) (maxLevel : Nat) (flatRegions : Array Nat) : ApiSolveResult :=
  if hpos : 0 < n then
    if validFlatRegions n flatRegions then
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

private abbrev HintChoice (n : Nat) := Option (Action n × Nat)

private def preferHint {n : Nat} (best : HintChoice n) (targets : List (Coord n))
    (make : Coord n → Action n) : HintChoice n :=
  match targets with
  | [] => best
  | q :: _ =>
    let count := targets.length
    match best with
    | none => some (make q, count)
    | some (_, size) => if count > size then some (make q, count) else best

private abbrev HintGroup (n : Nat) := Group n × List (Coord n)

private def bestHall {n : Nat} (b : Board n) (unknown : List (Coord n))
    (active : List (HintGroup n)) (proj : Coord n → Group n) (best : HintChoice n) :
    HintChoice n :=
  let projected := active.map fun (g, ps) => (g, dedupList (ps.map proj))
  [2, 3, 4].foldl (fun best k =>
    (hallCandidates k projected).foldl (fun best pairs =>
      let dst := dedupList (pairs.flatMap Prod.snd)
      if dst.length != k then best else
      let src := pairs.map Prod.fst
      let targets := unknown.filter fun q =>
        dst.contains (proj q) && src.all (fun g => !inGroupB b g q)
      preferHint best targets fun q => .subsetExclusion src dst (proj q) q
    ) best
  ) best

private def bestCover {n : Nat} (b : Board n) (unknown : List (Coord n))
    (src : List (Group n)) (options : Array (List (Slot n))) :
    Nat → List (Coord n) → List (Slot n) → HintChoice n → HintChoice n
  | 0, [], acc, best =>
    let dst := acc.reverse
    let targets := unknown.filter fun q =>
      dst.any (fun s => inSlotB b s q) && src.all (fun g => !inGroupB b g q)
    match targets with
    | [] => best
    | q :: _ =>
      match dst.find? (fun s => inSlotB b s q) with
      | none => best
      | some slot => preferHint best targets fun p => .mixedHall src dst slot p
  | 0, _ :: _, _, best => best
  | _ + 1, [], _, best => best
  | k + 1, p :: ps, acc, best =>
    (options.getD (cellIdx p) []).foldl (fun best s =>
      if k == 0 then
        if ps.all (inSlotB b s) then bestCover b unknown src options 0 [] (s :: acc) best
        else best
      else
        let rest := ps.filter fun q => !inSlotB b s q
        bestCover b unknown src options k rest (s :: acc) best
    ) best

private def bestMixedHall {n : Nat} (b : Board n) (unknown : List (Coord n))
    (active : List (HintGroup n)) (allowRow allowCol allowReg : Bool)
    (k : Nat) (best : HintChoice n) : HintChoice n :=
  if active.length < k then best else
  let options := ((allCoords n).map (slotsContainingCell b allowRow allowCol allowReg)).toArray
  (subsetsOfSize k active).foldl (fun best pairs =>
    let src := pairs.map Prod.fst
    bestCover b unknown src options k (pairs.flatMap Prod.snd) [] best
  ) best

private def selectHint {n : Nat} (maxLevel : Nat) (b : Board n) (st : BoardState n) :
    Option (Action n) :=
  let unknown := (allCoords n).filter fun q => st q.1 q.2 == .unknown
  let placed := (allCoords n).filter fun p => st p.1 p.2 == .placed
  let active (mk : Fin n → Group n) := (allFins n).filterMap fun i =>
    let g := mk i
    let ps := openCells b st g
    if ps.isEmpty || ps.any (fun p => st p.1 p.2 == .placed) then none else some (g, ps)
  let rows := active .row
  let cols := active .col
  let regs := active .reg
  let groups := rows ++ cols ++ regs
  let placement := groups.findSome? fun (g, ps) =>
    match ps with
    | [p] => some (Action.placeSingle g p)
    | _ => none
  match placement with
  | some act => some act
  | none =>
  let conflict := placed.foldl (fun best p =>
    preferHint best (unknown.filter (conflictsB b p)) (.excludeConflict p)) none
  match conflict with
  | some (act, _) => some act
  | none =>
  let best : HintChoice n := none
  let region := fun (p : Coord n) => Group.reg (b.region p.1 p.2)
  let locked (dst : Coord n → Group n) (best : HintChoice n) (pair : HintGroup n) :=
    match pair.2 with
    | p :: q :: rest =>
      let g := dst p
      if (q :: rest).all (inGroupB b g) then
        preferHint best (unknown.filter fun t => inGroupB b g t && !inGroupB b pair.1 t)
          (.groupContainment pair.1 g)
      else best
    | _ => best
  let best := if maxLevel < 2 then best else
    let best := regs.foldl (fun best pair =>
      locked (fun p => .col p.2) (locked (fun p => .row p.1) best pair) pair) best
    (rows ++ cols).foldl (locked region) best
  let common (rel : Coord n → Coord n → Bool) (mk : Group n → Coord n → Action n)
      (best : HintChoice n) (pair : HintGroup n) :=
    if pair.2.length < 2 then best else
    preferHint best (unknown.filter fun q => pair.2.all (fun p => rel p q)) (mk pair.1)
  let best := if maxLevel < 3 then best else
    let best := groups.foldl (common isAdjacentB .commonNeighbor) best
    groups.foldl (common (conflictsB b) .commonConflict) best
  let best := if maxLevel < 4 then best else
    let best := bestHall b unknown regs (fun p => .row p.1) best
    let best := bestHall b unknown regs (fun p => .col p.2) best
    let best := bestHall b unknown rows region best
    bestHall b unknown cols region best
  let best := if maxLevel < 5 then best else
    let best := bestMixedHall b unknown regs true true false 2 best
    let best := bestMixedHall b unknown rows false true true 2 best
    let best := bestMixedHall b unknown cols true false true 2 best
    bestMixedHall b unknown regs true true false 3 best
  best.map Prod.fst

/-- Select a hint by rule level. A Level 1 forced placement comes first, then the Level 1
    conflict exclusion that rules out the most unknown cells. Only when no Level 1 move
    exists, select the largest Level 2 to `maxLevel` exclusion batch, breaking ties by
    rule order. -/
def findHintAction {n : Nat} (maxLevel : Nat) (b : Board n) (st : BoardState n) :
    Option (Action n) :=
  match selectHint maxLevel b st with
  | none => none
  | some act => if checkActionB b st act then some act else none

private theorem findHintAction_checked {n : Nat} {maxLevel : Nat} {b : Board n} {st : BoardState n}
    {act : Action n} (h : findHintAction maxLevel b st = some act) :
    checkActionB b st act = true := by
  unfold findHintAction at h
  cases hfind : selectHint maxLevel b st with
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
      exact hchk
    · cases h

/-- Every hint is a valid single deduction step on the visible board state. -/
theorem findHintAction_sound {n : Nat} {maxLevel : Nat} {b : Board n} {st : BoardState n}
    {act : Action n} (h : findHintAction maxLevel b st = some act) :
    Step b st (applyAction st act) :=
  checkActionB_sound (findHintAction_checked h)

/-- Find the next verified deduction step strictly from the current visible player state. -/
def findHintFlat (n : Nat) (maxLevel : Nat) (flatRegions : Array Nat) (flatState : Array Nat) :
    Option ApiAction :=
  if hpos : 0 < n then
    if validFlatRegions n flatRegions && flatState.size == n * n then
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
  | .commonConflict G _ =>
    (allCoords n).filter fun q =>
      decide (st q.1 q.2 = .unknown) && checkActionB b st (.commonConflict G q)
  | .subsetExclusion Gs₁ Gs₂ _ _ =>
    (allCoords n).filter fun q =>
      decide (st q.1 q.2 = .unknown) &&
      Gs₁.all (fun G => !inGroupB b G q) && Gs₂.any (fun H => inGroupB b H q)
  | .mixedHall Gs₁ Ss₂ _ _ =>
    (allCoords n).filter fun q =>
      decide (st q.1 q.2 = .unknown) &&
      Gs₁.all (fun G => !inGroupB b G q) && Ss₂.any (fun S => inSlotB b S q)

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
    have hvalid := findHintAction_checked hfind
    have hStep := checkActionB_sound hvalid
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
    | commonConflict G r0 =>
      simp only [collectBatchTargets, List.mem_filter, Bool.and_eq_true] at hq
      exact checkActionB_sound hq.2.2
    | subsetExclusion Gs₁ Gs₂ H₀ r0 =>
      simp only [collectBatchTargets, List.mem_filter, Bool.and_eq_true, List.any_eq_true] at hq
      obtain ⟨H, hmem, hin⟩ := hq.2.2
      apply checkActionB_sound (act := .subsetExclusion Gs₁ Gs₂ H q)
      simp only [checkActionB, Bool.and_eq_true] at hvalid ⊢
      exact ⟨⟨⟨hvalid.1.1.1, List.any_eq_true.mpr ⟨H, hmem, by simp⟩⟩, hin⟩, hq.2.1.2⟩
    | mixedHall Gs₁ Ss₂ S₀ r0 =>
      simp only [collectBatchTargets, List.mem_filter, Bool.and_eq_true, List.any_eq_true] at hq
      obtain ⟨S, hmem, hin⟩ := hq.2.2
      apply checkActionB_sound (act := .mixedHall Gs₁ Ss₂ S q)
      simp only [checkActionB, Bool.and_eq_true] at hvalid ⊢
      exact ⟨⟨⟨hvalid.1.1.1, List.any_eq_true.mpr ⟨S, hmem, by simp⟩⟩, hin⟩, hq.2.1.2⟩

/-- Find the next verified batched hint directly from the flat visible player state. -/
def findHintBatchFlat (n : Nat) (maxLevel : Nat) (flatRegions : Array Nat) (flatState : Array Nat) :
    Option ApiHintBatch :=
  if hpos : 0 < n then
    if validFlatRegions n flatRegions && flatState.size == n * n then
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

/-! ### Basic-rule auto placement (Level 1 only) -/

/-- Virtual Level 1b closure of `st` with respect to the given `placed` cells: every
    unknown cell conflicting with one of them is treated as excluded, and every other
    mark of `st` is kept as it is. -/
def basicClosureWith {n : Nat} (b : Board n) (st : BoardState n) (placed : List (Coord n)) :
    BoardState n :=
  fun r c =>
    if decide (st r c = .unknown) && placed.any (fun p => conflictsB b p (r, c)) then .excluded
    else st r c

/-- Virtual Level 1b closure of `st`: unknown cells that conflict with a placed cell are
    treated as excluded, without mutating the visible board. -/
def basicConflictClosure {n : Nat} (b : Board n) (st : BoardState n) : BoardState n :=
  basicClosureWith b st ((allCoords n).filter fun p => decide (st p.1 p.2 = .placed))

/-- The virtual Level 1b closure keeps compatibility with every valid solution. -/
theorem basicConflictClosure_compatible {n : Nat} {b : Board n} {st : BoardState n}
    {sol : Solution n} (hval : ValidSolution b sol) (hcomp : Compatible st sol) :
    Compatible (basicConflictClosure b st) sol := by
  constructor
  · intro r c h
    simp only [basicConflictClosure, basicClosureWith] at h
    split at h
    · cases h
    · exact hcomp.1 r c h
  · intro r c h
    simp only [basicConflictClosure, basicClosureWith] at h
    split at h
    · rename_i hcond
      simp only [Bool.and_eq_true, decide_eq_true_eq, List.any_eq_true, List.mem_filter] at hcond
      obtain ⟨_, p, ⟨_, hp⟩, hconf⟩ := hcond
      intro hs
      have hps : sol p.1 = p.2 := hcomp.1 p.1 p.2 hp
      exact valid_no_conflict b sol hval hps (q := (r, c)) hs
        ((conflictsB_eq_true_iff b p (r, c)).1 hconf)
    · exact hcomp.2 r c h

/-- Find a Pekora forced by the basic rules alone: after the virtual Level 1b closure,
    some row, column, or region has exactly one open cell, and that cell is still unknown
    on the visible board. -/
def findBasicAutoPlace {n : Nat} (b : Board n) (st : BoardState n) : Option (Action n) :=
  let placed := (allCoords n).filter fun p => decide (st p.1 p.2 = .placed)
  let st1 := basicClosureWith b st placed
  (allGroups n).findSome? fun G =>
    match openCells b st1 G with
    | [p] =>
      if st p.1 p.2 = .unknown then some (.placeSingle G p) else none
    | _ => none

private theorem inGroup_of_mem_groupCells {n : Nat} {b : Board n} {G : Group n} {p : Coord n}
    (h : p ∈ groupCells b G) : inGroup b G p := by
  cases G with
  | row r =>
    simp only [groupCells, List.mem_map] at h
    obtain ⟨c, _, rfl⟩ := h
    rfl
  | col c =>
    simp only [groupCells, List.mem_map] at h
    obtain ⟨r, _, rfl⟩ := h
    rfl
  | reg g =>
    simp only [groupCells, List.mem_filter, decide_eq_true_eq] at h
    exact h.2

/-- A group whose only open cell is `p` justifies a Level 1a placement at `p`. -/
private theorem placeSingle_of_openCells {n : Nat} {b : Board n} {st : BoardState n}
    {G : Group n} {p : Coord n} (h : openCells b st G = [p]) :
    Step b st (setMark st p .placed) := by
  have hmem : ∀ q, q ∈ openCells b st G ↔ q = p := by
    intro q
    rw [h, List.mem_singleton]
  have hp := (hmem p).2 rfl
  simp only [openCells, List.mem_filter, decide_eq_true_eq] at hp
  refine Step.placeSingle st G p (inGroup_of_mem_groupCells hp.1) ?_
  intro q hqG hqp
  by_cases hex : st q.1 q.2 = .excluded
  · exact hex
  · exfalso
    have hq : q ∈ openCells b st G := by
      simp only [openCells, List.mem_filter, decide_eq_true_eq]
      exact ⟨mem_groupCells_of_inGroup hqG, hex⟩
    exact hqp ((hmem q).1 hq)

/-- Soundness theorem for basic-rule auto placement: the returned action places an unknown
    cell `p`, it is a Level 1a step on the Level 1b closure of `st`, and every valid solution
    compatible with `st` stays compatible after placing at `p`. -/
theorem findBasicAutoPlace_sound {n : Nat} {b : Board n} {st : BoardState n} {act : Action n}
    (h : findBasicAutoPlace b st = some act) :
    ∃ G p, act = .placeSingle G p ∧ st p.1 p.2 = .unknown ∧
      Step b (basicConflictClosure b st) (setMark (basicConflictClosure b st) p .placed) ∧
      ∀ sol : Solution n, ValidSolution b sol → Compatible st sol →
        Compatible (setMark st p .placed) sol := by
  unfold findBasicAutoPlace at h
  rw [List.findSome?_eq_some_iff] at h
  obtain ⟨_, G, _, _, hG, _⟩ := h
  split at hG
  · rename_i p _
    split at hG
    · rename_i hopen hcond
      injection hG with hEq
      subst hEq
      have hstep : Step b (basicConflictClosure b st)
          (setMark (basicConflictClosure b st) p .placed) :=
        placeSingle_of_openCells hopen
      refine ⟨G, p, rfl, hcond, hstep, ?_⟩
      intro sol hval hcomp
      have hcomp1 := basicConflictClosure_compatible hval hcomp
      have hplaced := step_sound hstep hval hcomp1
      have hp : sol p.1 = p.2 := hplaced.1 p.1 p.2 (by simp [setMark])
      exact compatible_setMark_placed hcomp hp
    · cases hG
  · cases hG

/-- Find the next basic-rule forced Pekora directly from the flat visible player state. -/
def findBasicAutoPlaceFlat (n : Nat) (flatRegions : Array Nat) (flatState : Array Nat) :
    Option ApiAction :=
  if hpos : 0 < n then
    if validFlatRegions n flatRegions && flatState.size == n * n then
      let b := boardOfFlat n hpos flatRegions
      let st := stateOfFlat n flatState
      (findBasicAutoPlace b st).map toApiAction
    else none
  else none

/-- Check whether `solCols` is a valid solution for `flatRegions`. -/
def isValidSolutionFlat (n : Nat) (flatRegions : Array Nat) (solCols : Array Nat) : Bool :=
  if hpos : 0 < n then
    if validFlatRegions n flatRegions && solCols.size == n then
      let b := boardOfFlat n hpos flatRegions
      if solCols.all (fun c => decide (c < n)) then
        let sol : Solution n := fun r =>
          let c := solCols.getD r.val 0
          if hc : c < n then ⟨c, hc⟩ else ⟨0, hpos⟩
        isValidSolutionB b sol
      else false
    else false
  else false

/-- Soundness theorem for the exported solution check: an accepted `solCols` lists, row by row,
    the columns of a valid solution of the board. -/
theorem isValidSolutionFlat_sound (n : Nat) (flatRegions : Array Nat) (solCols : Array Nat)
    (hpos : 0 < n) (h : isValidSolutionFlat n flatRegions solCols = true) :
    ∃ sol : Solution n, (∀ r : Fin n, solCols[r.val]? = some (sol r).val) ∧
      ValidSolution (boardOfFlat n hpos flatRegions) sol := by
  unfold isValidSolutionFlat at h
  rw [dite_eq_left hpos] at h
  split at h
  · rename_i hshape
    simp only [Bool.and_eq_true, beq_iff_eq] at hshape
    dsimp only at h
    split at h
    · rename_i hbound
      refine ⟨_, ?_, isValidSolutionB_sound _ _ h⟩
      intro r
      have hr : r.val < solCols.size := by rw [hshape.2]; exact r.isLt
      have hlt : solCols[r.val] < n := by
        simpa using (Array.all_eq_true.mp hbound) r.val hr
      simp [hr, hlt]
    · cases h
  · cases h

/-! ### Screening candidate boards for the two highest difficulties

A bit represents a cell that can still contain a piece. Intersecting the conflicts
of a group's remaining candidates also handles singles and confinement. Hall steps
reuse the solver's finder. Only solveFlat can accept a puzzle and assign its tier. -/

private def cellBit {n : Nat} (p : Coord n) : Nat := 1 <<< cellIdx p

private def screenGroups {n : Nat} (b : Board n) : List (List (Nat × Nat)) :=
  let masks := ((allCoords n).map fun p =>
    (conflictCoords b p).foldl (fun bits q => bits ||| cellBit q) 0).toArray
  (allGroups n).map fun g =>
    (groupCells b g).map fun p => (cellBit p, masks.getD (cellIdx p) 0)

private def removeConflicts (remaining : Nat) (group : List (Nat × Nat)) : Nat :=
  let blocked := group.foldl (fun common (bit, conflicts) =>
    if remaining &&& bit == 0 then common else common &&& conflicts) remaining
  remaining ^^^ blocked

private def needsAdvancedRule {n : Nat} (b : Board n) (groups : List (List (Nat × Nat)))
    (level : Nat) : Nat → Nat → Bool
  | 0, _ => false
  | fuel + 1, remaining =>
    let next := groups.foldl removeConflicts remaining
    if next != remaining then needsAdvancedRule b groups level fuel next else
    let st : BoardState n := fun r c =>
      if remaining &&& cellBit (r, c) == 0 then .excluded else .unknown
    if groups.all (fun group => (group.filter (fun entry => remaining &&& entry.1 != 0)).length ≤ 1)
      then false
    else match findLevel4 b st with
      | none => level == 5 && (findLevel5 b st).isSome
      | some act =>
        if level == 4 then true else
        let targets := collectBatchTargets b st act
        let reduced := targets.foldl (fun bits p => bits ^^^ cellBit p) remaining
        needsAdvancedRule b groups level fuel reduced

/-- Cheap rejection of candidates that do not need Hall or Mixed Hall deductions. -/
def mayRequireHallFlat (n level : Nat) (flatRegions : Array Nat) : Bool :=
  if hpos : 0 < n then
    if !validFlatRegions n flatRegions then false else
    let b := boardOfFlat n hpos flatRegions
    needsAdvancedRule b (screenGroups b) level (n * n + 1) ((1 <<< (n * n)) - 1)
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
  let adjOpt := (allGroups n).findSome? fun G =>
    if checkActionB b st (.commonNeighbor G q) then some (.commonNeighbor G q) else none
  match adjOpt with
  | some act => some act
  | none =>
    (allGroups n).findSome? fun G =>
      if checkActionB b st (.commonConflict G q) then some (.commonConflict G q) else none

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
        if opens.isEmpty then none else some (G, dedupList (opens.map proj))
  let maxK := min 3 (if active.length ≥ 2 then active.length - 1 else 0)
  (List.range maxK).findSome? fun idx =>
    let k := idx + 2
    (hallCandidates k active).findSome? fun pairs =>
      let Gs₂ := dedupList (pairs.flatMap Prod.snd)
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
  let qSlots := slotsContainingCell b allowRow allowCol allowReg q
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
    (subsetsOfSize k active).findSome? fun pairs =>
      let unionOpens := pairs.flatMap Prod.snd
      if !(unionOpens.any fun p => qSlots.any fun S => inSlotB b S p) then none
      else
        let Gs₁ := pairs.map Prod.fst
        let onCover (Ss₂ : List (Slot n)) : Option (Action n) :=
          Ss₂.findSome? fun S₀ =>
            if inSlotB b S₀ q && checkActionB b st (.mixedHall Gs₁ Ss₂ S₀ q) then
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

/-- Reverse-infer the lowest-level direct deduction action (Levels 1-5) that justifies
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
        | none => findExcludeLv5 b st q

/-- Classify the minimum deduction level (1-5) that justifies excluding `q` from `st`,
    or 0 if `q` cannot be logically excluded at Levels 1-5 yet. -/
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
  split at hGs
  · cases hGs
  · apply searchSlotCover_sound (onCover := fun Ss₂ =>
      Ss₂.findSome? fun S₀ =>
        if inSlotB b S₀ q && checkActionB b st (.mixedHall (pairs.map Prod.fst) Ss₂ S₀ q) then
          some (Action.mixedHall (pairs.map Prod.fst) Ss₂ S₀ q)
        else none) ?_ _ _ _ act hGs
    intro Ss₂ a ha
    rw [List.findSome?_eq_some_iff] at ha
    obtain ⟨_, S₀, _, _, hS₀, _⟩ := ha
    split at hS₀
    · rename_i hcond
      simp only [Bool.and_eq_true] at hcond
      injection hS₀ with hEq
      subst hEq
      exact ⟨checkActionB_sound hcond.2, rfl⟩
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
        dsimp only at h3
        split at h3
        · rename_i a3' h3a
          injection h3 with hEq; subst hEq
          rw [List.findSome?_eq_some_iff] at h3a
          obtain ⟨_, G, _, _, hG, _⟩ := h3a
          split at hG
          · rename_i hchk
            injection hG with hEq; subst hEq
            exact ⟨checkActionB_sound hchk, rfl⟩
          · cases hG
        · rw [List.findSome?_eq_some_iff] at h3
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
          unfold findExcludeLv5 at h
          dsimp only at h
          split at h
          · rename_i a5' h5a; injection h with hEq; subst hEq
            exact findExcludeLv5Family_sound h5a
          · split at h
            · rename_i a5' h5b; injection h with hEq; subst hEq
              exact findExcludeLv5Family_sound h5b
            · exact findExcludeLv5Family_sound h

/-- Soundness theorem for move scoring: whenever `classifyExclude` awards a positive
    deduction level (1-5) for excluding `q`, that exclusion is a provably sound `Step`. -/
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

private def stateToFlatArray (n : Nat) (flatState : Array Nat) : Array CellMark :=
  Array.ofFn (n := n * n) fun i =>
    match flatState.getD i.val 0 with
    | 1 => .placed
    | 2 => .excluded
    | _ => .unknown

private def actionTarget {n : Nat} : Action n → Coord n
  | .placeSingle _ p => p
  | .excludeConflict _ q => q
  | .groupContainment _ _ q => q
  | .commonNeighbor _ q => q
  | .commonConflict _ q => q
  | .subsetExclusion _ _ _ q => q
  | .mixedHall _ _ _ q => q

private def actionDeps {n : Nat} (b : Board n) : Action n → List (Coord n)
  | .placeSingle G _ => groupCells b G
  | .excludeConflict p _ => [p]
  | .groupContainment G₁ _ _ => groupCells b G₁
  | .commonNeighbor G _ => groupCells b G
  | .commonConflict G _ => groupCells b G
  | .subsetExclusion Gs₁ _ _ _ => Gs₁.flatMap (groupCells b)
  | .mixedHall Gs₁ _ _ _ => Gs₁.flatMap (groupCells b)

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
  ([1, 2, 3, 4, 5] : List Nat).findSome? fun lv =>
    runUntilMarkTrace lv b target desired fuel arr []

private def noExplanation : ApiMoveExplanation :=
  { mode := .undetermined, level := 0, steps := [] }

/-- Replay a deduction chain from the flat state, checking every step with `checkActionB`. -/
def replayChain {n : Nat} (b : Board n) : Array CellMark → List (Action n) → Option (Array CellMark)
  | arr, [] => some arr
  | arr, act :: rest =>
    if checkActionB b (toBoardState n arr) act then replayChain b (applyActionFlat arr act) rest
    else none

/-- Whether replaying `chain` from the flat state succeeds and gives `q` the mark `desired`. -/
def chainReaches {n : Nat} (b : Board n) (q : Coord n) (desired : CellMark)
    (arr : Array CellMark) (chain : List (Action n)) : Bool :=
  match replayChain b arr chain with
  | some final => decide (toBoardState n final q.1 q.2 = desired)
  | none => false

/-- The deduction steps that justify `desired` at `q`: a direct step when one exists, otherwise
    the shortest checked lookahead chain. The pruned chain is preferred over the full trace,
    and neither is returned unless `chainReaches` accepts it. -/
def explainMarkSteps {n : Nat} (b : Board n) (q : Coord n) (desired : CellMark)
    (arr : Array CellMark) : Option (List (Action n)) :=
  let st := toBoardState n arr
  let direct := if desired == .placed then findPlaceLv1 b st q else explainExclude b st q
  match direct with
  | some act => some [act]
  | none =>
    match findMinimalTrace b q desired arr (2 * n * n + 8) with
    | none => none
    | some rawTrace =>
      [pruneTraceForTarget b q rawTrace, rawTrace].find? (chainReaches b q desired arr)

/-- Explain `desired` at `q` as exported data, or return the `undetermined` explanation. -/
def explainMark {n : Nat} (b : Board n) (q : Coord n) (desired : CellMark)
    (arr : Array CellMark) : ApiMoveExplanation :=
  match explainMarkSteps b q desired arr with
  | none => noExplanation
  | some chain =>
    { mode := if chain.length == 1 then .direct else .chain
      level := chain.foldl (fun acc a => max acc a.level) 0
      steps := chain.map toApiAction }

private theorem replayChain_sound {n : Nat} {b : Board n} :
    ∀ {chain : List (Action n)} {arr final : Array CellMark}, arr.size = n * n →
      replayChain b arr chain = some final →
      toBoardState n final = chain.foldl applyAction (toBoardState n arr) ∧
      Steps b (toBoardState n arr) (toBoardState n final)
  | [], arr, final, _, h => by
    simp only [replayChain, Option.some.injEq] at h
    subst h
    exact ⟨rfl, Steps.refl _⟩
  | act :: rest, arr, final, hsz, h => by
    unfold replayChain at h
    split at h
    · rename_i hchk
      have hsz' : (applyActionFlat arr act).size = n * n := by rw [applyActionFlat_size, hsz]
      obtain ⟨hfold, hsteps⟩ := replayChain_sound hsz' h
      rw [toBoardState_applyActionFlat hsz act] at hfold hsteps
      exact ⟨hfold, steps_prepend (checkActionB_sound hchk) hsteps⟩
    · cases h

private theorem findPlaceLv1_sound {n : Nat} {b : Board n} {st : BoardState n} {q : Coord n}
    {act : Action n} (h : findPlaceLv1 b st q = some act) :
    Step b st (applyAction st act) ∧ applyAction st act = setMark st q .placed := by
  unfold findPlaceLv1 at h
  rw [List.findSome?_eq_some_iff] at h
  obtain ⟨_, G, _, _, hG, _⟩ := h
  split at hG
  · rename_i hchk
    injection hG with hEq
    subst hEq
    exact ⟨checkActionB_sound hchk, rfl⟩
  · cases hG

/-- Every chain chosen for an explanation is a sequence of sound steps from the visible board
    that ends with the player's mark at `q`. -/
theorem explainMarkSteps_sound {n : Nat} {b : Board n} {q : Coord n} {desired : CellMark}
    {arr : Array CellMark} {chain : List (Action n)} (hsz : arr.size = n * n)
    (hmark : desired ≠ .unknown) (h : explainMarkSteps b q desired arr = some chain) :
    Steps b (toBoardState n arr) (chain.foldl applyAction (toBoardState n arr)) ∧
    chain.foldl applyAction (toBoardState n arr) q.1 q.2 = desired := by
  unfold explainMarkSteps at h
  dsimp only at h
  split at h
  · rename_i act hdirect
    injection h with hEq
    subst hEq
    have hstep : Step b (toBoardState n arr) (applyAction (toBoardState n arr) act) ∧
        applyAction (toBoardState n arr) act = setMark (toBoardState n arr) q desired := by
      cases desired with
      | unknown => exact absurd rfl hmark
      | placed => exact findPlaceLv1_sound hdirect
      | excluded => exact explainExclude_sound hdirect
    refine ⟨Steps.tail (Steps.refl _) hstep.1, ?_⟩
    simp only [List.foldl_cons, List.foldl_nil]
    rw [hstep.2]
    simp [setMark]
  · split at h
    · cases h
    · have hreach := List.find?_some h
      unfold chainReaches at hreach
      split at hreach
      · rename_i final hreplay
        obtain ⟨hfold, hsteps⟩ := replayChain_sound hsz hreplay
        rw [hfold] at hsteps hreach
        exact ⟨hsteps, of_decide_eq_true hreach⟩
      · cases hreach

/-- Soundness theorem for move explanations: whenever `explainMark` justifies `desired` at `q`,
    its exported steps are a chain of sound deductions from the visible board that ends with that
    mark, and the mark agrees with every valid solution compatible with the board. -/
theorem explainMark_sound {n : Nat} {b : Board n} {q : Coord n} {desired : CellMark}
    {arr : Array CellMark} (hsz : arr.size = n * n) (hmark : desired ≠ .unknown)
    (h : (explainMark b q desired arr).mode ≠ .undetermined) :
    ∃ chain : List (Action n),
      (explainMark b q desired arr).steps = chain.map toApiAction ∧
      Steps b (toBoardState n arr) (chain.foldl applyAction (toBoardState n arr)) ∧
      chain.foldl applyAction (toBoardState n arr) q.1 q.2 = desired ∧
      ∀ sol : Solution n, ValidSolution b sol → Compatible (toBoardState n arr) sol →
        Compatible (setMark (toBoardState n arr) q desired) sol := by
  unfold explainMark at h ⊢
  cases hsteps : explainMarkSteps b q desired arr with
  | none =>
    rw [hsteps] at h
    exact absurd rfl h
  | some chain =>
    obtain ⟨hchain, hq⟩ := explainMarkSteps_sound hsz hmark hsteps
    refine ⟨chain, rfl, hchain, hq, ?_⟩
    intro sol hval hcomp
    have hfinal := steps_sound hchain hval hcomp
    cases desired with
    | unknown => exact absurd rfl hmark
    | placed => exact compatible_setMark_placed hcomp (hfinal.1 q.1 q.2 hq)
    | excluded => exact compatible_setMark_excluded hcomp (hfinal.2 q.1 q.2 hq)

/-- Evaluate a move with its target open, including when replacing a cross. -/
private def withOpenTarget {α : Type} (n : Nat) (flatRegions prevFlatState : Array Nat)
    (r c : Nat) (invalid : α) (evaluate : Board n → Coord n → Array CellMark → α) : α :=
  if hpos : 0 < n then
    if validFlatRegions n flatRegions && prevFlatState.size == n * n then
      if hr : r < n then
        if hc : c < n then
          let q : Coord n := (⟨r, hr⟩, ⟨c, hc⟩)
          let arr := setFlat (stateToFlatArray n prevFlatState) q .unknown
          evaluate (boardOfFlat n hpos flatRegions) q arr
        else invalid
      else invalid
    else invalid
  else invalid

/-- Return a direct deduction, a pruned chain, or the `undetermined` explanation. -/
def explainMoveFlat (n : Nat) (flatRegions prevFlatState : Array Nat)
    (r c mark : Nat) : ApiMoveExplanation :=
  withOpenTarget n flatRegions prevFlatState r c noExplanation fun b q arr =>
    if mark == 1 then explainMark b q .placed arr
    else if mark == 2 then explainMark b q .excluded arr
    else noExplanation

/-- Score a placement by its explanation and an exclusion by its direct deduction.
    A move without a qualifying deduction returns zero. -/
def classifyMoveFlat (n : Nat) (flatRegions prevFlatState : Array Nat) (r c mark : Nat) : Nat :=
  if mark == 2 then
    withOpenTarget n flatRegions prevFlatState r c 0 fun b q arr =>
      classifyExclude b (toBoardState n arr) q
  else (explainMoveFlat n flatRegions prevFlatState r c mark).level

end Pekopuzzle
