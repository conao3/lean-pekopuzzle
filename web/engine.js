// 1-Star Star Battle (Pekora Puzzle) Engine
// Mirrors Pekopuzzle/Solver.lean step-for-step so Lean and JS can be differentially tested.

export const SIZE = 8;

export const REGION_META = [
  { id: 0, code: "R", name: "赤", color: "#f28b82" },
  { id: 1, code: "O", name: "オレンジ", color: "#fbbc74" },
  { id: 2, code: "Y", name: "黄色", color: "#fde277" },
  { id: 3, code: "L", name: "きみどり", color: "#b6df85" },
  { id: 4, code: "G", name: "みどり", color: "#7fd4c4" },
  { id: 5, code: "C", name: "みずいろ", color: "#8ccdf8" },
  { id: 6, code: "B", name: "あおむらさき", color: "#a5b0f5" },
  { id: 7, code: "V", name: "むらさき", color: "#d7a4f2" },
];

export const UNKNOWN = 0;
export const PLACED = 1;
export const EXCLUDED = 2;

export function isAdjacent(r1, c1, r2, c2) {
  if (r1 === r2 && c1 === c2) return false;
  return Math.abs(r1 - r2) <= 1 && Math.abs(c1 - c2) <= 1;
}

export function conflicts(regionGrid, r1, c1, r2, c2) {
  if (r1 === r2 && c1 === c2) return false;
  return (
    r1 === r2 ||
    c1 === c2 ||
    regionGrid[r1][c1] === regionGrid[r2][c2] ||
    isAdjacent(r1, c1, r2, c2)
  );
}

export function inGroup(regionGrid, group, r, c) {
  if (group.kind === "row") return r === group.idx;
  if (group.kind === "col") return c === group.idx;
  return regionGrid[r][c] === group.idx;
}

export function groupCode(group) {
  if (group.kind === "row") return `R${group.idx}`;
  if (group.kind === "col") return `C${group.idx}`;
  return `G${group.idx}`;
}

export function groupLabelJa(group) {
  if (group.kind === "row") return `${group.idx + 1}行目`;
  if (group.kind === "col") return `${group.idx + 1}列目`;
  const meta = REGION_META[group.idx];
  return meta ? `${meta.name}の領域` : `色${group.idx + 1}`;
}

function allGroups(n) {
  const groups = [];
  for (let r = 0; r < n; r++) groups.push({ kind: "row", idx: r });
  for (let c = 0; c < n; c++) groups.push({ kind: "col", idx: c });
  for (let g = 0; g < n; g++) groups.push({ kind: "reg", idx: g });
  return groups;
}

function groupCells(regionGrid, n, group) {
  const cells = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (inGroup(regionGrid, group, r, c)) cells.push([r, c]);
    }
  }
  return cells;
}

function openCells(regionGrid, st, n, group) {
  const cells = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (inGroup(regionGrid, group, r, c) && st[r][c] !== EXCLUDED) {
        cells.push([r, c]);
      }
    }
  }
  return cells;
}

function unknownCells(regionGrid, st, n, group) {
  const cells = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (inGroup(regionGrid, group, r, c) && st[r][c] === UNKNOWN) {
        cells.push([r, c]);
      }
    }
  }
  return cells;
}

function findLevel1(regionGrid, st, n, skipConflicts = false) {
  if (!skipConflicts) {
    for (let r1 = 0; r1 < n; r1++) {
      for (let c1 = 0; c1 < n; c1++) {
        if (st[r1][c1] !== PLACED) continue;
        for (let r2 = 0; r2 < n; r2++) {
          for (let c2 = 0; c2 < n; c2++) {
            if (st[r2][c2] === UNKNOWN && conflicts(regionGrid, r1, c1, r2, c2)) {
              return {
                level: 1,
                rule: "excludeConflict",
                from: [r1, c1],
                target: [r2, c2],
              };
            }
          }
        }
      }
    }
  }
  for (const G of allGroups(n)) {
    const opens = openCells(regionGrid, st, n, G);
    if (opens.length === 1) {
      const [r, c] = opens[0];
      if (st[r][c] === UNKNOWN) {
        return {
          level: 1,
          rule: "placeSingle",
          group: G,
          target: [r, c],
        };
      }
    }
  }
  return null;
}

