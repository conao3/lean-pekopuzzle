import Pekopuzzle.Soundness

namespace Pekopuzzle

inductive Action (n : Nat) where
  | placeSingle (G : Group n) (p : Coord n)
  | excludeConflict (p q : Coord n)
  | groupContainment (G₁ G₂ : Group n) (q : Coord n)
  | commonNeighbor (G : Group n) (q : Coord n)
  | subsetExclusion (Gs₁ Gs₂ : List (Group n)) (H₀ : Group n) (q : Coord n)
  | mixedHall (Gs₁ : List (Group n)) (Ss₂ : List (Slot n)) (S₀ : Slot n) (q : Coord n)
  | forcingChain (G : Group n) (q : Coord n)
  deriving Repr

def Action.level {n : Nat} : Action n → Nat
  | .placeSingle _ _ => 1
  | .excludeConflict _ _ => 1
  | .groupContainment _ _ _ => 2
  | .commonNeighbor _ _ => 3
  | .subsetExclusion _ _ _ _ => 4
  | .mixedHall _ _ _ _ => 5
  | .forcingChain _ _ => 6

def applyAction {n : Nat} (st : BoardState n) : Action n → BoardState n
  | .placeSingle _ p => setMark st p .placed
  | .excludeConflict _ q => setMark st q .excluded
  | .groupContainment _ _ q => setMark st q .excluded
  | .commonNeighbor _ q => setMark st q .excluded
  | .subsetExclusion _ _ _ q => setMark st q .excluded
  | .mixedHall _ _ _ q => setMark st q .excluded
  | .forcingChain _ q => setMark st q .excluded

/-! ### O(1) Array-backed flat state with exact equivalence to `BoardState n` -/

def cellIdx {n : Nat} (p : Coord n) : Nat :=
  p.1.val * n + p.2.val

private theorem cellIdx_lt {n : Nat} (p : Coord n) : cellIdx p < n * n := by
  unfold cellIdx
  have hr : p.1.val + 1 ≤ n := p.1.isLt
  have hc : p.2.val < n := p.2.isLt
  have hmul : (p.1.val + 1) * n ≤ n * n := Nat.mul_le_mul_right n hr
  rw [Nat.add_mul, Nat.one_mul] at hmul
  omega

private theorem cellIdx_inj {n : Nat} {p q : Coord n} (h : cellIdx p = cellIdx q) : p = q := by
  unfold cellIdx at h
  have hp2 : p.2.val < n := p.2.isLt
  have hq2 : q.2.val < n := q.2.isLt
  rw [Nat.mul_comm p.1.val n, Nat.mul_comm q.1.val n] at h
  have hdiv : (n * p.1.val + p.2.val) / n = (n * q.1.val + q.2.val) / n := congrArg (· / n) h
  have hmod : (n * p.1.val + p.2.val) % n = (n * q.1.val + q.2.val) % n := congrArg (· % n) h
  have hn : 0 < n := Nat.lt_of_le_of_lt (Nat.zero_le _) hp2
  rw [Nat.mul_add_div hn, Nat.mul_add_div hn, Nat.div_eq_of_lt hp2, Nat.div_eq_of_lt hq2,
      Nat.add_zero, Nat.add_zero] at hdiv
  rw [Nat.mul_add_mod, Nat.mul_add_mod, Nat.mod_eq_of_lt hp2, Nat.mod_eq_of_lt hq2] at hmod
  exact Prod.ext (Fin.ext hdiv) (Fin.ext hmod)

def toBoardState (n : Nat) (arr : Array CellMark) : BoardState n :=
  fun r c => if h : r.val * n + c.val < arr.size then arr[r.val * n + c.val] else .unknown

def boardStateToFlat (n : Nat) (st : BoardState n) : Array CellMark :=
  Array.ofFn (n := n * n) fun i =>
    if hn : 0 < n then
      st ⟨i.val / n, Nat.div_lt_of_lt_mul i.isLt⟩ ⟨i.val % n, Nat.mod_lt i.val hn⟩
    else .unknown

theorem boardStateToFlat_size (n : Nat) (st : BoardState n) :
    (boardStateToFlat n st).size = n * n := by
  simp [boardStateToFlat]

