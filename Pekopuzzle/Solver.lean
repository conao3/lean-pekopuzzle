import Pekopuzzle.Soundness

namespace Pekopuzzle

inductive Action (n : Nat) where
  | placeSingle (G : Group n) (p : Coord n)
  | excludeConflict (p q : Coord n)
  | groupContainment (G₁ G₂ : Group n) (q : Coord n)
  | commonNeighbor (G : Group n) (q : Coord n)
  | subsetExclusion (Gs₁ Gs₂ : List (Group n)) (H₀ : Group n) (q : Coord n)
  deriving Repr

def Action.level {n : Nat} : Action n → Nat
  | .placeSingle _ _ => 1
  | .excludeConflict _ _ => 1
  | .groupContainment _ _ _ => 2
  | .commonNeighbor _ _ => 3
  | .subsetExclusion _ _ _ _ => 4

def applyAction {n : Nat} (st : BoardState n) : Action n → BoardState n
  | .placeSingle _ p => setMark st p .placed
  | .excludeConflict _ q => setMark st q .excluded
  | .groupContainment _ _ q => setMark st q .excluded
  | .commonNeighbor _ q => setMark st q .excluded
  | .subsetExclusion _ _ _ q => setMark st q .excluded

def listNodupB {α : Type} [DecidableEq α] : List α → Bool
  | [] => true
  | x :: xs => !(xs.any (fun y => decide (y = x))) && listNodupB xs