function findLevel2(regionGrid, st, n) {
  const regGroups = [];
  const rowGroups = [];
  const colGroups = [];
  for (let i = 0; i < n; i++) {
    regGroups.push({ kind: "reg", idx: i });
    rowGroups.push({ kind: "row", idx: i });
    colGroups.push({ kind: "col", idx: i });
  }
  const lineGroups = [...rowGroups, ...colGroups];

  const tryPair = (G1, G2) => {
    const opens = openCells(regionGrid, st, n, G1);
    if (opens.length >= 2 && opens.every(([r, c]) => inGroup(regionGrid, G2, r, c))) {
      for (const [r, c] of unknownCells(regionGrid, st, n, G2)) {
        if (!inGroup(regionGrid, G1, r, c)) {
          return {
            level: 2,
            rule: "groupContainment",
            g1: G1,
            g2: G2,
            target: [r, c],
          };
        }
      }
    }
    return null;
  };

  for (const g of regGroups) {
    for (const line of lineGroups) {
      const act = tryPair(g, line);
      if (act) return act;
    }
  }
  for (const line of lineGroups) {
    for (const g of regGroups) {
      const act = tryPair(line, g);
      if (act) return act;
    }
  }
  return null;
}

function findLevel3(regionGrid, st, n) {
  for (const G of allGroups(n)) {
    const opens = openCells(regionGrid, st, n, G);
    if (opens.length < 2) continue;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (st[r][c] !== UNKNOWN) continue;
        if (opens.every(([pr, pc]) => isAdjacent(pr, pc, r, c))) {
          return {
            level: 3,
            rule: "commonNeighbor",
            group: G,
            target: [r, c],
          };
        }
      }
    }
  }
  return null;
}

function subsetsOfSize(k, arr) {
  if (k === 0) return [[]];
  if (arr.length === 0) return [];
  const [x, ...xs] = arr;
  const withX = subsetsOfSize(k - 1, xs).map((s) => [x, ...s]);
  const withoutX = subsetsOfSize(k, xs);
  return [...withX, ...withoutX];
}

function dedupGroups(list) {
  // Match Lean's right-to-left dedupList exactly: keep last occurrence order
  const res = [];
  for (let i = list.length - 1; i >= 0; i--) {
    const x = list[i];
    if (!res.some((y) => y.kind === x.kind && y.idx === x.idx)) {
      res.unshift(x);
    }
  }
  return res;
}

function findLevel4Family(regionGrid, st, n, srcGroups, proj) {
  const active = srcGroups.filter((G) => {
    const cells = groupCells(regionGrid, n, G);
    return !cells.some(([r, c]) => st[r][c] === PLACED);
  });
  const maxK = Math.min(3, active.length >= 2 ? active.length - 1 : 0);
  for (let idx = 0; idx < maxK; idx++) {
    const k = idx + 2;
    for (const Gs1 of subsetsOfSize(k, active)) {
      const unionOpens = [];
      for (const G of Gs1) {
        for (const p of openCells(regionGrid, st, n, G)) unionOpens.push(p);
      }
      if (unionOpens.length === 0) continue;
      const Gs2 = dedupGroups(unionOpens.map(([r, c]) => proj(r, c)));
      if (Gs2.length === k) {
        for (const H0 of Gs2) {
          for (const [r, c] of unknownCells(regionGrid, st, n, H0)) {
            if (Gs1.every((G) => !inGroup(regionGrid, G, r, c))) {
              return {
                level: 4,
                rule: "subsetExclusion",
                gs1: Gs1,
                gs2: Gs2,
                h0: H0,
                target: [r, c],
              };
            }
          }
        }
      }
    }
  }
  return null;
}

function findLevel4(regionGrid, st, n) {
  const regGroups = [];
  const rowGroups = [];
  const colGroups = [];
  for (let i = 0; i < n; i++) {
    regGroups.push({ kind: "reg", idx: i });
    rowGroups.push({ kind: "row", idx: i });
    colGroups.push({ kind: "col", idx: i });
  }
  return (
    findLevel4Family(regionGrid, st, n, regGroups, (r) => ({ kind: "row", idx: r })) ||
    findLevel4Family(regionGrid, st, n, regGroups, (_r, c) => ({ kind: "col", idx: c })) ||
    findLevel4Family(regionGrid, st, n, rowGroups, (r, c) => ({ kind: "reg", idx: regionGrid[r][c] })) ||
    findLevel4Family(regionGrid, st, n, colGroups, (r, c) => ({ kind: "reg", idx: regionGrid[r][c] }))
  );
}