theorem toBoardState_boardStateToFlat {n : Nat} (st : BoardState n) :
    toBoardState n (boardStateToFlat n st) = st := by
  funext r c
  have hpos : 0 < n := Nat.lt_of_le_of_lt (Nat.zero_le _) r.isLt
  have hlt : r.val * n + c.val < n * n := cellIdx_lt (r, c)
  unfold toBoardState boardStateToFlat
  have hsz : r.val * n + c.val < (Array.ofFn (n := n * n) fun i : Fin (n * n) =>
      if hn : 0 < n then
        st ⟨i.val / n, Nat.div_lt_of_lt_mul i.isLt⟩ ⟨i.val % n, Nat.mod_lt i.val hn⟩
      else .unknown).size := by simpa using hlt
  rw [dite_eq_left hsz, Array.getElem_ofFn, dite_eq_left hpos]
  have hdiv : (r.val * n + c.val) / n = r.val := by
    rw [Nat.mul_comm, Nat.mul_add_div hpos, Nat.div_eq_of_lt c.isLt, Nat.add_zero]
  have hmod : (r.val * n + c.val) % n = c.val := by
    rw [Nat.mul_comm, Nat.mul_add_mod, Nat.mod_eq_of_lt c.isLt]
  congr 1
  · exact Fin.ext hdiv
  · exact Fin.ext hmod

def initFlatState (n : Nat) : Array CellMark :=
  Array.replicate (n * n) CellMark.unknown

theorem initFlatState_size (n : Nat) : (initFlatState n).size = n * n := by
  simp [initFlatState]

theorem toBoardState_initFlatState (n : Nat) :
    toBoardState n (initFlatState n) = initState n := by
  funext r c
  unfold toBoardState initFlatState initState
  split
  · simp
  · rfl

def setFlat {n : Nat} (arr : Array CellMark) (p : Coord n) (m : CellMark) : Array CellMark :=
  arr.setIfInBounds (cellIdx p) m

theorem setFlat_size {n : Nat} (arr : Array CellMark) (p : Coord n) (m : CellMark) :
    (setFlat arr p m).size = arr.size := by
  simp [setFlat]

theorem toBoardState_setFlat {n : Nat} {arr : Array CellMark} (hsz : arr.size = n * n)
    (p : Coord n) (m : CellMark) :
    toBoardState n (setFlat arr p m) = setMark (toBoardState n arr) p m := by
  funext r c
  unfold toBoardState setFlat setMark
  have hrcLt : r.val * n + c.val < arr.size := by
    rw [hsz]; exact cellIdx_lt (r, c)
  have hsetLt : r.val * n + c.val < (arr.setIfInBounds (cellIdx p) m).size := by
    simpa [Array.size_setIfInBounds] using hrcLt
  dsimp only
  rw [dite_eq_left hsetLt, dite_eq_left hrcLt, Array.getElem_setIfInBounds]
  by_cases heq : (r, c) = p
  · subst heq
    simp [cellIdx]
  · have hidxNe : cellIdx p ≠ r.val * n + c.val := by
      intro hidx
      exact heq (cellIdx_inj hidx.symm)
    simp [heq, hidxNe]
  · exact hrcLt

def applyActionFlat {n : Nat} (arr : Array CellMark) : Action n → Array CellMark
  | .placeSingle _ p => setFlat arr p .placed
  | .excludeConflict _ q => setFlat arr q .excluded
  | .groupContainment _ _ q => setFlat arr q .excluded
  | .commonNeighbor _ q => setFlat arr q .excluded
  | .subsetExclusion _ _ _ q => setFlat arr q .excluded
  | .mixedHall _ _ _ q => setFlat arr q .excluded
  | .forcingChain _ q => setFlat arr q .excluded

theorem applyActionFlat_size {n : Nat} (arr : Array CellMark) (act : Action n) :
    (applyActionFlat arr act).size = arr.size := by
  cases act <;> simp [applyActionFlat, setFlat_size]

theorem toBoardState_applyActionFlat {n : Nat} {arr : Array CellMark} (hsz : arr.size = n * n)
    (act : Action n) :
    toBoardState n (applyActionFlat arr act) = applyAction (toBoardState n arr) act := by
  cases act <;> exact toBoardState_setFlat hsz _ _

/-! ### Group & Slot Cell Helpers -/

def allGroups (n : Nat) : List (Group n) :=
  (allFins n).map Group.row ++ (allFins n).map Group.col ++ (allFins n).map Group.reg

def groupCells {n : Nat} (b : Board n) : Group n → List (Coord n)
  | .row r => (allFins n).map fun c => (r, c)
  | .col c => (allFins n).map fun r => (r, c)
  | .reg g => (allCoords n).filter fun p => decide (b.region p.1 p.2 = g)

