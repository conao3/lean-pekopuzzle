import Pekopuzzle

open Pekopuzzle

private def groupToJson {n : Nat} : Group n → String
  | .row r => s!"\"R{r.val}\""
  | .col c => s!"\"C{c.val}\""
  | .reg g => s!"\"G{g.val}\""

private def slotToJson {n : Nat} : Slot n → String
  | .group G => groupToJson G
  | .box2 r c => s!"\"B{r.val}_{c.val}\""

private def actionToJson {n : Nat} : Action n → String
  | .placeSingle G p =>
    s!"\{\"level\":1,\"rule\":\"placeSingle\",\"group\":{groupToJson G},\"target\":[{p.1.val},{p.2.val}]}"
  | .excludeConflict p q =>
    s!"\{\"level\":1,\"rule\":\"excludeConflict\",\"from\":[{p.1.val},{p.2.val}],\"target\":[{q.1.val},{q.2.val}]}"
  | .groupContainment G₁ G₂ q =>
    s!"\{\"level\":2,\"rule\":\"groupContainment\",\"g1\":{groupToJson G₁},\"g2\":{groupToJson G₂},\"target\":[{q.1.val},{q.2.val}]}"
  | .commonNeighbor G q =>
    s!"\{\"level\":3,\"rule\":\"commonNeighbor\",\"group\":{groupToJson G},\"target\":[{q.1.val},{q.2.val}]}"
  | .commonConflict G q =>
    s!"\{\"level\":3,\"rule\":\"commonConflict\",\"group\":{groupToJson G},\"target\":[{q.1.val},{q.2.val}]}"
  | .subsetExclusion Gs₁ Gs₂ H₀ q =>
    let s1 := String.intercalate "," (Gs₁.map groupToJson)
    let s2 := String.intercalate "," (Gs₂.map groupToJson)
    s!"\{\"level\":4,\"rule\":\"subsetExclusion\",\"gs1\":[{s1}],\"gs2\":[{s2}],\"h0\":{groupToJson H₀},\"target\":[{q.1.val},{q.2.val}]}"
  | .mixedHall Gs₁ Ss₂ S₀ q =>
    let s1 := String.intercalate "," (Gs₁.map groupToJson)
    let s2 := String.intercalate "," (Ss₂.map slotToJson)
    s!"\{\"level\":5,\"rule\":\"mixedHall\",\"gs1\":[{s1}],\"ss2\":[{s2}],\"s0\":{slotToJson S₀},\"target\":[{q.1.val},{q.2.val}]}"

private def solveLine (line : String) : String :=
  let tokens := (line.trimAscii.toString.splitOn " ").filter (fun s => !s.isEmpty)
  let nums := tokens.filterMap String.toNat?
  match nums with
  | n :: maxLevel :: rest =>
    if hpos : 0 < n then
      if rest.length == n * n then
        let arr := rest.toArray
        let board : Board n := {
          region := fun r c =>
            let idx := r.val * n + c.val
            let v := arr.getD idx 0
            if hv : v < n then ⟨v, hv⟩ else ⟨0, hpos⟩
        }
        let res := solveBoard maxLevel board
        let solJson :=
          match res.solution with
          | none => "null"
          | some sol =>
            let vals := (allFins n).map (fun r => toString (sol r).val)
            "[" ++ String.intercalate "," vals ++ "]"
        let solvedStr := if res.solution.isSome then "true" else "false"
        let traceJson := "[" ++ String.intercalate "," (res.trace.map actionToJson) ++ "]"
        s!"\{\"solved\":{solvedStr},\"maxLevelUsed\":{res.maxLevelUsed},\"steps\":{res.trace.length},\"solution\":{solJson},\"trace\":{traceJson}}"
      else
        "{\"error\":\"invalid cell count\"}"
    else
      "{\"error\":\"invalid size\"}"
  | _ => "{\"error\":\"invalid input\"}"

def main : IO Unit := do
  let stdin ← IO.getStdin
  let content ← stdin.readToEnd
  for line in content.splitOn "\n" do
    if !line.trimAscii.toString.isEmpty then
      IO.println (solveLine line)