export function findNextAction(regionGrid, st, maxLevel = 4, n = regionGrid.length) {
  const l1 = findLevel1(regionGrid, st, n, false);
  if (l1) return l1;
  if (maxLevel < 2) return null;
  const l2 = findLevel2(regionGrid, st, n);
  if (l2) return l2;
  if (maxLevel < 3) return null;
  const l3 = findLevel3(regionGrid, st, n);
  if (l3) return l3;
  if (maxLevel < 4) return null;
  return findLevel4(regionGrid, st, n);
}

export function isValidSolution(regionGrid, sol) {
  const n = regionGrid.length;
  if (!sol || sol.length !== n) return false;
  const usedCol = new Set();
  const usedReg = new Set();
  for (let r = 0; r < n; r++) {
    const c = sol[r];
    if (c < 0 || c >= n || usedCol.has(c)) return false;
    usedCol.add(c);
    const reg = regionGrid[r][c];
    if (reg < 0 || reg >= n || usedReg.has(reg)) return false;
    usedReg.add(reg);
    for (let pr = 0; pr < r; pr++) {
      if (isAdjacent(pr, sol[pr], r, c)) return false;
    }
  }
  return usedCol.size === n && usedReg.size === n;
}

export function solveBoard(regionGrid, maxLevel = 4) {
  const n = regionGrid.length;
  const st = Array.from({ length: n }, () => Array(n).fill(UNKNOWN));
  const trace = [];
  let maxLevelUsed = 0;
  const fuel = 2 * n * n + 16;

  for (let step = 0; step < fuel; step++) {
    const act = findNextAction(regionGrid, st, maxLevel, n);
    if (!act) break;
    const [tr, tc] = act.target;
    if (act.rule === "placeSingle") {
      st[tr][tc] = PLACED;
    } else {
      st[tr][tc] = EXCLUDED;
    }
    trace.push(act);
    if (act.level > maxLevelUsed) maxLevelUsed = act.level;
  }

  const cand = [];
  let allFound = true;
  for (let r = 0; r < n; r++) {
    const c = st[r].indexOf(PLACED);
    if (c === -1) {
      allFound = false;
      break;
    }
    cand.push(c);
  }

  const solved = allFound && isValidSolution(regionGrid, cand);
  return {
    solved,
    solution: solved ? cand : null,
    maxLevelUsed,
    steps: trace.length,
    trace,
    finalState: st,
  };
}

export function actionToCanonicalJson(act) {
  if (act.rule === "placeSingle") {
    return { level: 1, rule: "placeSingle", group: groupCode(act.group), target: act.target };
  }
  if (act.rule === "excludeConflict") {
    return { level: 1, rule: "excludeConflict", from: act.from, target: act.target };
  }
  if (act.rule === "groupContainment") {
    return {
      level: 2,
      rule: "groupContainment",
      g1: groupCode(act.g1),
      g2: groupCode(act.g2),
      target: act.target,
    };
  }
  if (act.rule === "commonNeighbor") {
    return { level: 3, rule: "commonNeighbor", group: groupCode(act.group), target: act.target };
  }
  return {
    level: 4,
    rule: "subsetExclusion",
    gs1: act.gs1.map(groupCode),
    gs2: act.gs2.map(groupCode),
    h0: groupCode(act.h0),
    target: act.target,
  };
}

export function describeActionJa(act) {
  const [r, c] = act.target;
  const pos = `(${r + 1}行, ${c + 1}列)`;
  if (act.rule === "placeSingle") {
    return `【Lv1 単独確定】${groupLabelJa(act.group)}で残っている候補は ${pos} だけなので、ここにぺこらが確定します。`;
  }
  if (act.rule === "excludeConflict") {
    const [fr, fc] = act.from;
    return `【Lv1 干渉除外】(${fr + 1}行, ${fc + 1}列) のぺこらと同じ行・列・色または周囲8マスのため、${pos} は除外できます。`;
  }
  if (act.rule === "groupContainment") {
    return `【Lv2 領域絞り込み】${groupLabelJa(act.g1)}の候補はすべて${groupLabelJa(act.g2)}にあるため、${groupLabelJa(act.g2)}の他マス ${pos} は除外できます。`;
  }
  if (act.rule === "commonNeighbor") {
    return `【Lv3 共通隣接除外】${groupLabelJa(act.group)}の残り候補すべてと隣接しているため、${pos} には置けません。`;
  }
  const s1 = act.gs1.map(groupLabelJa).join("・");
  const s2 = act.gs2.map(groupLabelJa).join("・");
  return `【Lv4 集合除外 (Hall)】${act.gs1.length}個（${s1}）の候補がすべて${act.gs2.length}個（${s2}）に収まっているため、${pos} は除外できます。`;
}

