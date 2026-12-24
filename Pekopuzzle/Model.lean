namespace Pekopuzzle

abbrev Coord (n : Nat) := Fin n × Fin n

structure Board (n : Nat) where
  region : Fin n → Fin n → Fin n

abbrev Solution (n : Nat) := Fin n → Fin n

def natDist (a b : Nat) : Nat :=
  (a - b) + (b - a)

theorem natDist_comm (a b : Nat) : natDist a b = natDist b a := by
  unfold natDist
  omega

theorem natDist_self (a : Nat) : natDist a a = 0 := by
  unfold natDist
  omega

theorem natDist_eq_max_sub_min (a b : Nat) : natDist a b = max a b - min a b := by
  unfold natDist
  omega

def isAdjacent {n : Nat} (p q : Coord n) : Prop :=
  p ≠ q ∧ natDist p.1.val q.1.val ≤ 1 ∧ natDist p.2.val q.2.val ≤ 1

def isAdjacentBuggy {n : Nat} (p q : Coord n) : Prop :=
  natDist p.1.val q.1.val ≤ 1 ∧ natDist p.2.val q.2.val ≤ 1

def isAdjacentB {n : Nat} (p q : Coord n) : Bool :=
  decide (p ≠ q) && decide (natDist p.1.val q.1.val ≤ 1) && decide (natDist p.2.val q.2.val ≤ 1)

theorem isAdjacentB_eq_true_iff {n : Nat} (p q : Coord n) :
    isAdjacentB p q = true ↔ isAdjacent p q := by
  unfold isAdjacentB isAdjacent
  simp only [Bool.and_eq_true, decide_eq_true_eq]
  exact ⟨fun ⟨⟨h1, h2⟩, h3⟩ => ⟨h1, h2, h3⟩, fun ⟨h1, h2, h3⟩ => ⟨⟨h1, h2⟩, h3⟩⟩

theorem isAdjacent_symm {n : Nat} {p q : Coord n} (h : isAdjacent p q) :
    isAdjacent q p := by
  rcases h with ⟨hne, hr, hc⟩
  exact ⟨hne.symm, by simpa [natDist_comm] using hr, by simpa [natDist_comm] using hc⟩

theorem isAdjacent_irrefl {n : Nat} (p : Coord n) : ¬ isAdjacent p p := by
  intro h
  exact h.1 rfl

theorem isAdjacentBuggy_refl {n : Nat} (p : Coord n) : isAdjacentBuggy p p := by
  unfold isAdjacentBuggy
  simp [natDist_self]

structure ValidSolution {n : Nat} (b : Board n) (sol : Solution n) : Prop where
  col_inj : ∀ r₁ r₂ : Fin n, sol r₁ = sol r₂ → r₁ = r₂
  col_surj : ∀ c : Fin n, ∃ r : Fin n, sol r = c
  reg_inj : ∀ r₁ r₂ : Fin n, b.region r₁ (sol r₁) = b.region r₂ (sol r₂) → r₁ = r₂
  reg_surj : ∀ g : Fin n, ∃ r : Fin n, b.region r (sol r) = g
  no_adj : ∀ r₁ r₂ : Fin n, r₁ ≠ r₂ → ¬ isAdjacent (r₁, sol r₁) (r₂, sol r₂)

inductive Group (n : Nat) where
  | row (r : Fin n)
  | col (c : Fin n)
  | reg (g : Fin n)
  deriving DecidableEq, Repr

def inGroup {n : Nat} (b : Board n) : Group n → Coord n → Prop
  | .row r, p => p.1 = r
  | .col c, p => p.2 = c
  | .reg g, p => b.region p.1 p.2 = g

def inGroupB {n : Nat} (b : Board n) : Group n → Coord n → Bool
  | .row r, p => decide (p.1 = r)
  | .col c, p => decide (p.2 = c)
  | .reg g, p => decide (b.region p.1 p.2 = g)

theorem inGroupB_eq_true_iff {n : Nat} (b : Board n) (G : Group n) (p : Coord n) :
    inGroupB b G p = true ↔ inGroup b G p := by
  cases G <;> simp [inGroupB, inGroup]

