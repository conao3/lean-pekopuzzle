// Puzzle board generator (alternative-solution-guided local repair)
// All deduction solving, uniqueness verification, and logical hints run directly
// on the TypeScript code generated from Lean 4 by `leanfran`.

import {
  Pekopuzzle,
  type Pekopuzzle_ApiAction,
  type Pekopuzzle_ApiGroup,
} from "./_lean/Pekopuzzle/Api.ts";
import { UI_STRINGS, type Lang } from "./i18n.ts";

export const SIZE = 9;

export const UNKNOWN = 0;
export const PLACED = 1;
export const EXCLUDED = 2;

export type Difficulty = "easy" | "normal" | "hard" | "pekora";

export interface RegionMeta {
  id: number;
  code: string;
  name: string;
  color: string;
}

export type ColorTheme = "pastel" | "cud";

// Default modern airy pastel 9-color palette
export const PASTEL_REGIONS: readonly RegionMeta[] = [
  { id: 0, code: "R", name: "Coral", color: "#f7b2ad" },
  { id: 1, code: "O", name: "Apricot", color: "#fcd1a1" },
  { id: 2, code: "Y", name: "Yellow", color: "#faeaa0" },
  { id: 3, code: "L", name: "Lime", color: "#cde9a8" },
  { id: 4, code: "G", name: "Mint", color: "#a6e3d3" },
  { id: 5, code: "C", name: "Sky Blue", color: "#b0defa" },
  { id: 6, code: "B", name: "Periwinkle", color: "#bfc9fa" },
  { id: 7, code: "V", name: "Lavender", color: "#e1bcf7" },
  { id: 8, code: "P", name: "Pink", color: "#fbcbe0" },
];

// Color Universal Design (CUD) 9-color palette optimized across Normal / P / D / T vision
// (Machado 2009 simulation, CIEDE2000 min ΔE00 >= 12.0 for every CVD type, >= 20.6 normal)
export const CUD_REGIONS: readonly RegionMeta[] = [
  { id: 0, code: "R", name: "Red", color: "#d8534c" },
  { id: 1, code: "O", name: "Orange", color: "#f58d42" },
  { id: 2, code: "Y", name: "Yellow", color: "#f1e67a" },
  { id: 3, code: "G", name: "Green", color: "#49c987" },
  { id: 4, code: "C", name: "Sky Blue", color: "#a4dff8" },
  { id: 5, code: "B", name: "Blue", color: "#6799e5" },
  { id: 6, code: "V", name: "Purple", color: "#8b5bc2" },
  { id: 7, code: "P", name: "Pink", color: "#ecabbe" },
  { id: 8, code: "W", name: "Ivory", color: "#f7f5ec" },
];

export const COLOR_THEMES: Record<ColorTheme, { regions: readonly RegionMeta[] }> = {
  pastel: { regions: PASTEL_REGIONS },
  cud: { regions: CUD_REGIONS },
};

let activeColorTheme: ColorTheme = "pastel";

export function getActiveColorTheme(): ColorTheme {
  return activeColorTheme;
}

export function setActiveColorTheme(theme: ColorTheme): void {
  activeColorTheme = theme;
}

export function getRegionMeta(idx: number): RegionMeta | undefined {
  return COLOR_THEMES[activeColorTheme].regions[idx];
}

export const REGION_META: readonly RegionMeta[] = PASTEL_REGIONS;

export const DIFFICULTY_CONFIG: Record<
  Difficulty,
  { minLevel: number; maxLevel: number }
> = {
  easy: { minLevel: 2, maxLevel: 2 },
  normal: { minLevel: 3, maxLevel: 3 },
  hard: { minLevel: 4, maxLevel: 4 },
  pekora: { minLevel: 5, maxLevel: 6 },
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
  targets: [number, number][];
  premiseCells: [number, number][];
  scopeCells: [number, number][];
}

export interface LastPlayerMove {
  r: number;
  c: number;
  mark: 1 | 2;
  prevState: number[][];
}

export interface ExplanationStepHighlight {
  action: Pekopuzzle_ApiAction;
  target: [number, number];
  premiseCells: [number, number][];
  scopeCells: [number, number][];
}

export interface MoveExplanation {
  kind: "mistakeX" | "direct" | "chain" | "undetermined";
  move: LastPlayerMove;
  level: number | null;
  steps: ExplanationStepHighlight[];
}

function groupCells(regionGrid: number[][], g: Pekopuzzle_ApiGroup): [number, number][] {
  const n = regionGrid.length;
  const kind = Number(g.kind);
  const idx = Number(g.idx);
  const idx2 = Number(g.idx2 ?? 0);
  const out: [number, number][] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (
        (kind === 0 && r === idx) ||
        (kind === 1 && c === idx) ||
        (kind === 2 && regionGrid[r][c] === idx) ||
        (kind === 3 && r >= idx && r <= idx + 1 && c >= idx2 && c <= idx2 + 1)
      ) {
        out.push([r, c]);
      }
    }
  }
  return out;
}