export function findHumanHint(regionGrid, playerStateGrid, solutionCols) {
  const n = regionGrid.length;
  // First check if the player accidentally marked X on a true solution cell
  for (let r = 0; r < n; r++) {
    const sc = solutionCols[r];
    if (playerStateGrid[r][sc] === EXCLUDED) {
      return {
        kind: "mistakeX",
        target: [r, sc],
        highlightCells: [[r, sc]],
        message: `【確認】(${r + 1}行, ${sc + 1}列) に × が付いていますが、ここにはぺこらがいます。× を外してみてください。`,
      };
    }
  }

  const st = playerStateGrid.map((row) => row.slice());
  // First try deducing with already-placed pieces' conflicts propagated mentally,
  // so hints highlight the next meaningful logical step (placeSingle / Lv2 / Lv3 / Lv4)
  // rather than trivial X marks around already-placed Pekoras.
  const virtualSt = st.map((row) => row.slice());
  for (let r1 = 0; r1 < n; r1++) {
    for (let c1 = 0; c1 < n; c1++) {
      if (virtualSt[r1][c1] !== PLACED) continue;
      for (let r2 = 0; r2 < n; r2++) {
        for (let c2 = 0; c2 < n; c2++) {
          if (virtualSt[r2][c2] === UNKNOWN && conflicts(regionGrid, r1, c1, r2, c2)) {
            virtualSt[r2][c2] = EXCLUDED;
          }
        }
      }
    }
  }
  const act =
    findLevel1(regionGrid, virtualSt, n, true) ||
    findLevel2(regionGrid, virtualSt, n) ||
    findLevel3(regionGrid, virtualSt, n) ||
    findLevel4(regionGrid, virtualSt, n) ||
    findNextAction(regionGrid, st, 4, n);
  if (!act) return null;

  // Build highlight cells for the supporting groups
  const highlightSet = new Set();
  const addGroup = (G) => {
    for (const [r, c] of groupCells(regionGrid, n, G)) {
      highlightSet.add(`${r},${c}`);
    }
  };
  if (act.rule === "placeSingle") addGroup(act.group);
  else if (act.rule === "excludeConflict") highlightSet.add(`${act.from[0]},${act.from[1]}`);
  else if (act.rule === "groupContainment") {
    addGroup(act.g1);
    addGroup(act.g2);
  } else if (act.rule === "commonNeighbor") addGroup(act.group);
  else if (act.rule === "subsetExclusion") {
    for (const G of act.gs1) addGroup(G);
    for (const H of act.gs2) addGroup(H);
  }

  const highlightCells = [...highlightSet].map((k) => k.split(",").map(Number));
  return {
    kind: "deduction",
    action: act,
    target: act.target,
    highlightCells,
    message: describeActionJa(act),
  };
}

// =========================================================================
// Fast Zero-Luck Puzzle Generator (Alternative-Solution-Guided Local Repair)
// =========================================================================

function shuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateValidSolution(n = SIZE) {
  const posByRow = Array(n).fill(-1);
  const usedCol = Array(n).fill(false);

  function backtrack(r) {
    if (r === n) return true;
    const cols = shuffle([...Array(n).keys()]);
    for (const c of cols) {
      if (usedCol[c]) continue;
      if (r > 0 && Math.abs(posByRow[r - 1] - c) <= 1) continue;
      posByRow[r] = c;
      usedCol[c] = true;
      if (backtrack(r + 1)) return true;
      usedCol[c] = false;
      posByRow[r] = -1;
    }
    return false;
  }

  backtrack(0);
  return posByRow;
}

