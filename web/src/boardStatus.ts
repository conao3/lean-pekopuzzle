// Board queries and the solve timer.
import { EXCLUDED, PLACED, SIZE, UNKNOWN, type ClearStyle } from "./generator.ts";
import { MAX_LIVES, state } from "./state.ts";

let puzzleActiveMs = 0;
let puzzleTimerStartedAt: number | null = null;
let puzzleTimerHasStarted = false;

export function boardHasMarks(): boolean {
  return state.stateGrid.some((row) => row.some((v) => v !== UNKNOWN));
}

export function countPlaced(): number {
  let cnt = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (state.stateGrid[r][c] === PLACED) cnt++;
    }
  }
  return cnt;
}

function countExcluded(): number {
  let cnt = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (state.stateGrid[r][c] === EXCLUDED) cnt++;
    }
  }
  return cnt;
}

function allSolutionPlaced(): boolean {
  if (!state.puzzle) return false;
  for (let r = 0; r < SIZE; r++) {
    if (state.stateGrid[r][state.puzzle.solutionCols[r]] !== PLACED) return false;
  }
  return true;
}

// True when every non-solution cell carries an x and no true Pekora cell does
function allNonSolutionExcluded(): boolean {
  if (!state.puzzle) return false;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const isSolution = state.puzzle.solutionCols[r] === c;
      const excluded = state.stateGrid[r][c] === EXCLUDED;
      if (isSolution === excluded) return false;
    }
  }
  return true;
}

export function checkCleared(): boolean {
  if (!state.puzzle) return false;
  if (allSolutionPlaced() && countPlaced() === SIZE) return true;
  // Auto-clearing by marking all non-solution cells with x applies only to pure x-only runs
  return countPlaced() === 0 && allNonSolutionExcluded();
}

export function computeClearStyle(): ClearStyle {
  if (allSolutionPlaced() && countExcluded() === 0) return "pekora-only";
  if (allNonSolutionExcluded() && countPlaced() === 0) return "x-only";
  return "normal";
}

export function formatSolveTime(ms: number): string {
  const totalSec = Math.max(1, Math.round(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad2 = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad2(mins)}:${pad2(secs)}` : `${mins}:${pad2(secs)}`;
}

export function resetPuzzleTimer(): void {
  puzzleActiveMs = 0;
  puzzleTimerStartedAt = null;
  puzzleTimerHasStarted = false;
}

export function ensurePuzzleTimerStarted(): void {
  if (puzzleTimerHasStarted || state.isCleared || state.gameOver || state.isLoadingPuzzle || !state.puzzle) return;
  puzzleTimerHasStarted = true;
  if (!document.hidden) {
    puzzleTimerStartedAt = performance.now();
  }
}

export function pausePuzzleTimer(): void {
  if (puzzleTimerStartedAt !== null) {
    puzzleActiveMs += Math.max(0, performance.now() - puzzleTimerStartedAt);
    puzzleTimerStartedAt = null;
  }
}

export function resumePuzzleTimer(): void {
  if (
    puzzleTimerHasStarted &&
    puzzleTimerStartedAt === null &&
    state.puzzle &&
    !state.isCleared &&
    !state.gameOver &&
    !state.isLoadingPuzzle
  ) {
    puzzleTimerStartedAt = performance.now();
  }
}

export function getElapsedSolveMs(): number {
  const running = puzzleTimerStartedAt !== null ? Math.max(0, performance.now() - puzzleTimerStartedAt) : 0;
  return Math.max(0, Math.round(puzzleActiveMs + running));
}

export function hasUnsavedProgress(): boolean {
  if (!state.puzzle || state.isCleared || state.gameOver) return false;
  if (state.lives < MAX_LIVES) return true;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (state.stateGrid[r][c] !== UNKNOWN) return true;
    }
  }
  return false;
}