theorem mem_groupCells_of_inGroup {n : Nat} {b : Board n} {G : Group n} {p : Coord n}
    (hp : inGroup b G p) : p ∈ groupCells b G := by
  cases G with
  | row r =>
    simp only [inGroup] at hp
    simp only [groupCells, List.mem_map]
    exact ⟨p.2, mem_allFins p.2, Prod.ext hp.symm rfl⟩
  | col c =>
    simp only [inGroup] at hp
    simp only [groupCells, List.mem_map]
    exact ⟨p.1, mem_allFins p.1, Prod.ext rfl hp.symm⟩
  | reg g =>
    simp only [inGroup] at hp
    simp only [groupCells, List.mem_filter, decide_eq_true_eq]
    exact ⟨mem_allCoords p, hp⟩

def slotCells {n : Nat} (b : Board n) : Slot n → List (Coord n)
  | .group (.row r) => (allFins n).map fun c => (r, c)
  | .group (.col c) => (allFins n).map fun r => (r, c)
  | .group (.reg g) => (allCoords n).filter fun p => decide (b.region p.1 p.2 = g)
  | .box2 r c =>
    let rs := if h : r.val + 1 < n then [r, ⟨r.val + 1, h⟩] else [r]
    let cs := if h : c.val + 1 < n then [c, ⟨c.val + 1, h⟩] else [c]
    rs.flatMap fun rr => cs.map fun cc => (rr, cc)

def openCells {n : Nat} (b : Board n) (st : BoardState n) (G : Group n) : List (Coord n) :=
  (groupCells b G).filter (fun p => decide (st p.1 p.2 ≠ .excluded))

def unknownCells {n : Nat} (b : Board n) (st : BoardState n) (G : Group n) : List (Coord n) :=
  (groupCells b G).filter (fun p => decide (st p.1 p.2 = .unknown))

def unknownCellsSlot {n : Nat} (b : Board n) (st : BoardState n) (S : Slot n) : List (Coord n) :=
  (slotCells b S).filter (fun p => decide (st p.1 p.2 = .unknown))

/-! ### Boolean Soundness Checkers (Levels 1-5 Direct Rules) -/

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

def isContradictionB {n : Nat} (b : Board n) (st : BoardState n) : Bool :=
  (allGroups n).any fun G =>
    (groupCells b G).all fun p => decide (st p.1 p.2 = .excluded)

theorem isContradictionB_sound {n : Nat} {b : Board n} {st : BoardState n}
    (h : isContradictionB b st = true) : IsContradiction b st := by
  unfold isContradictionB at h
  simp only [List.any_eq_true, List.all_eq_true, decide_eq_true_eq] at h
  obtain ⟨G, _, hall⟩ := h
  exact ⟨G, fun p hpG => hall p (mem_groupCells_of_inGroup hpG)⟩

def checkBaseActionB {n : Nat} (b : Board n) (st : BoardState n) : Action n → Bool
  | .placeSingle G p =>
    inGroupB b G p &&
    (groupCells b G).all (fun q =>
      decide (q = p) || decide (st q.1 q.2 = .excluded))
  | .excludeConflict p q =>
    decide (st p.1 p.2 = .placed) && conflictsB b p q
  | .groupContainment G₁ G₂ q =>
    (groupCells b G₁).all (fun p =>
      decide (st p.1 p.2 = .excluded) || inGroupB b G₂ p) &&
    inGroupB b G₂ q &&
    !inGroupB b G₁ q
  | .commonNeighbor G q =>
    (groupCells b G).all (fun p =>
      decide (st p.1 p.2 = .excluded) || isAdjacentB p q)
  | .subsetExclusion Gs₁ Gs₂ H₀ q =>
    pairwiseDisjointB b Gs₁ &&
    decide (Gs₁.length = Gs₂.length) &&
    Gs₁.all (fun G =>
      (groupCells b G).all (fun p =>
        decide (st p.1 p.2 = .excluded) ||
        Gs₂.any (fun H => inGroupB b H p))) &&
    Gs₂.any (fun H => decide (H = H₀)) &&
    inGroupB b H₀ q &&
    Gs₁.all (fun G => !inGroupB b G q)
  | .mixedHall Gs₁ Ss₂ S₀ q =>
    pairwiseDisjointB b Gs₁ &&
    decide (Gs₁.length = Ss₂.length) &&
    Gs₁.all (fun G =>
      (groupCells b G).all (fun p =>
        decide (st p.1 p.2 = .excluded) ||
        Ss₂.any (fun S => inSlotB b S p))) &&
    Ss₂.any (fun S => decide (S = S₀)) &&
    inSlotB b S₀ q &&
    Gs₁.all (fun G => !inGroupB b G q)
  | .forcingChain _ _ => false