theorem group_exists_placed {n : Nat} (b : Board n) (sol : Solution n)
    (hval : ValidSolution b sol) (G : Group n) :
    ∃ p : Coord n, inGroup b G p ∧ sol p.1 = p.2 := by
  cases G with
  | row r =>
    exact ⟨(r, sol r), rfl, rfl⟩
  | col c =>
    obtain ⟨r, hr⟩ := hval.col_surj c
    exact ⟨(r, c), rfl, hr⟩
  | reg g =>
    obtain ⟨r, hr⟩ := hval.reg_surj g
    exact ⟨(r, sol r), hr, rfl⟩

theorem group_unique_placed {n : Nat} (b : Board n) (sol : Solution n)
    (hval : ValidSolution b sol) (G : Group n) {p q : Coord n}
    (hpG : inGroup b G p) (hps : sol p.1 = p.2)
    (hqG : inGroup b G q) (hqs : sol q.1 = q.2) :
    p = q := by
  cases p with
  | mk rp cp =>
    cases q with
    | mk rq cq =>
      simp only at hps hqs
      cases G with
      | row r =>
        simp only [inGroup] at hpG hqG
        subst hpG; subst hqG
        have hcp : cp = cq := by rw [← hps, hqs]
        subst hcp; rfl
      | col c =>
        simp only [inGroup] at hpG hqG
        subst hpG; subst hqG
        have hr : rp = rq := hval.col_inj rp rq (by rw [hps, hqs])
        subst hr; rfl
      | reg g =>
        simp only [inGroup] at hpG hqG
        have hp' : b.region rp (sol rp) = g := by simpa [hps] using hpG
        have hq' : b.region rq (sol rq) = g := by simpa [hqs] using hqG
        have hr : rp = rq := hval.reg_inj rp rq (by rw [hp', hq'])
        subst hr
        have hcp : cp = cq := by rw [← hps, hqs]
        subst hcp; rfl

/-- Capacity-at-most-1 slot: either a standard group (row, column, region) or a 2x2 box. -/
inductive Slot (n : Nat) where
  | group (G : Group n)
  | box2 (r c : Fin n)
  deriving DecidableEq, Repr

def inSlot {n : Nat} (b : Board n) : Slot n → Coord n → Prop
  | .group G, p => inGroup b G p
  | .box2 r c, p =>
    r.val ≤ p.1.val ∧ p.1.val ≤ r.val + 1 ∧ c.val ≤ p.2.val ∧ p.2.val ≤ c.val + 1

def inSlotB {n : Nat} (b : Board n) : Slot n → Coord n → Bool
  | .group G, p => inGroupB b G p
  | .box2 r c, p =>
    decide (r.val ≤ p.1.val) && decide (p.1.val ≤ r.val + 1) &&
    decide (c.val ≤ p.2.val) && decide (p.2.val ≤ c.val + 1)

theorem inSlotB_eq_true_iff {n : Nat} (b : Board n) (S : Slot n) (p : Coord n) :
    inSlotB b S p = true ↔ inSlot b S p := by
  cases S with
  | group G => exact inGroupB_eq_true_iff b G p
  | box2 r c =>
    unfold inSlotB inSlot
    simp only [Bool.and_eq_true, decide_eq_true_eq]
    exact ⟨fun ⟨⟨⟨h1, h2⟩, h3⟩, h4⟩ => ⟨h1, h2, h3, h4⟩,
      fun ⟨h1, h2, h3, h4⟩ => ⟨⟨⟨h1, h2⟩, h3⟩, h4⟩⟩

def conflicts {n : Nat} (b : Board n) (p q : Coord n) : Prop :=
  p ≠ q ∧ (p.1 = q.1 ∨ p.2 = q.2 ∨ b.region p.1 p.2 = b.region q.1 q.2 ∨ isAdjacent p q)

def conflictsB {n : Nat} (b : Board n) (p q : Coord n) : Bool :=
  decide (p ≠ q) &&
    (decide (p.1 = q.1) || decide (p.2 = q.2) ||
      decide (b.region p.1 p.2 = b.region q.1 q.2) || isAdjacentB p q)

