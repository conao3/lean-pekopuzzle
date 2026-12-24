import Assay.Generators

/-! Mutation audit of the executable predicates that `checkActionB` is built from. Each command
breaks the named function in many small ways and requires the listed theorem to refute every
broken version that changes its output. -/

open Pekopuzzle

set_option assay.failOnHole true

#assay natDist using natDist_eq_max_sub_min
#assay isAdjacentB using isAdjacentB_eq_true_iff
#assay inGroupB using inGroupB_eq_true_iff
#assay inSlotB using inSlotB_eq_true_iff
#assay conflictsB using conflictsB_eq_true_iff
#assay listNodupB using listNodupB_eq_true_iff
