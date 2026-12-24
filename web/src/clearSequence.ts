// Puzzle clear: sweep of the remaining cells, bonus, and clear effects.
import { flushAutoAssistNow } from "./assistController.ts";
import { computeClearStyle, getElapsedSolveMs, pausePuzzleTimer } from "./boardStatus.ts";
import { renderCellMark } from "./boardView.ts";
import { clearFxLayerEl } from "./dom.ts";
import {
  EXCLUDED,
  PLACED,
  SIZE,
  UNKNOWN,
  UNMARKED_CLEAR_CELL_POINTS,
  computeClearBonus,
  type ClearStyle,
} from "./generator.ts";
import { saveProgress, showFloatingPoints, updateScorePill } from "./progressUi.ts";
import { render } from "./render.ts";
import { scores, state } from "./state.ts";

let clearSweepTimer: ReturnType<typeof setTimeout> | null = null;
let clearSweepSeq = 0;
let clearFxTimer: ReturnType<typeof setTimeout> | null = null;

const CLEAR_FX_COLORS: Record<Exclude<ClearStyle, "normal">, string[]> = {
  "pekora-only": ["#ffd84d", "#f59e0b", "#ff8a1f", "#fff3c4", "#ffe066"],
  "x-only": ["#3b82f6", "#22d3ee", "#a78bfa", "#ffd84d", "#6366f1"],
};

export function clearClearFx(): void {
  if (clearFxTimer !== null) {
    clearTimeout(clearFxTimer);
    clearFxTimer = null;
  }
  clearFxLayerEl.replaceChildren();
}

function spawnClearFx(style: ClearStyle): void {
  clearClearFx();
  if (style === "normal") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const colors = CLEAR_FX_COLORS[style];
  const count = 28;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const p = document.createElement("span");
    const shape = i % 3 === 0 ? "sparkle" : i % 3 === 1 ? "confetti" : "dot";
    p.className = `clear-fx-particle ${shape}`;
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
    const dist = 90 + Math.random() * 90;
    p.style.setProperty("--dx", `${Math.round(Math.cos(angle) * dist)}px`);
    p.style.setProperty("--dy", `${Math.round(Math.sin(angle) * dist - 20)}px`);
    p.style.setProperty("--rot", `${Math.round((Math.random() - 0.5) * 540)}deg`);
    p.style.setProperty("--delay", `${Math.round(Math.random() * 120)}ms`);
    p.style.setProperty("--fx-color", colors[i % colors.length]);
    frag.appendChild(p);
  }
  clearFxLayerEl.appendChild(frag);
  clearFxTimer = setTimeout(() => {
    clearFxTimer = null;
    clearFxLayerEl.replaceChildren();
  }, 1700);
}

export function cancelClearSweep(): void {
  clearSweepSeq += 1;
  if (clearSweepTimer !== null) {
    clearTimeout(clearSweepTimer);
    clearSweepTimer = null;
  }
  state.isSweepingClear = false;
}

export function finishClearSweepNow(): void {
  if (!state.isSweepingClear) return;
  cancelClearSweep();
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (state.stateGrid[r][c] === UNKNOWN) {
        state.stateGrid[r][c] = state.puzzle && state.puzzle.solutionCols[r] === c ? PLACED : EXCLUDED;
      }
    }
  }
  state.clearedAt = performance.now();
  updateScorePill(true);
  render();
  if (state.lastClearSummary) spawnClearFx(state.lastClearSummary.clearStyle);
}

