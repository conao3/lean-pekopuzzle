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

private def usageText : String :=
  "Usage: pekopuzzle-verify [--help | -h]\n\n" ++
  "Read whitespace-separated board lines from stdin:\n" ++
  "  <n> <maxLevel> <r_0> <r_1> ... <r_{n*n-1}>\n\n" ++
  "Each non-empty input line prints one JSON object to stdout.\n" ++
  "Exits with 0 when all lines are valid, or 1 on invalid input or unknown arguments."

private def solveLine (line : String) : Bool × String :=
  let normalized := line.trimAscii.toString.replace "\t" " "
  let tokens := (normalized.splitOn " ").filter (fun s => !s.isEmpty)
  match tokens.mapM String.toNat? with
  | none => (false, "{\"error\":\"invalid token\"}")
  | some (n :: maxLevel :: rest) =>
    if hpos : 0 < n then
      if rest.length == n * n then
        if rest.all (fun v => decide (v < n)) then
          let board := boardOfFlat n hpos rest.toArray
          let res := solveBoard maxLevel board
          let solJson :=
            match res.solution with
            | none => "null"
            | some sol =>
              let vals := (allFins n).map (fun r => toString (sol r).val)
              "[" ++ String.intercalate "," vals ++ "]"
          let solvedStr := if res.solution.isSome then "true" else "false"
          let traceJson := "[" ++ String.intercalate "," (res.trace.map actionToJson) ++ "]"
          (true, s!"\{\"solved\":{solvedStr},\"maxLevelUsed\":{res.maxLevelUsed},\"steps\":{res.trace.length},\"solution\":{solJson},\"trace\":{traceJson}}")
        else
          (false, "{\"error\":\"invalid region id\"}")
      else
        (false, "{\"error\":\"invalid cell count\"}")
    else
      (false, "{\"error\":\"invalid size\"}")
  | some _ => (false, "{\"error\":\"invalid input\"}")

def main (args : List String) : IO UInt32 := do
  if args.any (fun arg => arg != "--help" && arg != "-h") then
    IO.eprintln s!"Unknown arguments: {String.intercalate " " args}\n{usageText}"
    return 1
  if !args.isEmpty then
    IO.println usageText
    return 0
  let stdin ← IO.getStdin
  let content ← stdin.readToEnd
  let mut hasError := false
  for line in content.splitOn "\n" do
    if !line.trimAscii.toString.isEmpty then
      let (ok, out) := solveLine line
      if !ok then
        hasError := true
      IO.println out
  return if hasError then 1 else 0