function computeActionHighlights(
  regionGrid: number[][],
  boardState: number[][],
  act: Pekopuzzle_ApiAction,
  targets: [number, number][],
): { premiseCells: [number, number][]; scopeCells: [number, number][] } {
  const rule = Number(act.rule);
  const premiseSet = new Set<string>();
  const scopeSet = new Set<string>();
  const targetSet = new Set(targets.map(([r, c]) => `${r},${c}`));

  const addCells = (
    dest: Set<string>,
    g: Pekopuzzle_ApiGroup,
    onlyNonExcluded: boolean,
  ) => {
    for (const [r, c] of groupCells(regionGrid, g)) {
      if (onlyNonExcluded && boardState[r][c] === EXCLUDED) continue;
      if (!targetSet.has(`${r},${c}`)) {
        dest.add(`${r},${c}`);
      }
    }
  };

  if (rule === 0) {
    // Forced single placement: frame the whole group so the single open cell stands out
    for (const g of act.groups1) addCells(scopeSet, g, false);
  } else if (rule === 1) {
    // Conflict with a placed Pekora: premise is the placed Pekora itself
    premiseSet.add(`${Number(act.fromRow)},${Number(act.fromCol)}`);
  } else if (rule === 2 || rule === 4 || rule === 5) {
    // Group containment / Hall / Mixed Hall: open candidates of groups1 are premise; groups2 is scope
    for (const g of act.groups1) addCells(premiseSet, g, true);
    for (const g of act.groups2) addCells(scopeSet, g, false);
  } else if (rule === 3 || rule === 6) {
    // Common 8-neighbor / Forcing Chain: open candidates of groups1 are premise
    for (const g of act.groups1) addCells(premiseSet, g, true);
  }

  const toCoords = (set: Set<string>): [number, number][] =>
    [...set].map((k) => {
      const [r, c] = k.split(",").map(Number);
      return [r, c];
    });

  return {
    premiseCells: toCoords(premiseSet),
    scopeCells: toCoords(scopeSet),
  };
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
        targets: [[r, sc]],
        premiseCells: [],
        scopeCells: [],
      };
    }
  }

  // Call the Lean-verified batched hint finder compiled via leanfran (Levels 1-6)
  const flatState = playerStateGrid.flat();
  const batch = Pekopuzzle.findHintBatchFlat(n, 6, flatRegions, flatState);
  if (!batch) return null;

  const act = batch.action;
  const primaryTarget: [number, number] = [Number(act.targetRow), Number(act.targetCol)];
  const targets: [number, number][] =
    batch.targets.length > 0
      ? batch.targets.map((t) => [Number(t.row), Number(t.col)])
      : [primaryTarget];

  const { premiseCells, scopeCells } = computeActionHighlights(
    regionGrid,
    playerStateGrid,
    act,
    targets,
  );

  return {
    kind: "deduction",
    action: act,
    target: primaryTarget,
    targets,
    premiseCells,
    scopeCells,
  };
}