theorem checkBaseActionB_sound {n : Nat} {b : Board n} {st : BoardState n} {act : Action n}
    (h : checkBaseActionB b st act = true) : BaseStep b st (applyAction st act) := by
  cases act with
  | placeSingle G p =>
    unfold checkBaseActionB at h
    simp only [Bool.and_eq_true, List.all_eq_true, Bool.or_eq_true, decide_eq_true_eq] at h
    rcases h with ⟨hpG, honly⟩
    apply BaseStep.placeSingle st G p ((inGroupB_eq_true_iff b G p).1 hpG)
    intro q hqG hqne
    rcases honly q (mem_groupCells_of_inGroup hqG) with heq | hexcl
    · exact absurd heq hqne
    · exact hexcl
  | excludeConflict p q =>
    unfold checkBaseActionB at h
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h
    exact BaseStep.excludeConflict st p q h.1 ((conflictsB_eq_true_iff b p q).1 h.2)
  | groupContainment G₁ G₂ q =>
    unfold checkBaseActionB at h
    simp only [Bool.and_eq_true, List.all_eq_true, Bool.or_eq_true, Bool.not_eq_true',
      decide_eq_true_eq] at h
    rcases h with ⟨⟨hsub, hq₂⟩, hq₁⟩
    apply BaseStep.groupContainment st G₁ G₂ q
    · intro p hpG₁ hpne
      rcases hsub p (mem_groupCells_of_inGroup hpG₁) with hexcl | hpG₂
      · exact absurd hexcl hpne
      · exact (inGroupB_eq_true_iff b G₂ p).1 hpG₂
    · exact (inGroupB_eq_true_iff b G₂ q).1 hq₂
    · intro hqG₁
      have ht := (inGroupB_eq_true_iff b G₁ q).2 hqG₁
      rw [ht] at hq₁; cases hq₁
  | commonNeighbor G q =>
    unfold checkBaseActionB at h
    simp only [List.all_eq_true, Bool.or_eq_true, decide_eq_true_eq] at h
    apply BaseStep.commonNeighbor st G q
    intro p hpG hpne
    rcases h p (mem_groupCells_of_inGroup hpG) with hexcl | hadj
    · exact absurd hexcl hpne
    · exact (isAdjacentB_eq_true_iff p q).1 hadj
  | subsetExclusion Gs₁ Gs₂ H₀ q =>
    unfold checkBaseActionB at h
    simp only [Bool.and_eq_true, List.all_eq_true, List.any_eq_true, Bool.or_eq_true,
      Bool.not_eq_true', decide_eq_true_eq] at h
    rcases h with ⟨⟨⟨⟨⟨hdisj, hlen⟩, hsub⟩, hH₀⟩, hqH₀⟩, hqOut⟩
    obtain ⟨H', hH'Mem, hH'Eq⟩ := hH₀
    subst hH'Eq
    apply BaseStep.subsetExclusion st Gs₁ Gs₂ H' q (pairwiseDisjointB_sound hdisj) hlen
    · intro G hG p hpG hpne
      rcases hsub G hG p (mem_groupCells_of_inGroup hpG) with hexcl | ⟨H, hH, hpH⟩
      · exact absurd hexcl hpne
      · exact ⟨H, hH, (inGroupB_eq_true_iff b H p).1 hpH⟩
    · exact hH'Mem
    · exact (inGroupB_eq_true_iff b H' q).1 hqH₀
    · intro G hG hqG
      have hnot := hqOut G hG
      have ht := (inGroupB_eq_true_iff b G q).2 hqG
      rw [ht] at hnot; cases hnot
  | mixedHall Gs₁ Ss₂ S₀ q =>
    unfold checkBaseActionB at h
    simp only [Bool.and_eq_true, List.all_eq_true, List.any_eq_true, Bool.or_eq_true,
      Bool.not_eq_true', decide_eq_true_eq] at h
    rcases h with ⟨⟨⟨⟨⟨hdisj, hlen⟩, hsub⟩, hS₀⟩, hqS₀⟩, hqOut⟩
    obtain ⟨S', hS'Mem, hS'Eq⟩ := hS₀
    subst hS'Eq
    apply BaseStep.mixedHall st Gs₁ Ss₂ S' q (pairwiseDisjointB_sound hdisj) hlen
    · intro G hG p hpG hpne
      rcases hsub G hG p (mem_groupCells_of_inGroup hpG) with hexcl | ⟨S, hS, hpS⟩
      · exact absurd hexcl hpne
      · exact ⟨S, hS, (inSlotB_eq_true_iff b S p).1 hpS⟩
    · exact hS'Mem
    · exact (inSlotB_eq_true_iff b S' q).1 hqS₀
    · intro G hG hqG
      have hnot := hqOut G hG
      have ht := (inGroupB_eq_true_iff b G q).2 hqG
      rw [ht] at hnot; cases hnot
  | forcingChain _ _ =>
    cases h

/-! ### Executable Deduction Search (Levels 1-5) -/

def findLevel1 {n : Nat} (b : Board n) (st : BoardState n) : Option (Action n) :=
  let coords := allCoords n
  let placed := coords.filter (fun p => decide (st p.1 p.2 = .placed))
  let conflictOpt := placed.findSome? fun p =>
    coords.findSome? fun q =>
      if st q.1 q.2 == .unknown && conflictsB b p q then
        some (Action.excludeConflict p q)
      else none
  match conflictOpt with
  | some act => some act
  | none =>
    (allGroups n).findSome? fun G =>
      match openCells b st G with
      | [p] =>
        if st p.1 p.2 == .unknown then some (Action.placeSingle G p) else none
      | _ => none

def findLevel2 {n : Nat} (b : Board n) (st : BoardState n) : Option (Action n) :=
  let regGroups := (allFins n).map Group.reg
  let lineGroups := (allFins n).map Group.row ++ (allFins n).map Group.col
  let checkTarget (G₁ G₂ : Group n) (opens : List (Coord n)) : Option (Action n) :=
    if opens.all (fun p => inGroupB b G₂ p) then
      (unknownCells b st G₂).findSome? fun q =>
        if !inGroupB b G₁ q then some (Action.groupContainment G₁ G₂ q) else none
    else none
  let p1 := regGroups.findSome? fun g =>
    match openCells b st g with
    | p0 :: p1 :: rest =>
      let opens := p0 :: p1 :: rest
      match checkTarget g (.row p0.1) opens with
      | some act => some act
      | none => checkTarget g (.col p0.2) opens
    | _ => none
  match p1 with
  | some act => some act
  | none =>
    lineGroups.findSome? fun line =>
      match openCells b st line with
      | p0 :: p1 :: rest =>
        checkTarget line (.reg (b.region p0.1 p0.2)) (p0 :: p1 :: rest)
      | _ => none

private def neighborCoords {n : Nat} (p : Coord n) : List (Coord n) :=
  let rs : List (Fin n) :=
    (if h0 : 0 < p.1.val then [⟨p.1.val - 1, by omega⟩] else []) ++
    [p.1] ++
    (if h1 : p.1.val + 1 < n then [⟨p.1.val + 1, h1⟩] else [])
  let cs : List (Fin n) :=
    (if h0 : 0 < p.2.val then [⟨p.2.val - 1, by omega⟩] else []) ++
    [p.2] ++
    (if h1 : p.2.val + 1 < n then [⟨p.2.val + 1, h1⟩] else [])
  rs.flatMap fun r => cs.filterMap fun c =>
    if (r, c) == p then none else some (r, c)

def findLevel3 {n : Nat} (b : Board n) (st : BoardState n) : Option (Action n) :=
  (allGroups n).findSome? fun G =>
    match openCells b st G with
    | p0 :: p1 :: rest =>
      let opens := p0 :: p1 :: rest
      (neighborCoords p0).findSome? fun q =>
        if st q.1 q.2 == .unknown && opens.all (fun p => isAdjacentB p q) then
          some (Action.commonNeighbor G q)
        else none
    | _ => none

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
  let active := srcGroups.filterMap fun G =>
    let cells := groupCells b G
    if cells.any (fun p => decide (st p.1 p.2 = .placed)) then none
    else
      let opens := cells.filter (fun p => decide (st p.1 p.2 ≠ .excluded))
      if opens.isEmpty then none else some (G, dedupList (opens.map proj))
  let maxK := min 3 (if active.length ≥ 2 then active.length - 1 else 0)
  (List.range maxK).findSome? fun idx =>
    let k := idx + 2
    (subsetsOfSize k active).findSome? fun pairs =>
      let Gs₂ := dedupList (pairs.flatMap Prod.snd)
      if Gs₂.length == k then
        let Gs₁ := pairs.map Prod.fst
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

private def box2StartCandidates {n : Nat} (x : Fin n) : List (Fin n) :=
  let prev := if h0 : 0 < x.val then [⟨x.val - 1, by omega⟩] else []
  let curr := if x.val + 1 < n then [x] else []
  prev ++ curr

def slotsContainingCell {n : Nat} (b : Board n) (allowRow allowCol allowReg : Bool)
    (p : Coord n) : List (Slot n) :=
  let rSlot := if allowRow then [Slot.group (.row p.1)] else []
  let cSlot := if allowCol then [Slot.group (.col p.2)] else []
  let gSlot := if allowReg then [Slot.group (.reg (b.region p.1 p.2))] else []
  let bSlots :=
    (box2StartCandidates p.1).flatMap fun br =>
      (box2StartCandidates p.2).map fun bc => Slot.box2 br bc
  rSlot ++ cSlot ++ gSlot ++ bSlots

def searchSlotCover {n : Nat} (b : Board n) (allowRow allowCol allowReg : Bool)
    (onCover : List (Slot n) → Option (Action n)) :
    Nat → List (Coord n) → List (Slot n) → Option (Action n)
  | 0, [], acc => onCover acc.reverse
  | 0, _ :: _, _ => none
  | 1, [], _ => none
  | 1, p0 :: rest, acc =>
    (slotsContainingCell b allowRow allowCol allowReg p0).findSome? fun S =>
      if rest.all (fun p => inSlotB b S p) then onCover (S :: acc).reverse else none
  | _ + 1, [], _ => none
  | k + 1, p0 :: rest, acc =>
    (slotsContainingCell b allowRow allowCol allowReg p0).findSome? fun S =>
      let rem := rest.filter (fun p => !inSlotB b S p)
      searchSlotCover b allowRow allowCol allowReg onCover k rem (S :: acc)

def findLevel5FamilyForK {n : Nat} (b : Board n) (st : BoardState n)
    (srcGroups : List (Group n)) (allowRow allowCol allowReg : Bool) (k : Nat) :
    Option (Action n) :=
  let active := srcGroups.filterMap fun G =>
    let cells := groupCells b G
    if cells.any (fun p => decide (st p.1 p.2 = .placed)) then none
    else
      let opens := cells.filter (fun p => decide (st p.1 p.2 ≠ .excluded))
      if opens.isEmpty then none else some (G, opens)
  if active.length ≤ k then none
  else
    (subsetsOfSize k active).findSome? fun pairs =>
      let unionOpens := pairs.flatMap Prod.snd
      let Gs₁ := pairs.map Prod.fst
      let onCover (Ss₂ : List (Slot n)) : Option (Action n) :=
        Ss₂.findSome? fun S₀ =>
          (unknownCellsSlot b st S₀).findSome? fun q =>
            if Gs₁.all (fun G => !inGroupB b G q) then
              some (Action.mixedHall Gs₁ Ss₂ S₀ q)
            else none
      searchSlotCover b allowRow allowCol allowReg onCover k unionOpens []

def findLevel5 {n : Nat} (b : Board n) (st : BoardState n) : Option (Action n) :=
  let regGroups := (allFins n).map Group.reg
  let rowGroups := (allFins n).map Group.row
  let colGroups := (allFins n).map Group.col
  -- k = 2 across regions, rows, and columns first (most readable and fastest)
  match findLevel5FamilyForK b st regGroups true true false 2 with
  | some act => some act
  | none =>
    match findLevel5FamilyForK b st rowGroups false true true 2 with
    | some act => some act
    | none =>
      match findLevel5FamilyForK b st colGroups true false true 2 with
      | some act => some act
      | none =>
        -- k = 3 mixed Hall for regions (e.g., 3 regions covered by 2 lines + 1 2x2 box)
        findLevel5FamilyForK b st regGroups true true false 3

def findNextBaseAction {n : Nat} (maxLevel : Nat) (b : Board n) (st : BoardState n) :
    Option (Action n) :=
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
            else match findLevel4 b st with
              | some act => some act
              | none =>
                if maxLevel < 5 then none
                else findLevel5 b st

/-! ### Level 6: Verified Forcing Chain (Branch Contradiction & Common Conclusion) -/

def forcingBaseLevel : Nat := 3
def forcingFuel : Nat := 48

def runBaseSolverFlat {n : Nat} (maxBaseLevel : Nat) (b : Board n) :
    Nat → Array CellMark → Array CellMark
  | 0, arr => arr
  | fuel + 1, arr =>
    let st := toBoardState n arr
    if isContradictionB b st then arr
    else
      match findNextBaseAction maxBaseLevel b st with
      | none => arr
      | some act =>
        if checkBaseActionB b st act then
          runBaseSolverFlat maxBaseLevel b fuel (applyActionFlat arr act)
        else arr

private theorem baseSteps_prepend {n : Nat} {b : Board n} {st₁ st₂ st₃ : BoardState n}
    (hstep : BaseStep b st₁ st₂) (hrest : BaseSteps b st₂ st₃) : BaseSteps b st₁ st₃ := by
  induction hrest with
  | refl => exact BaseSteps.tail (BaseSteps.refl st₁) hstep
  | tail _ hlast ih => exact BaseSteps.tail ih hlast

theorem runBaseSolverFlat_steps {n : Nat} (maxBaseLevel : Nat) (b : Board n) :
    ∀ (fuel : Nat) (arr : Array CellMark) (_hsz : arr.size = n * n),
      BaseSteps b (toBoardState n arr) (toBoardState n (runBaseSolverFlat maxBaseLevel b fuel arr))
  | 0, arr, _ => BaseSteps.refl (toBoardState n arr)
  | fuel + 1, arr, hsz => by
    unfold runBaseSolverFlat
    dsimp only
    split
    · exact BaseSteps.refl (toBoardState n arr)
    · cases hfind : findNextBaseAction maxBaseLevel b (toBoardState n arr) with
      | none => exact BaseSteps.refl (toBoardState n arr)
      | some act =>
        simp only
        split
        · rename_i hchk
          have hstep : BaseStep b (toBoardState n arr) (applyAction (toBoardState n arr) act) :=
            checkBaseActionB_sound hchk
          have hsz' : (applyActionFlat arr act).size = n * n := by
            rw [applyActionFlat_size, hsz]
          have hrest := runBaseSolverFlat_steps maxBaseLevel b fuel (applyActionFlat arr act) hsz'
          rw [toBoardState_applyActionFlat hsz act] at hrest
          exact baseSteps_prepend hstep hrest
        · exact BaseSteps.refl (toBoardState n arr)

def branchResultsForGroup {n : Nat} (b : Board n) (st : BoardState n) (G : Group n) :
    List (Bool × Array CellMark) :=
  let arr0 := boardStateToFlat n st
  (openCells b st G).map fun p =>
    let arr' := runBaseSolverFlat forcingBaseLevel b forcingFuel (setFlat arr0 p .placed)
    (isContradictionB b (toBoardState n arr'), arr')

def branchEliminatesB {n : Nat} (q : Coord n)
    (results : List (Bool × Array CellMark)) : Bool :=
  results.all fun (isContra, arr') =>
    isContra || decide ((toBoardState n arr') q.1 q.2 = .excluded)

theorem forcingChain_of_branchResults {n : Nat} {b : Board n} {st : BoardState n}
    {G : Group n} {q : Coord n}
    (h : branchEliminatesB q (branchResultsForGroup b st G) = true) :
    Step b st (setMark st q .excluded) := by
  apply Step.forcingChain st G q
  intro p hpG hpNotExcl
  unfold branchEliminatesB branchResultsForGroup at h
  simp only [List.all_eq_true, List.mem_map, Bool.or_eq_true, decide_eq_true_eq] at h
  have hpOpen : p ∈ openCells b st G := by
    unfold openCells
    simp only [List.mem_filter, decide_eq_true_eq]
    exact ⟨mem_groupCells_of_inGroup hpG, hpNotExcl⟩
  let arr0 := boardStateToFlat n st
  let resArr := runBaseSolverFlat forcingBaseLevel b forcingFuel (setFlat arr0 p .placed)
  have hres := h (isContradictionB b (toBoardState n resArr), resArr) ⟨p, hpOpen, rfl⟩
  have hsz0 : arr0.size = n * n := boardStateToFlat_size n st
  have hsz1 : (setFlat arr0 p .placed).size = n * n := by rw [setFlat_size, hsz0]
  have hsteps := runBaseSolverFlat_steps forcingBaseLevel b forcingFuel (setFlat arr0 p .placed) hsz1
  rw [toBoardState_setFlat hsz0 p .placed, toBoardState_boardStateToFlat st] at hsteps
  refine ⟨toBoardState n resArr, hsteps, ?_⟩
  rcases hres with hcontra | hexcl
  · exact Or.inl (isContradictionB_sound hcontra)
  · exact Or.inr hexcl

def checkActionB {n : Nat} (b : Board n) (st : BoardState n) : Action n → Bool
  | .forcingChain G q => branchEliminatesB q (branchResultsForGroup b st G)
  | act => checkBaseActionB b st act

theorem checkActionB_sound {n : Nat} {b : Board n} {st : BoardState n} {act : Action n}
    (h : checkActionB b st act = true) : Step b st (applyAction st act) := by
  cases act with
  | forcingChain G q => exact forcingChain_of_branchResults h
  | placeSingle _ _ => exact Step.base (checkBaseActionB_sound h)
  | excludeConflict _ _ => exact Step.base (checkBaseActionB_sound h)
  | groupContainment _ _ _ => exact Step.base (checkBaseActionB_sound h)
  | commonNeighbor _ _ => exact Step.base (checkBaseActionB_sound h)
  | subsetExclusion _ _ _ _ => exact Step.base (checkBaseActionB_sound h)
  | mixedHall _ _ _ _ => exact Step.base (checkBaseActionB_sound h)

def findLevel6ForLen {n : Nat} (b : Board n) (st : BoardState n) (targetLen : Nat) :
    Option (Action n) :=
  let groups := (allFins n).map Group.reg ++ (allFins n).map Group.row ++ (allFins n).map Group.col
  let coords := allCoords n
  groups.findSome? fun G =>
    let opens := openCells b st G
    if opens.length == targetLen &&
       !(opens.any fun p => decide (st p.1 p.2 = .placed)) then
      let results := branchResultsForGroup b st G
      match opens.findSome? fun q =>
        if st q.1 q.2 == .unknown && branchEliminatesB q results then
          some (Action.forcingChain G q)
        else none with
      | some act => some act
      | none =>
        coords.findSome? fun q =>
          if st q.1 q.2 == .unknown && branchEliminatesB q results then
            some (Action.forcingChain G q)
          else none
    else none

def findLevel6 {n : Nat} (b : Board n) (st : BoardState n) : Option (Action n) :=
  match findLevel6ForLen b st 2 with
  | some act => some act
  | none => findLevel6ForLen b st 3

def findNextAction {n : Nat} (maxLevel : Nat) (b : Board n) (st : BoardState n) : Option (Action n) :=
  match findNextBaseAction (min maxLevel 5) b st with
  | some act => some act
  | none =>
    if maxLevel < 6 then none
    else findLevel6 b st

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

def runSolverFlat {n : Nat} (maxLevel : Nat) (b : Board n) :
    Nat → Array CellMark → List (Action n) → Nat → (Array CellMark × List (Action n) × Nat)
  | 0, arr, acc, maxLvl => (arr, acc.reverse, maxLvl)
  | fuel + 1, arr, acc, maxLvl =>
    let st := toBoardState n arr
    match findNextAction maxLevel b st with
    | none => (arr, acc.reverse, maxLvl)
    | some act =>
      if checkActionB b st act then
        runSolverFlat maxLevel b fuel (applyActionFlat arr act) (act :: acc) (max maxLvl act.level)
      else
        (arr, acc.reverse, maxLvl)

private theorem steps_prepend {n : Nat} {b : Board n} {st₁ st₂ st₃ : BoardState n}
    (hstep : Step b st₁ st₂) (hrest : Steps b st₂ st₃) : Steps b st₁ st₃ := by
  induction hrest with
  | refl => exact Steps.tail (Steps.refl st₁) hstep
  | tail _ hlast ih => exact Steps.tail ih hlast

theorem runSolverFlat_steps {n : Nat} (maxLevel : Nat) (b : Board n) :
    ∀ (fuel : Nat) (arr : Array CellMark) (_hsz : arr.size = n * n)
      (acc : List (Action n)) (maxLvl : Nat),
      Steps b (toBoardState n arr) (toBoardState n (runSolverFlat maxLevel b fuel arr acc maxLvl).1)
  | 0, arr, _, _, _ => Steps.refl (toBoardState n arr)
  | fuel + 1, arr, hsz, acc, maxLvl => by
    unfold runSolverFlat
    dsimp only
    cases hfind : findNextAction maxLevel b (toBoardState n arr) with
    | none => exact Steps.refl (toBoardState n arr)
    | some act =>
      simp only
      split
      · rename_i hchk
        have hstep : Step b (toBoardState n arr) (applyAction (toBoardState n arr) act) :=
          checkActionB_sound hchk
        have hsz' : (applyActionFlat arr act).size = n * n := by
          rw [applyActionFlat_size, hsz]
        have hrest := runSolverFlat_steps maxLevel b fuel (applyActionFlat arr act) hsz'
          (act :: acc) (max maxLvl act.level)
        rw [toBoardState_applyActionFlat hsz act] at hrest
        exact steps_prepend hstep hrest
      · exact Steps.refl (toBoardState n arr)

def solveBoard {n : Nat} (maxLevel : Nat) (b : Board n) : SolveResult n :=
  let fuel := 2 * n * n + 16
  let (arr, trace, maxLvl) := runSolverFlat maxLevel b fuel (initFlatState n) [] 0
  let st := toBoardState n arr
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
  cases hcand : extractCandidate
      (toBoardState n (runSolverFlat maxLevel b (2 * n * n + 16) (initFlatState n) [] 0).1) with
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
      have hsteps := runSolverFlat_steps maxLevel b (2 * n * n + 16)
        (initFlatState n) (initFlatState_size n) [] 0
      rw [toBoardState_initFlatState n] at hsteps
      have hdone := extractCandidate_complete hcand
      have hval := isValidSolutionB_sound b c hvalB
      exact solved_implies_unique hsteps hdone hval
    · cases h

end Pekopuzzle