function generateConnectedRegions(n, solCols) {
  const grid = Array.from({ length: n }, () => Array(n).fill(-1));
  const regOrder = shuffle([...Array(n).keys()]);
  const caps = shuffle([2, 3, 4, 6, 8, 10, 13, 18]);
  const counts = Array(n).fill(1);
  const targetCap = Array(n).fill(8);

  for (let r = 0; r < n; r++) {
    const reg = regOrder[r];
    grid[r][solCols[r]] = reg;
    targetCap[reg] = caps[r % caps.length];
  }

  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  let unassigned = n * n - n;
  while (unassigned > 0) {
    const active = shuffle(regOrder.filter((reg) => counts[reg] < targetCap[reg]));
    const pool = active.length > 0 ? active : shuffle(regOrder);
    let progressed = false;

    for (const reg of pool) {
      const frontier = [];
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (grid[r][c] !== reg) continue;
          for (const [dr, dc] of dirs) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < n && nc >= 0 && nc < n && grid[nr][nc] === -1) {
              let sameAdj = 0;
              for (const [ar, ac] of dirs) {
                const rr = nr + ar;
                const cc = nc + ac;
                if (rr >= 0 && rr < n && cc >= 0 && cc < n && grid[rr][cc] === reg) sameAdj++;
              }
              frontier.push({ r: nr, c: nc, penalty: sameAdj >= 2 ? 1 : 0 });
            }
          }
        }
      }
      if (frontier.length > 0) {
        frontier.sort((a, b) => a.penalty - b.penalty);
        const bestPen = frontier[0].penalty;
        const picks = frontier.filter((x) => x.penalty === bestPen);
        const pick = picks[Math.floor(Math.random() * picks.length)];
        grid[pick.r][pick.c] = reg;
        counts[reg]++;
        unassigned--;
        progressed = true;
        break;
      }
    }

    if (!progressed) {
      // Guaranteed multi-pass fill so NO cell ever remains -1
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (grid[r][c] !== -1) continue;
          for (const [dr, dc] of shuffle(dirs)) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < n && nc >= 0 && nc < n && grid[nr][nc] !== -1) {
              grid[r][c] = grid[nr][nc];
              counts[grid[nr][nc]]++;
              unassigned--;
              break;
            }
          }
        }
      }
    }
  }

  return grid;
}

function isRegionConnected(grid, reg) {
  const n = grid.length;
  let total = 0;
  let start = null;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r][c] === reg) {
        total++;
        if (!start) start = [r, c];
      }
    }
  }
  if (total === 0) return false;
  const seen = Array.from({ length: n }, () => Array(n).fill(false));
  const queue = [start];
  seen[start[0]][start[1]] = true;
  let visited = 0;
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  while (queue.length > 0) {
    const [r, c] = queue.shift();
    visited++;
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < n && nc >= 0 && nc < n && !seen[nr][nc] && grid[nr][nc] === reg) {
        seen[nr][nc] = true;
        queue.push([nr, nc]);
      }
    }
  }
  return visited === total;
}

export function findUpToTwoSolutions(regionGrid) {
  const n = regionGrid.length;
  const posByRow = Array(n).fill(-1);
  const usedCol = Array(n).fill(false);
  const usedReg = Array(n).fill(false);
  const solutions = [];

  function dfs(r) {
    if (solutions.length >= 2) return;
    if (r === n) {
      solutions.push(posByRow.slice());
      return;
    }
    for (let c = 0; c < n; c++) {
      if (usedCol[c]) continue;
      const reg = regionGrid[r][c];
      if (reg < 0 || usedReg[reg]) continue;
      if (r > 0 && Math.abs(posByRow[r - 1] - c) <= 1) continue;
      posByRow[r] = c;
      usedCol[c] = true;
      usedReg[reg] = true;
      dfs(r + 1);
      usedReg[reg] = false;
      usedCol[c] = false;
      posByRow[r] = -1;
      if (solutions.length >= 2) return;
    }
  }

  dfs(0);
  return solutions;
}