export function explainPlayerMove(
  regionGrid: number[][],
  flatRegions: number[],
  solutionCols: number[],
  move: LastPlayerMove,
): MoveExplanation {
  if (move.mark === EXCLUDED && solutionCols[move.r] === move.c) {
    return {
      kind: "mistakeX",
      move,
      level: null,
      steps: [],
    };
  }

  const n = regionGrid.length;
  const res = Pekopuzzle.explainMoveFlat(
    n,
    flatRegions,
    move.prevState.flat(),
    move.r,
    move.c,
    move.mark,
  );
  const mode = Number(res.mode);
  if (mode === 0 || res.steps.length === 0) {
    return {
      kind: "undetermined",
      move,
      level: null,
      steps: [],
    };
  }

  const simState = move.prevState.map((row) => row.slice());
  simState[move.r][move.c] = UNKNOWN;
  const steps: ExplanationStepHighlight[] = [];
  for (const act of res.steps) {
    const target: [number, number] = [Number(act.targetRow), Number(act.targetCol)];
    const { premiseCells, scopeCells } = computeActionHighlights(regionGrid, simState, act, [
      target,
    ]);
    steps.push({ action: act, target, premiseCells, scopeCells });
    simState[target[0]][target[1]] = Number(act.rule) === 0 ? PLACED : EXCLUDED;
  }

  return {
    kind: mode === 1 ? "direct" : "chain",
    move,
    level: Number(res.level),
    steps,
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
  const caps = shuffle([2, 3, 4, 6, 8, 10, 12, 15, 21]);
  const counts = Array<number>(n).fill(1);
  const targetCap = Array<number>(n).fill(9);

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

  for (let step = 0; step < 28; step++) {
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

export interface MoveAward {
  level: number;
  points: number;
  label: string;
}

export interface PlayerProgress {
  totalPoints: number;
  clearedCount: number;
  streak: number;
  bestStreak: number;
  levelCounts: [number, number, number, number, number, number]; // Lv1..Lv6 moves scored
}

export interface RankInfo {
  title: string;
  nextPoints: number | null;
}

const PROGRESS_STORAGE_KEY = "pekopuzzle_progress_v1";

const RANK_THRESHOLDS: readonly number[] = [0, 50, 150, 400, 800, 1500];

export function getRankInfo(totalPoints: number, lang: Lang = "en"): RankInfo {
  let idx = 0;
  for (let i = 0; i < RANK_THRESHOLDS.length; i++) {
    if (totalPoints >= RANK_THRESHOLDS[i]) idx = i;
  }
  const next = idx + 1 < RANK_THRESHOLDS.length ? RANK_THRESHOLDS[idx + 1] : null;
  const titles = UI_STRINGS[lang].rankTitles;
  return { title: titles[idx] ?? titles[0], nextPoints: next };
}

export function loadProgress(): PlayerProgress {
  const fallback: PlayerProgress = {
    totalPoints: 0,
    clearedCount: 0,
    streak: 0,
    bestStreak: 0,
    levelCounts: [0, 0, 0, 0, 0, 0],
  };
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const rawCounts = Array.isArray(parsed.levelCounts) ? parsed.levelCounts : [];
    const levelCounts: [number, number, number, number, number, number] = [
      Number(rawCounts[0]) || 0,
      Number(rawCounts[1]) || 0,
      Number(rawCounts[2]) || 0,
      Number(rawCounts[3]) || 0,
      Number(rawCounts[4]) || 0,
      Number(rawCounts[5]) || 0,
    ];
    return {
      totalPoints: Number(parsed.totalPoints) || 0,
      clearedCount: Number(parsed.clearedCount) || 0,
      streak: Number(parsed.streak) || 0,
      bestStreak: Number(parsed.bestStreak) || 0,
      levelCounts,
    };
  } catch {
    return fallback;
  }
}

export function saveProgress(prog: PlayerProgress): void {
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(prog));
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export function classifyPlayerMove(
  flatRegions: number[],
  prevStateGrid: number[][],
  r: number,
  c: number,
  mark: 1 | 2,
  lang: Lang = "en",
): MoveAward {
  const prevFlat = prevStateGrid.flat();
  const lv = Number(Pekopuzzle.classifyMoveFlat(SIZE, flatRegions, prevFlat, r, c, mark));
  const labels = UI_STRINGS[lang].moveLabels;
  if (mark === 2) {
    if (lv === 1) return { level: 1, points: 1, label: "" };
    if (lv === 2) return { level: 2, points: 5, label: labels.exclude[2] };
    if (lv === 3) return { level: 3, points: 15, label: labels.exclude[3] };
    if (lv === 4) return { level: 4, points: 40, label: labels.exclude[4] };
    if (lv === 5) return { level: 5, points: 65, label: labels.exclude[5] };
    if (lv === 6) return { level: 6, points: 90, label: labels.exclude[6] };
    return { level: 0, points: 0, label: "" };
  }
  if (lv === 1) return { level: 1, points: 5, label: labels.place[1] };
  if (lv === 2) return { level: 2, points: 15, label: labels.place[2] };
  if (lv === 3) return { level: 3, points: 30, label: labels.place[3] };
  if (lv === 4) return { level: 4, points: 60, label: labels.place[4] };
  if (lv === 5) return { level: 5, points: 90, label: labels.place[5] };
  if (lv === 6) return { level: 6, points: 120, label: labels.place[6] };
  return { level: 1, points: 5, label: labels.place[1] };
}

export const UNMARKED_CLEAR_CELL_POINTS = 10;

export function computeClearBonus(
  difficulty: Difficulty,
  livesRemaining: number,
  hintsUsed: number,
  lang: Lang = "en",
): { total: number; parts: string[] } {
  const base =
    difficulty === "pekora" ? 100 : difficulty === "hard" ? 50 : difficulty === "normal" ? 25 : 10;
  const bonus = UI_STRINGS[lang].clearBonus;
  let total = base;
  const parts = [bonus.base(base)];
  if (livesRemaining === 3) {
    total += 15;
    parts.push(bonus.noMiss);
  }
  if (hintsUsed === 0) {
    total += 15;
    parts.push(bonus.noHint);
  }
  return { total, parts };
}

// Always returns a Lean-verified board whose maximum required deduction level
// lies within the difficulty's range (easy=Lv2, normal=Lv3, hard=Lv4, pekora=Lv5-6).
export function generateVerifiedPuzzle(difficulty: Difficulty = "normal"): VerifiedPuzzle {
  const cfg = DIFFICULTY_CONFIG[difficulty] ?? DIFFICULTY_CONFIG.normal;

  while (true) {
    const solCols = generateValidSolution(SIZE);
    const regionGrid = generateConnectedRegions(SIZE, solCols);
    if (!repairTowardUnique(regionGrid, solCols)) continue;

    const flatRegions = regionGrid.flat();
    const solved = Pekopuzzle.solveFlat(SIZE, cfg.maxLevel, flatRegions);
    if (!solved.solved) continue;

    const maxLevelUsed = Number(solved.maxLevelUsed);
    if (maxLevelUsed < cfg.minLevel || maxLevelUsed > cfg.maxLevel) continue;

    return {
      regionGrid,
      flatRegions,
      solutionCols: solved.solution.map(Number),
      maxLevelUsed,
      trace: solved.trace,
      difficulty,
    };
  }
}