theorem conflictsB_eq_true_iff {n : Nat} (b : Board n) (p q : Coord n) :
    conflictsB b p q = true ↔ conflicts b p q := by
  unfold conflictsB conflicts
  simp only [Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq, isAdjacentB_eq_true_iff]
  constructor
  · rintro ⟨h1, ((h2 | h3) | h4) | h5⟩
    · exact ⟨h1, Or.inl h2⟩
    · exact ⟨h1, Or.inr (Or.inl h3)⟩
    · exact ⟨h1, Or.inr (Or.inr (Or.inl h4))⟩
    · exact ⟨h1, Or.inr (Or.inr (Or.inr h5))⟩
  · rintro ⟨h1, h2 | h3 | h4 | h5⟩
    · exact ⟨h1, Or.inl (Or.inl (Or.inl h2))⟩
    · exact ⟨h1, Or.inl (Or.inl (Or.inr h3))⟩
    · exact ⟨h1, Or.inl (Or.inr h4)⟩
    · exact ⟨h1, Or.inr h5⟩

theorem valid_no_conflict {n : Nat} (b : Board n) (sol : Solution n)
    (hval : ValidSolution b sol) {p q : Coord n}
    (hps : sol p.1 = p.2) (hqs : sol q.1 = q.2) :
    ¬ conflicts b p q := by
  intro hconf
  rcases hconf with ⟨hne, hr | hc | hreg | hadj⟩
  · have hcp : p.2 = q.2 := by rw [← hps, hr, hqs]
    exact hne (Prod.ext hr hcp)
  · have hr : p.1 = q.1 := hval.col_inj p.1 q.1 (by rw [hps, hc, hqs])
    exact hne (Prod.ext hr hc)
  · have h1 : b.region p.1 (sol p.1) = b.region q.1 (sol q.1) := by
      simpa [hps, hqs] using hreg
    have hr : p.1 = q.1 := hval.reg_inj p.1 q.1 h1
    have hcp : p.2 = q.2 := by rw [← hps, hr, hqs]
    exact hne (Prod.ext hr hcp)
  · have hrne : p.1 ≠ q.1 := by
      intro hr
      have hcp : p.2 = q.2 := by rw [← hps, hr, hqs]
      exact hne (Prod.ext hr hcp)
    have hno := hval.no_adj p.1 q.1 hrne
    exact hno (by simpa [hps, hqs] using hadj)

theorem slot_unique_placed {n : Nat} (b : Board n) (sol : Solution n)
    (hval : ValidSolution b sol) (S : Slot n) {p q : Coord n}
    (hpS : inSlot b S p) (hps : sol p.1 = p.2)
    (hqS : inSlot b S q) (hqs : sol q.1 = q.2) :
    p = q := by
  cases S with
  | group G => exact group_unique_placed b sol hval G hpS hps hqS hqs
  | box2 r c =>
    by_cases hpq : p = q
    · exact hpq
    · exfalso
      rcases hpS with ⟨hpr1, hpr2, hpc1, hpc2⟩
      rcases hqS with ⟨hqr1, hqr2, hqc1, hqc2⟩
      have hadj : isAdjacent p q := by
        refine ⟨hpq, ?_, ?_⟩ <;> unfold natDist <;> omega
      exact valid_no_conflict b sol hval hps hqs ⟨hpq, Or.inr (Or.inr (Or.inr hadj))⟩

def allFins (n : Nat) : List (Fin n) :=
  List.finRange n

def allCoords (n : Nat) : List (Coord n) :=
  (allFins n).flatMap fun r => (allFins n).map fun c => (r, c)

theorem mem_allFins {n : Nat} (x : Fin n) : x ∈ allFins n := by
  simp [allFins]

theorem mem_allCoords {n : Nat} (p : Coord n) : p ∈ allCoords n := by
  cases p with
  | mk r c =>
    simp [allCoords, allFins]