theorem listNodupB_sound {α : Type} [DecidableEq α] {xs : List α}
    (h : listNodupB xs = true) : xs.Nodup := by
  induction xs with
  | nil => simp
  | cons x t ih =>
    unfold listNodupB at h
    simp only [Bool.and_eq_true, Bool.not_eq_true', List.any_eq_false, decide_eq_true_eq] at h
    rcases h with ⟨hnot, ht⟩
    rw [List.nodup_cons]
    refine ⟨?_, ih ht⟩
    intro hx
    exact hnot x hx rfl

def pairwiseDisjointB {n : Nat} (b : Board n) (Gs : List (Group n)) : Bool :=
  listNodupB Gs &&
  Gs.all (fun G =>
    Gs.all (fun H =>
      decide (G = H) ||
      (allCoords n).all (fun p => !(inGroupB b G p && inGroupB b H p))))

theorem pairwiseDisjointB_sound {n : Nat} {b : Board n} {Gs : List (Group n)}
    (h : pairwiseDisjointB b Gs = true) : PairwiseDisjointGroups b Gs := by
  unfold pairwiseDisjointB at h
  simp only [Bool.and_eq_true, List.all_eq_true, Bool.or_eq_true, decide_eq_true_eq,
    Bool.not_eq_true', Bool.and_eq_false_iff] at h
  rcases h with ⟨hnodup, hdisj⟩
  refine ⟨listNodupB_sound hnodup, ?_⟩
  intro G hG H hH hne p ⟨hpG, hpH⟩
  have h1 := hdisj G hG H hH
  rcases h1 with heq | hall
  · exact hne heq
  · have hp := hall p (mem_allCoords p)
    have hGt : inGroupB b G p = true := (inGroupB_eq_true_iff b G p).2 hpG
    have hHt : inGroupB b H p = true := (inGroupB_eq_true_iff b H p).2 hpH
    rcases hp with hGf | hHf
    · rw [hGt] at hGf; cases hGf
    · rw [hHt] at hHf; cases hHf

def checkActionB {n : Nat} (b : Board n) (st : BoardState n) : Action n → Bool
  | .placeSingle G p =>
    inGroupB b G p &&
    (allCoords n).all (fun q =>
      !inGroupB b G q || decide (q = p) || decide (st q.1 q.2 = .excluded))
  | .excludeConflict p q =>
    decide (st p.1 p.2 = .placed) && conflictsB b p q
  | .groupContainment G₁ G₂ q =>
    (allCoords n).all (fun p =>
      !inGroupB b G₁ p || decide (st p.1 p.2 = .excluded) || inGroupB b G₂ p) &&
    inGroupB b G₂ q &&
    !inGroupB b G₁ q
  | .commonNeighbor G q =>
    (allCoords n).all (fun p =>
      !inGroupB b G p || decide (st p.1 p.2 = .excluded) || isAdjacentB p q)
  | .subsetExclusion Gs₁ Gs₂ H₀ q =>
    pairwiseDisjointB b Gs₁ &&
    decide (Gs₁.length = Gs₂.length) &&
    Gs₁.all (fun G =>
      (allCoords n).all (fun p =>
        !inGroupB b G p || decide (st p.1 p.2 = .excluded) ||
        Gs₂.any (fun H => inGroupB b H p))) &&
    Gs₂.any (fun H => decide (H = H₀)) &&
    inGroupB b H₀ q &&
    Gs₁.all (fun G => !inGroupB b G q)

theorem checkActionB_sound {n : Nat} {b : Board n} {st : BoardState n} {act : Action n}
    (h : checkActionB b st act = true) : Step b st (applyAction st act) := by
  cases act with
  | placeSingle G p =>
    unfold checkActionB at h
    simp only [Bool.and_eq_true, List.all_eq_true, Bool.or_eq_true, Bool.not_eq_true',
      decide_eq_true_eq] at h
    rcases h with ⟨hpG, honly⟩
    apply Step.placeSingle st G p ((inGroupB_eq_true_iff b G p).1 hpG)
    intro q hqG hqne
    have hq := honly q (mem_allCoords q)
    rcases hq with (hnotG | heq) | hexcl
    · have ht := (inGroupB_eq_true_iff b G q).2 hqG
      rw [ht] at hnotG; cases hnotG
    · exact absurd heq hqne
    · exact hexcl
  | excludeConflict p q =>
    unfold checkActionB at h
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h
    exact Step.excludeConflict st p q h.1 ((conflictsB_eq_true_iff b p q).1 h.2)
  | groupContainment G₁ G₂ q =>
    unfold checkActionB at h
    simp only [Bool.and_eq_true, List.all_eq_true, Bool.or_eq_true, Bool.not_eq_true',
      decide_eq_true_eq] at h
    rcases h with ⟨⟨hsub, hq₂⟩, hq₁⟩
    apply Step.groupContainment st G₁ G₂ q
    · intro p hpG₁ hpne
      have hp := hsub p (mem_allCoords p)
      rcases hp with (hnotG₁ | hexcl) | hpG₂
      · have ht := (inGroupB_eq_true_iff b G₁ p).2 hpG₁
        rw [ht] at hnotG₁; cases hnotG₁
      · exact absurd hexcl hpne
      · exact (inGroupB_eq_true_iff b G₂ p).1 hpG₂
    · exact (inGroupB_eq_true_iff b G₂ q).1 hq₂
    · intro hqG₁
      have ht := (inGroupB_eq_true_iff b G₁ q).2 hqG₁
      rw [ht] at hq₁; cases hq₁
  | commonNeighbor G q =>
    unfold checkActionB at h
    simp only [List.all_eq_true, Bool.or_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h
    apply Step.commonNeighbor st G q
    intro p hpG hpne
    have hp := h p (mem_allCoords p)
    rcases hp with (hnotG | hexcl) | hadj
    · have ht := (inGroupB_eq_true_iff b G p).2 hpG
      rw [ht] at hnotG; cases hnotG
    · exact absurd hexcl hpne
    · exact (isAdjacentB_eq_true_iff p q).1 hadj
  | subsetExclusion Gs₁ Gs₂ H₀ q =>
    unfold checkActionB at h
    simp only [Bool.and_eq_true, List.all_eq_true, List.any_eq_true, Bool.or_eq_true,
      Bool.not_eq_true', decide_eq_true_eq] at h
    rcases h with ⟨⟨⟨⟨⟨hdisj, hlen⟩, hsub⟩, hH₀⟩, hqH₀⟩, hqOut⟩
    obtain ⟨H', hH'Mem, hH'Eq⟩ := hH₀
    subst hH'Eq
    apply Step.subsetExclusion st Gs₁ Gs₂ H' q (pairwiseDisjointB_sound hdisj) hlen
    · intro G hG p hpG hpne
      have hp := hsub G hG p (mem_allCoords p)
      rcases hp with (hnotG | hexcl) | ⟨H, hH, hpH⟩
      · have ht := (inGroupB_eq_true_iff b G p).2 hpG
        rw [ht] at hnotG; cases hnotG
      · exact absurd hexcl hpne
      · exact ⟨H, hH, (inGroupB_eq_true_iff b H p).1 hpH⟩
    · exact hH'Mem
    · exact (inGroupB_eq_true_iff b H' q).1 hqH₀
    · intro G hG hqG
      have hnot := hqOut G hG
      have ht := (inGroupB_eq_true_iff b G q).2 hqG
      rw [ht] at hnot; cases hnot

/-! ### Executable Deduction Solver (Levels 1-4) -/

def allGroups (n : Nat) : List (Group n) :=
  (allFins n).map Group.row ++ (allFins n).map Group.col ++ (allFins n).map Group.reg

def groupCells {n : Nat} (b : Board n) (G : Group n) : List (Coord n) :=
  (allCoords n).filter (fun p => inGroupB b G p)

def openCells {n : Nat} (b : Board n) (st : BoardState n) (G : Group n) : List (Coord n) :=
  (groupCells b G).filter (fun p => decide (st p.1 p.2 ≠ .excluded))

def unknownCells {n : Nat} (b : Board n) (st : BoardState n) (G : Group n) : List (Coord n) :=
  (groupCells b G).filter (fun p => decide (st p.1 p.2 = .unknown))

def findLevel1 {n : Nat} (b : Board n) (st : BoardState n) : Option (Action n) :=
  -- 1b: propagate conflicts from placed cells first
  let placed := (allCoords n).filter (fun p => decide (st p.1 p.2 = .placed))
  let conflictOpt := placed.findSome? fun p =>
    (allCoords n).findSome? fun q =>
      if st q.1 q.2 == .unknown && conflictsB b p q then
        some (Action.excludeConflict p q)
      else none
  match conflictOpt with
  | some act => some act
  | none =>
    -- 1a: single non-excluded cell in any group
    (allGroups n).findSome? fun G =>
      match openCells b st G with
      | [p] =>
        if st p.1 p.2 == .unknown then some (Action.placeSingle G p) else none
      | _ => none

def findLevel2 {n : Nat} (b : Board n) (st : BoardState n) : Option (Action n) :=
  let regGroups := (allFins n).map Group.reg
  let rowGroups := (allFins n).map Group.row
  let colGroups := (allFins n).map Group.col
  let tryPair (G₁ G₂ : Group n) : Option (Action n) :=
    let opens := openCells b st G₁
    if opens.length ≥ 2 && opens.all (fun p => inGroupB b G₂ p) then
      (unknownCells b st G₂).findSome? fun q =>
        if !inGroupB b G₁ q then some (Action.groupContainment G₁ G₂ q) else none
    else none
  let p1 := regGroups.findSome? fun g =>
    (rowGroups ++ colGroups).findSome? fun line => tryPair g line
  match p1 with
  | some act => some act
  | none =>
    (rowGroups ++ colGroups).findSome? fun line =>
      regGroups.findSome? fun g => tryPair line g

def findLevel3 {n : Nat} (b : Board n) (st : BoardState n) : Option (Action n) :=
  (allGroups n).findSome? fun G =>
    let opens := openCells b st G
    if opens.length ≥ 2 then
      (allCoords n).findSome? fun q =>
        if st q.1 q.2 == .unknown && opens.all (fun p => isAdjacentB p q) then
          some (Action.commonNeighbor G q)
        else none
    else none

private def subsetsOfSize {α : Type} : Nat → List α → List (List α)
  | 0, _ => [[]]
  | _ + 1, [] => []
  | k + 1, x :: xs =>
    (subsetsOfSize k xs).map (fun s => x :: s) ++ subsetsOfSize (k + 1) xs

private def dedupList {α : Type} [DecidableEq α] : List α → List α
  | [] => []
  | x :: xs =>
    let rest := dedupList xs
    if rest.any (fun y => decide (y = x)) then rest else x :: rest

def findLevel4Family {n : Nat} (b : Board n) (st : BoardState n)
    (srcGroups : List (Group n)) (proj : Coord n → Group n) : Option (Action n) :=
  -- Only consider active (unplaced) source groups
  let active := srcGroups.filter fun G =>
    !(groupCells b G).any (fun p => decide (st p.1 p.2 = .placed))
  let maxK := min 3 (if active.length ≥ 2 then active.length - 1 else 0)
  (List.range maxK).findSome? fun idx =>
    let k := idx + 2
    (subsetsOfSize k active).findSome? fun Gs₁ =>
      let unionOpens := Gs₁.flatMap (fun G => openCells b st G)
      if unionOpens.isEmpty then none
      else
        let Gs₂ := dedupList (unionOpens.map proj)
        if Gs₂.length == k then
          Gs₂.findSome? fun H₀ =>
            (unknownCells b st H₀).findSome? fun q =>
              if Gs₁.all (fun G => !inGroupB b G q) then
                some (Action.subsetExclusion Gs₁ Gs₂ H₀ q)
              else none
        else none

def findLevel4 {n : Nat} (b : Board n) (st : BoardState n) : Option (Action n) :=
  let regGroups := (allFins n).map Group.reg
  let rowGroups := (allFins n).map Group.row
  let colGroups := (allFins n).map Group.col
  match findLevel4Family b st regGroups (fun p => Group.row p.1) with
  | some act => some act
  | none =>
    match findLevel4Family b st regGroups (fun p => Group.col p.2) with
    | some act => some act
    | none =>
      match findLevel4Family b st rowGroups (fun p => Group.reg (b.region p.1 p.2)) with
      | some act => some act
      | none =>
        findLevel4Family b st colGroups (fun p => Group.reg (b.region p.1 p.2))

def findNextAction {n : Nat} (maxLevel : Nat) (b : Board n) (st : BoardState n) : Option (Action n) :=
  match findLevel1 b st with
  | some act => some act
  | none =>
    if maxLevel < 2 then none
    else match findLevel2 b st with
      | some act => some act
      | none =>
        if maxLevel < 3 then none
        else match findLevel3 b st with
          | some act => some act
          | none =>
            if maxLevel < 4 then none
            else findLevel4 b st

def extractCandidate {n : Nat} (st : BoardState n) : Option (Solution n) :=
  let rowChoice (r : Fin n) : Option (Fin n) :=
    (allFins n).find? (fun c => decide (st r c = .placed))
  if (allFins n).all (fun r => (rowChoice r).isSome) then
    some fun r =>
      match rowChoice r with
      | some c => c
      | none => r
  else none

theorem extractCandidate_complete {n : Nat} {st : BoardState n} {cand : Solution n}
    (h : extractCandidate st = some cand) : IsComplete st cand := by
  unfold extractCandidate at h
  dsimp only at h
  split at h
  · rename_i hall
    injection h with hcand
    subst hcand
    intro r
    simp only [List.all_eq_true] at hall
    have hr := hall r (mem_allFins r)
    generalize hfind : (allFins n).find? (fun c => decide (st r c = .placed)) = res at hr ⊢
    cases res with
    | none => simp at hr
    | some c =>
      have hmem := List.find?_some hfind
      simp only [decide_eq_true_eq] at hmem
      dsimp only
      rw [hfind]
      exact hmem
  · cases h

structure SolveResult (n : Nat) where
  finalState : BoardState n
  trace : List (Action n)
  solution : Option (Solution n)
  maxLevelUsed : Nat

def runSolverAux {n : Nat} (maxLevel : Nat) (b : Board n) :
    Nat → BoardState n → List (Action n) → Nat → (BoardState n × List (Action n) × Nat)
  | 0, st, acc, maxLvl => (st, acc.reverse, maxLvl)
  | fuel + 1, st, acc, maxLvl =>
    match findNextAction maxLevel b st with
    | none => (st, acc.reverse, maxLvl)
    | some act =>
      if checkActionB b st act then
        runSolverAux maxLevel b fuel (applyAction st act) (act :: acc) (max maxLvl act.level)
      else
        (st, acc.reverse, maxLvl)

private theorem steps_prepend {n : Nat} {b : Board n} {st₁ st₂ st₃ : BoardState n}
    (hstep : Step b st₁ st₂) (hrest : Steps b st₂ st₃) : Steps b st₁ st₃ := by
  induction hrest with
  | refl => exact Steps.tail (Steps.refl st₁) hstep
  | tail _ hlast ih => exact Steps.tail ih hlast

theorem runSolverAux_steps {n : Nat} (maxLevel : Nat) (b : Board n) :
    ∀ (fuel : Nat) (st : BoardState n) (acc : List (Action n)) (maxLvl : Nat),
      Steps b st (runSolverAux maxLevel b fuel st acc maxLvl).1
  | 0, st, _, _ => Steps.refl st
  | fuel + 1, st, acc, maxLvl => by
    unfold runSolverAux
    cases hfind : findNextAction maxLevel b st with
    | none => exact Steps.refl st
    | some act =>
      simp only
      split
      · rename_i hchk
        have hstep : Step b st (applyAction st act) := checkActionB_sound hchk
        have hrest := runSolverAux_steps maxLevel b fuel (applyAction st act) (act :: acc) (max maxLvl act.level)
        exact steps_prepend hstep hrest
      · exact Steps.refl st

def solveBoard {n : Nat} (maxLevel : Nat) (b : Board n) : SolveResult n :=
  let fuel := 2 * n * n + 16
  let (st, trace, maxLvl) := runSolverAux maxLevel b fuel (initState n) [] 0
  let sol :=
    match extractCandidate st with
    | some cand => if isValidSolutionB b cand then some cand else none
    | none => none
  { finalState := st, trace := trace, solution := sol, maxLevelUsed := maxLvl }

/-- End-to-end verified solver theorem:
    Whenever `solveBoard` returns `some cand` for ANY board `b : Board n`,
    `cand` is provably the UNIQUE valid solution of `b` (and was derived purely
    by sound deduction steps without guessing or backtracking). -/
theorem solveBoard_unique {n : Nat} (maxLevel : Nat) (b : Board n) (cand : Solution n)
    (h : (solveBoard maxLevel b).solution = some cand) :
    HasUniqueSolution b cand := by
  unfold solveBoard at h
  dsimp only at h
  cases hcand : extractCandidate (runSolverAux maxLevel b (2 * n * n + 16) (initState n) [] 0).1 with
  | none =>
    rw [hcand] at h
    cases h
  | some c =>
    rw [hcand] at h
    dsimp only at h
    split at h
    · rename_i hvalB
      injection h with hEq
      subst hEq
      have hsteps := runSolverAux_steps maxLevel b (2 * n * n + 16) (initState n) [] 0
      have hdone := extractCandidate_complete hcand
      have hval := isValidSolutionB_sound b c hvalB
      exact solved_implies_unique hsteps hdone hval
    · cases h

end Pekopuzzle
