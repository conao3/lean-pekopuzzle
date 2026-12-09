// Puzzle board generator (alternative-solution-guided local repair)
// All deduction solving, uniqueness verification, and logical hints run directly
// on the TypeScript code generated from Lean 4 by `leanfran`.

import {
  Pekopuzzle,
  type Pekopuzzle_ApiAction,
  type Pekopuzzle_ApiGroup,
} from "./_lean/Pekopuzzle/Api.ts";

export const SIZE = 8;

export const UNKNOWN = 0;
export const PLACED = 1;
export const EXCLUDED = 2;

export type Difficulty = "easy" | "normal" | "hard";

export interface RegionMeta {
  id: number;
  code: string;
  name: string;
  color: string;
}

export const REGION_META: readonly RegionMeta[] = [
  { id: 0, code: "R", name: "赤", color: "#f28b82" },
  { id: 1, code: "O", name: "オレンジ", color: "#fbbc74" },
  { id: 2, code: "Y", name: "黄色", color: "#fde277" },
  { id: 3, code: "L", name: "きみどり", color: "#b6df85" },
  { id: 4, code: "G", name: "みどり", color: "#7fd4c4" },
  { id: 5, code: "C", name: "みずいろ", color: "#8ccdf8" },
  { id: 6, code: "B", name: "あおむらさき", color: "#a5b0f5" },
  { id: 7, code: "V", name: "むらさき", color: "#d7a4f2" },
];

export const DIFFICULTY_CONFIG: Record<
  Difficulty,
  { label: string; maxLevel: number; minLevel: number }
> = {
  easy: { label: "かんたん", maxLevel: 2, minLevel: 1 },
  normal: { label: "ふつう", maxLevel: 3, minLevel: 2 },
  hard: { label: "むずかしい", maxLevel: 4, minLevel: 3 },
};

export interface VerifiedPuzzle {
  regionGrid: number[][];
  flatRegions: number[];
  solutionCols: number[];
  maxLevelUsed: number;
  trace: Pekopuzzle_ApiAction[];
  difficulty: Difficulty;
}

export interface HumanHint {
  kind: "mistakeX" | "deduction";
  action?: Pekopuzzle_ApiAction;
  target: [number, number];
  highlightCells: [number, number][];
  message: string;
}

export function groupLabelJa(g: Pekopuzzle_ApiGroup): string {
  const kind = Number(g.kind);
  const idx = Number(g.idx);
  if (kind === 0) return `${idx + 1}行目`;
  if (kind === 1) return `${idx + 1}列目`;
  const meta = REGION_META[idx];
  return meta ? `${meta.name}の領域` : `色${idx + 1}`;
}

export function describeActionJa(act: Pekopuzzle_ApiAction): string {
  const r = Number(act.targetRow);
  const c = Number(act.targetCol);
  const rule = Number(act.rule);
  const pos = `(${r + 1}行, ${c + 1}列)`;

  if (rule === 0) {
    const g = act.groups1[0];
    return `【Lv1 単独確定】${g ? groupLabelJa(g) : "領域"}で残っている候補は ${pos} だけなので、ここにぺこらが確定します。`;
  }
  if (rule === 1) {
    const fr = Number(act.fromRow);
    const fc = Number(act.fromCol);
    return `【Lv1 干渉除外】(${fr + 1}行, ${fc + 1}列) のぺこらと同じ行・列・色または周囲8マスのため、${pos} は除外できます。`;
  }
  if (rule === 2) {
    const g1 = act.groups1[0];
    const g2 = act.groups2[0];
    return `【Lv2 領域絞り込み】${g1 ? groupLabelJa(g1) : ""}の候補はすべて${g2 ? groupLabelJa(g2) : ""}にあるため、${g2 ? groupLabelJa(g2) : ""}の他マス ${pos} は除外できます。`;
  }
  if (rule === 3) {
    const g = act.groups1[0];
    return `【Lv3 共通隣接除外】${g ? groupLabelJa(g) : ""}の残り候補すべてと隣接しているため、${pos} には置けません。`;
  }
  const s1 = act.groups1.map(groupLabelJa).join("・");
  const s2 = act.groups2.map(groupLabelJa).join("・");
  return `【Lv4 集合除外 (Hall)】${act.groups1.length}個（${s1}）の候補がすべて${act.groups2.length}個（${s2}）に収まっているため、${pos} は除外できます。`;
}

function groupCells(regionGrid: number[][], g: Pekopuzzle_ApiGroup): [number, number][] {
  const n = regionGrid.length;
  const kind = Number(g.kind);
  const idx = Number(g.idx);
  const out: [number, number][] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (
        (kind === 0 && r === idx) ||
        (kind === 1 && c === idx) ||
        (kind === 2 && regionGrid[r][c] === idx)
      ) {
        out.push([r, c]);
      }
    }
  }
  return out;
}