def isValidSolutionB {n : Nat} (b : Board n) (sol : Solution n) : Bool :=
  (allFins n).all (fun r₁ =>
    (allFins n).all (fun r₂ =>
      (decide (sol r₁ ≠ sol r₂) || decide (r₁ = r₂)) &&
      (decide (b.region r₁ (sol r₁) ≠ b.region r₂ (sol r₂)) || decide (r₁ = r₂)) &&
      (decide (r₁ = r₂) || !isAdjacentB (r₁, sol r₁) (r₂, sol r₂)))) &&
  (allFins n).all (fun c => (allFins n).any (fun r => decide (sol r = c))) &&
  (allFins n).all (fun g => (allFins n).any (fun r => decide (b.region r (sol r) = g)))

theorem isValidSolutionB_sound {n : Nat} (b : Board n) (sol : Solution n)
    (h : isValidSolutionB b sol = true) : ValidSolution b sol := by
  unfold isValidSolutionB at h
  simp only [Bool.and_eq_true, List.all_eq_true, List.any_eq_true,
    Bool.or_eq_true, Bool.not_eq_true', decide_eq_true_eq] at h
  rcases h with ⟨⟨hpair, hcolSurj⟩, hregSurj⟩
  refine ⟨?_, ?_, ?_, ?_, ?_⟩
  · intro r₁ r₂ hEq
    have h1 := ((hpair r₁ (mem_allFins r₁) r₂ (mem_allFins r₂)).1.1)
    rcases h1 with hne | hr
    · exact absurd hEq hne
    · exact hr
  · intro c
    obtain ⟨r, _, hr⟩ := hcolSurj c (mem_allFins c)
    exact ⟨r, hr⟩
  · intro r₁ r₂ hEq
    have h2 := ((hpair r₁ (mem_allFins r₁) r₂ (mem_allFins r₂)).1.2)
    rcases h2 with hne | hr
    · exact absurd hEq hne
    · exact hr
  · intro g
    obtain ⟨r, _, hr⟩ := hregSurj g (mem_allFins g)
    exact ⟨r, hr⟩
  · intro r₁ r₂ hne hadj
    have h3 := ((hpair r₁ (mem_allFins r₁) r₂ (mem_allFins r₂)).2)
    rcases h3 with hr | hnotAdj
    · exact hne hr
    · have htrue : isAdjacentB (r₁, sol r₁) (r₂, sol r₂) = true :=
        (isAdjacentB_eq_true_iff _ _).2 hadj
      rw [htrue] at hnotAdj
      cases hnotAdj

theorem isValidSolutionB_eq_true_iff {n : Nat} (b : Board n) (sol : Solution n) :
    isValidSolutionB b sol = true ↔ ValidSolution b sol := by
  refine ⟨isValidSolutionB_sound b sol, fun hval => ?_⟩
  unfold isValidSolutionB
  simp only [Bool.and_eq_true, List.all_eq_true, List.any_eq_true,
    Bool.or_eq_true, Bool.not_eq_true', decide_eq_true_eq]
  refine ⟨⟨fun r₁ _ r₂ _ => ⟨⟨?_, ?_⟩, ?_⟩, fun c _ => ?_⟩, fun g _ => ?_⟩
  · by_cases h : sol r₁ = sol r₂
    · exact Or.inr (hval.col_inj r₁ r₂ h)
    · exact Or.inl h
  · by_cases h : b.region r₁ (sol r₁) = b.region r₂ (sol r₂)
    · exact Or.inr (hval.reg_inj r₁ r₂ h)
    · exact Or.inl h
  · by_cases h : r₁ = r₂
    · exact Or.inl h
    · refine Or.inr (Bool.eq_false_iff.mpr fun hadj => ?_)
      exact hval.no_adj r₁ r₂ h ((isAdjacentB_eq_true_iff _ _).1 hadj)
  · obtain ⟨r, hr⟩ := hval.col_surj c
    exact ⟨r, mem_allFins r, hr⟩
  · obtain ⟨r, hr⟩ := hval.reg_surj g
    exact ⟨r, mem_allFins r, hr⟩

end Pekopuzzle