export function triggerPuzzleClear(): void {
  flushAutoAssistNow();
  if (state.isCleared) return;
  cancelClearSweep();
  clearClearFx();
  pausePuzzleTimer();
  const clearStyle = computeClearStyle();
  state.isCleared = true;
  const elapsedMs = getElapsedSolveMs();

  // Collect all unmarked cells; true Pekora cells become Pekoras, the rest become x
  type SweepItem = { r: number; c: number; target: number; awardPoint: boolean };
  const sweepCells: SweepItem[] = [];
  let sweepPoints = 0;
  let sweepAwardCount = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (state.stateGrid[r][c] === UNKNOWN) {
        const target = state.puzzle && state.puzzle.solutionCols[r] === c ? PLACED : EXCLUDED;
        const scoreKey = `${target === PLACED ? 1 : 2}:${r},${c}`;
        const awardPoint = !state.scoredCells.has(scoreKey);
        if (awardPoint) {
          state.scoredCells.add(scoreKey);
          sweepPoints += UNMARKED_CLEAR_CELL_POINTS;
          sweepAwardCount += 1;
        }
        sweepCells.push({ r, c, target, awardPoint });
      }
    }
  }
  if (clearStyle === "pekora-only") {
    // Diagonal wave from the top-left corner
    sweepCells.sort((a, b) => a.r + a.c - (b.r + b.c) || a.r - b.r);
  }

  const clearedDiff = state.puzzle ? state.puzzle.difficulty : state.currentDifficulty;
  const startDisplayedPoints = scores.value.totalPoints;
  const bonus = computeClearBonus(clearedDiff, state.lives, state.hintsUsedInPuzzle, state.currentLang, clearStyle);

  // Persist final total immediately so points are never lost on navigation/reload
  state.puzzlePointsEarned += sweepPoints + bonus.total;
  scores.record({ kind: "clear", points: sweepPoints + bonus.total, count: sweepAwardCount });
  saveProgress();

  state.lastClearSummary = {
    total: state.puzzlePointsEarned,
    sweepPoints,
    difficulty: clearedDiff,
    lives: state.lives,
    hintsUsed: state.hintsUsedInPuzzle,
    elapsedMs,
    clearStyle,
  };

  if (sweepCells.length === 0) {
    state.clearedAt = performance.now();
    updateScorePill(true);
    render();
    spawnClearFx(clearStyle);
    return;
  }

  state.isSweepingClear = true;
  state.sweepStartedAt = performance.now();
  const seq = ++clearSweepSeq;
  render();
  updateScorePill(false, startDisplayedPoints);

  const stepMs =
    clearStyle === "x-only"
      ? 95
      : clearStyle === "pekora-only"
        ? 20
        : Math.max(16, Math.min(34, Math.round(720 / sweepCells.length)));
  let shownPoints = startDisplayedPoints;
  let idx = 0;

  const tick = () => {
    if (seq !== clearSweepSeq) return;
    if (idx >= sweepCells.length) {
      clearSweepTimer = setTimeout(() => {
        if (seq !== clearSweepSeq) return;
        state.isSweepingClear = false;
        clearSweepTimer = null;
        state.clearedAt = performance.now();
        updateScorePill(true);
        render();
        spawnClearFx(clearStyle);
      }, clearStyle === "x-only" ? 260 : 140);
      return;
    }

    const item = sweepCells[idx++];
    state.stateGrid[item.r][item.c] = item.target;
    renderCellMark(
      state.cellEls[item.r][item.c],
      item.target === PLACED ? "placed" : "x",
      state.currentLang,
      clearStyle === "x-only" ? "reveal" : clearStyle === "pekora-only" ? "gold" : "sweep",
    );
    if (item.awardPoint) {
      shownPoints += UNMARKED_CLEAR_CELL_POINTS;
      const bump = clearStyle === "x-only" || idx % 3 === 1 || idx === sweepCells.length;
      updateScorePill(bump, shownPoints);
      showFloatingPoints(
        item.r,
        item.c,
        UNMARKED_CLEAR_CELL_POINTS,
        "",
        1,
        clearStyle !== "x-only",
      );
    }

    clearSweepTimer = setTimeout(tick, stepMs);
  };

  clearSweepTimer = setTimeout(tick, clearStyle === "x-only" ? 180 : 90);
}