export function findHumanHint(
  regionGrid: number[][],
  flatRegions: number[],
  playerStateGrid: number[][],
  solutionCols: number[],
): HumanHint | null {
  const n = regionGrid.length;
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

  // Call the Lean-verified hint finder compiled via leanfran
  const flatState = playerStateGrid.flat();
  const act = Pekopuzzle.findHintFlat(n, 4, flatRegions, flatState);
  if (!act) return null;

  const highlightSet = new Set<string>();
  const addGroup = (g: Pekopuzzle_ApiGroup) => {
    for (const [r, c] of groupCells(regionGrid, g)) {
      highlightSet.add(`${r},${c}`);
    }
  };

  if (Number(act.rule) === 1) {
    highlightSet.add(`${Number(act.fromRow)},${Number(act.fromCol)}`);
  } else {
    for (const g of act.groups1) addGroup(g);
    for (const g of act.groups2) addGroup(g);
  }

  const highlightCells: [number, number][] = [...highlightSet].map((k) => {
    const [r, c] = k.split(",").map(Number);
    return [r, c];
  });

  return {
    kind: "deduction",
    action: act,
    target: [Number(act.targetRow), Number(act.targetCol)],
    highlightCells,
    message: describeActionJa(act),
  };
}

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateValidSolution(n = SIZE): number[] {
  const posByRow = Array<number>(n).fill(-1);
  const usedCol = Array<boolean>(n).fill(false);

  function backtrack(r: number): boolean {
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

function generateConnectedRegions(n: number, solCols: number[]): number[][] {
  const grid = Array.from({ length: n }, () => Array<number>(n).fill(-1));
  const regOrder = shuffle([...Array(n).keys()]);
  const caps = shuffle([2, 3, 4, 6, 8, 10, 13, 18]);
  const counts = Array<number>(n).fill(1);
  const targetCap = Array<number>(n).fill(8);

  for (let r = 0; r < n; r++) {
    const reg = regOrder[r];
    grid[r][solCols[r]] = reg;
    targetCap[reg] = caps[r % caps.length];
  }

  const dirs: readonly [number, number][] = [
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
      const frontier: { r: number; c: number; penalty: number }[] = [];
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

function isRegionConnected(grid: number[][], reg: number): boolean {
  const n = grid.length;
  let total = 0;
  let start: [number, number] | null = null;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r][c] === reg) {
        total++;
        if (!start) start = [r, c];
      }
    }
  }
  if (total === 0 || !start) return false;
  const seen = Array.from({ length: n }, () => Array<boolean>(n).fill(false));
  const queue: [number, number][] = [start];
  seen[start[0]][start[1]] = true;
  let visited = 0;
  const dirs: readonly [number, number][] = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  while (queue.length > 0) {
    const [r, c] = queue.shift()!;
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

export function findUpToTwoSolutions(regionGrid: number[][]): number[][] {
  const n = regionGrid.length;
  const posByRow = Array<number>(n).fill(-1);
  const usedCol = Array<boolean>(n).fill(false);
  const usedReg = Array<boolean>(n).fill(false);
  const solutions: number[][] = [];

  function dfs(r: number): void {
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

function repairTowardUnique(regionGrid: number[][], solCols: number[]): boolean {
  const n = regionGrid.length;
  const dirs: readonly [number, number][] = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  for (let step = 0; step < 24; step++) {
    const sols = findUpToTwoSolutions(regionGrid);
    if (sols.length === 1) return true;
    if (sols.length === 0) return false;

    const alt = sols[0].every((c, r) => c === solCols[r]) ? sols[1] : sols[0];
    let changed = false;
    const diffRows = shuffle([...Array(n).keys()].filter((r) => alt[r] !== solCols[r]));
    for (const r of diffRows) {
      const c = alt[r];
      const oldReg = regionGrid[r][c];
      const neighborRegs: number[] = [];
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
      const cells = shuffle(
        [...Array(n * n).keys()].map((k): [number, number] => [Math.floor(k / n), k % n]),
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

// Always verifies candidates with the Lean-proved `Pekopuzzle.solveFlat` generated via leanfran.
export function generateVerifiedPuzzle(difficulty: Difficulty = "normal"): VerifiedPuzzle {
  const cfg = DIFFICULTY_CONFIG[difficulty] ?? DIFFICULTY_CONFIG.normal;
  let fallbackVerified: VerifiedPuzzle | null = null;

  for (let attempt = 0; attempt < 250; attempt++) {
    const solCols = generateValidSolution(SIZE);
    const regionGrid = generateConnectedRegions(SIZE, solCols);
    if (!repairTowardUnique(regionGrid, solCols)) continue;

    const flatRegions = regionGrid.flat();
    // Run the Lean 4 verified solver compiled by leanfran directly in JS/TS
    const solved = Pekopuzzle.solveFlat(SIZE, cfg.maxLevel, flatRegions);
    if (!solved.solved) continue;

    const maxLevelUsed = Number(solved.maxLevelUsed);
    const puzzleObj: VerifiedPuzzle = {
      regionGrid,
      flatRegions,
      solutionCols: solved.solution.map(Number),
      maxLevelUsed,
      trace: solved.trace,
      difficulty,
    };

    if (difficulty === "hard" && maxLevelUsed === 4) {
      return puzzleObj;
    }

    if (maxLevelUsed >= cfg.minLevel && maxLevelUsed <= cfg.maxLevel) {
      if (difficulty !== "hard" || attempt >= 80) {
        return puzzleObj;
      }
      if (!fallbackVerified || maxLevelUsed > fallbackVerified.maxLevelUsed) {
        fallbackVerified = puzzleObj;
      }
    } else if (!fallbackVerified) {
      fallbackVerified = puzzleObj;
    }
  }

  if (fallbackVerified) return fallbackVerified;

  while (true) {
    const solCols = generateValidSolution(SIZE);
    const regionGrid = generateConnectedRegions(SIZE, solCols);
    if (!repairTowardUnique(regionGrid, solCols)) continue;
    const flatRegions = regionGrid.flat();
    const solved = Pekopuzzle.solveFlat(SIZE, cfg.maxLevel, flatRegions);
    if (solved.solved) {
      return {
        regionGrid,
        flatRegions,
        solutionCols: solved.solution.map(Number),
        maxLevelUsed: Number(solved.maxLevelUsed),
        trace: solved.trace,
        difficulty,
      };
    }
  }
}