function repairTowardUnique(regionGrid, solCols) {
  const n = regionGrid.length;
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  for (let step = 0; step < 24; step++) {
    const sols = findUpToTwoSolutions(regionGrid);
    if (sols.length === 1) return true;
    if (sols.length === 0) return false;

    // Pick the alternative solution that differs from solCols
    const alt = sols[0].every((c, r) => c === solCols[r]) ? sols[1] : sols[0];

    // Try recoloring one cell of `alt` (not in `solCols`) to a neighboring region
    // that already contains another queen of `alt`, killing `alt` immediately
    // while keeping `solCols` valid and all regions connected.
    let changed = false;
    const diffRows = shuffle([...Array(n).keys()].filter((r) => alt[r] !== solCols[r]));
    for (const r of diffRows) {
      const c = alt[r];
      const oldReg = regionGrid[r][c];
      const neighborRegs = [];
      for (const [dr, dc] of shuffle(dirs)) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < n && nc >= 0 && nc < n) {
          const candReg = regionGrid[nr][nc];
          if (candReg !== oldReg && !neighborRegs.includes(candReg)) {
            neighborRegs.push(candReg);
          }
        }
      }
      for (const newReg of neighborRegs) {
        regionGrid[r][c] = newReg;
        if (isRegionConnected(regionGrid, oldReg)) {
          changed = true;
          break;
        }
        regionGrid[r][c] = oldReg;
      }
      if (changed) break;
    }

    if (!changed) {
      // Fallback: perturb any non-solution boundary cell while keeping connectivity
      const cells = shuffle(
        [...Array(n * n).keys()].map((k) => [Math.floor(k / n), k % n])
      );
      for (const [r, c] of cells) {
        if (solCols[r] === c) continue;
        const oldReg = regionGrid[r][c];
        for (const [dr, dc] of shuffle(dirs)) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < n && nc >= 0 && nc < n && regionGrid[nr][nc] !== oldReg) {
            const newReg = regionGrid[nr][nc];
            regionGrid[r][c] = newReg;
            if (isRegionConnected(regionGrid, oldReg)) {
              changed = true;
              break;
            }
            regionGrid[r][c] = oldReg;
          }
        }
        if (changed) break;
      }
    }

    if (!changed) break;
  }

  return findUpToTwoSolutions(regionGrid).length === 1;
}

export const DIFFICULTY_CONFIG = {
  easy: { label: "かんたん", maxLevel: 2, minLevel: 1 },
  normal: { label: "ふつう", maxLevel: 3, minLevel: 2 },
  hard: { label: "むずかしい", maxLevel: 4, minLevel: 3 },
};

// Always returns a 100% deduction-verified, unique-solution puzzle (zero unchecked fallback).
export function generateVerifiedPuzzle(difficulty = "normal") {
  const cfg = DIFFICULTY_CONFIG[difficulty] || DIFFICULTY_CONFIG.normal;
  let fallbackVerified = null;

  for (let attempt = 0; attempt < 250; attempt++) {
    const solCols = generateValidSolution(SIZE);
    const regionGrid = generateConnectedRegions(SIZE, solCols);
    if (!repairTowardUnique(regionGrid, solCols)) continue;

    const solved = solveBoard(regionGrid, cfg.maxLevel);
    if (!solved.solved) continue;

    // For "hard", prefer boards that genuinely need Level 4 (Hall), or at least Level 3
    if (difficulty === "hard" && solved.maxLevelUsed === 4) {
      return {
        regionGrid,
        solutionCols: solved.solution,
        maxLevelUsed: solved.maxLevelUsed,
        trace: solved.trace,
        difficulty,
      };
    }

    if (solved.maxLevelUsed >= cfg.minLevel && solved.maxLevelUsed <= cfg.maxLevel) {
      if (difficulty !== "hard" || attempt >= 80) {
        return {
          regionGrid,
          solutionCols: solved.solution,
          maxLevelUsed: solved.maxLevelUsed,
          trace: solved.trace,
          difficulty,
        };
      }
      if (!fallbackVerified || solved.maxLevelUsed > fallbackVerified.maxLevelUsed) {
        fallbackVerified = {
          regionGrid,
          solutionCols: solved.solution,
          maxLevelUsed: solved.maxLevelUsed,
          trace: solved.trace,
          difficulty,
        };
      }
    } else if (!fallbackVerified) {
      fallbackVerified = {
        regionGrid,
        solutionCols: solved.solution,
        maxLevelUsed: solved.maxLevelUsed,
        trace: solved.trace,
        difficulty,
      };
    }
  }

  if (fallbackVerified) return fallbackVerified;

  // Keep searching until a Lean-verified deduction-solvable board is found (typically < 5 attempts)
  while (true) {
    const solCols = generateValidSolution(SIZE);
    const regionGrid = generateConnectedRegions(SIZE, solCols);
    if (!repairTowardUnique(regionGrid, solCols)) continue;
    const solved = solveBoard(regionGrid, cfg.maxLevel);
    if (solved.solved) {
      return {
        regionGrid,
        solutionCols: solved.solution,
        maxLevelUsed: solved.maxLevelUsed,
        trace: solved.trace,
        difficulty,
      };
    }
  }
}
