// Runs Auto x waves and Auto Pekora chains on the board, and the auto assist menu.
import {
  ASSIST_TIMING,
  AutoAssistSequencer,
  findBasicAutoPlaceStep,
  type AutoAssistStart,
  type AutoExcludeWave,
  type AutoPlaceStep,
} from "./autoAssist.ts";
import { boardHasMarks, checkCleared } from "./boardStatus.ts";
import { renderCellMark } from "./boardView.ts";
import {
  appendChainBurst,
  clearChainVisuals,
  cueAutoPlaceStep,
  prefersReducedMotion,
  removeChainSpark,
  updateChainSpark,
} from "./chainEffects.ts";
import { triggerPuzzleClear } from "./clearSequence.ts";
import {
  autoAssistBtnEl,
  autoAssistEl,
  autoAssistMenuEl,
  autoAssistSummaryEl,
  autoExcludeToggleEl,
  autoPlaceToggleEl,
} from "./dom.ts";
import { invalidateBoardHelp, pushUndoSnapshot } from "./game.ts";
import { EXCLUDED, PLACED, SIZE, UNKNOWN, awardFromLevel } from "./generator.ts";
import { saveProgress, showFloatingPoints, updateScorePill } from "./progressUi.ts";
import { render } from "./render.ts";
import { setAutoExclude, setAutoPlace } from "./settings.ts";
import { scores, state, ui } from "./state.ts";

let autoAssistFrame: number | null = null;
let autoAssistScoreDirty = false;

export const autoAssist = new AutoAssistSequencer({
  autoExclude: () => state.autoExcludeOnPlace,
  autoPlace: () => state.autoPlaceOnBasic,
  canContinue: () => Boolean(state.puzzle) && !state.isLoadingPuzzle && !state.gameOver && !state.isCleared,
  findStep: findAutoPlaceStep,
  collectWaves: collectAutoExcludeWaves,
  applyWaves: applyAutoExcludeWaves,
  cueStep: cueAutoPlaceStep,
  updateCue: updateChainSpark,
  landStep: landAutoPlaceStep,
  isCleared: () => checkCleared(),
  finish: finishAutoAssist,
});

// Turning Auto Pekora on mid-game places what is already forced, as one undoable move.
// A fresh board waits for the first move so Peko starter regions are not solved for the player.
export function startAutoPlaceOnCurrentBoard(): void {
  if (!state.puzzle || state.isLoadingPuzzle || state.gameOver || state.isCleared || state.isDraggingMark || !boardHasMarks()) return;
  flushAutoAssistNow();
  if (state.isCleared || state.gameOver || !findAutoPlaceStep()) return;
  pushUndoSnapshot();
  invalidateBoardHelp();
  render();
  startAutoAssist({ chain: true, holdMs: ASSIST_TIMING.crossLeadMs });
}

export function updateAutoAssistSummary(): void {
  const s = ui();
  autoAssistSummaryEl.textContent =
    state.autoExcludeOnPlace && state.autoPlaceOnBasic
      ? s.autoAssistBoth
      : state.autoExcludeOnPlace
        ? s.autoAssistExcludeOnly
        : state.autoPlaceOnBasic
          ? s.autoAssistPlaceOnly
          : s.autoAssistOff;
  autoAssistBtnEl.classList.toggle("active", state.autoExcludeOnPlace || state.autoPlaceOnBasic);
  // The summary width can rewrap the status row, so keep an open menu on screen.
  if (isAutoAssistMenuOpen()) positionAutoAssistMenu();
}

export function isAutoAssistMenuOpen(): boolean {
  return !autoAssistMenuEl.hidden;
}

export function setAutoAssistMenuOpen(open: boolean): void {
  if (open === isAutoAssistMenuOpen()) return;
  autoAssistMenuEl.hidden = !open;
  autoAssistBtnEl.setAttribute("aria-expanded", String(open));
  autoAssistEl.classList.toggle("open", open);
  if (open) positionAutoAssistMenu();
}

// One measurement when the menu opens, never during board animations.
function positionAutoAssistMenu(): void {
  const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
  const btn = autoAssistBtnEl.getBoundingClientRect();
  const width = Math.min(276, viewportWidth - 16);
  const left = Math.max(8, Math.min(btn.right - width, viewportWidth - 8 - width));
  autoAssistMenuEl.style.width = `${width}px`;
  autoAssistMenuEl.style.left = `${Math.round(left - btn.left)}px`;
  autoAssistEl.classList.toggle("drop-down", btn.top < autoAssistMenuEl.offsetHeight + 12);
}

// Group basic-rule conflict cells into concentric wave rings radiating outward from (r, c).
// Cells already marked x are included so the wave visibly flows across them unbroken;
// only UNKNOWN cells are ever mutated or scored when a ring fires.
function collectAutoExcludeWaves(r: number, c: number): AutoExcludeWave[] {
  if (!state.puzzle) return [];
  const region = state.puzzle.regionGrid[r][c];
  const byDelay = new Map<number, { r: number; c: number }[]>();
  for (let rr = 0; rr < SIZE; rr++) {
    for (let cc = 0; cc < SIZE; cc++) {
      if (rr === r && cc === c) continue;
      const st = state.stateGrid[rr][cc];
      if (st !== UNKNOWN && st !== EXCLUDED) continue;
      const conflicts =
        rr === r ||
        cc === c ||
        state.puzzle.regionGrid[rr][cc] === region ||
        (Math.abs(rr - r) <= 1 && Math.abs(cc - c) <= 1);
      if (!conflicts) continue;
      const ring = Math.max(1, Math.round(Math.hypot(rr - r, cc - c)));
      // Concentric integer-distance rings: ring 1 (8 neighbors) at 0ms, ring 8 at ~145ms
      const delayMs = Math.round(Math.pow(ring - 1, 0.82) * 29);
      let bucket = byDelay.get(delayMs);
      if (!bucket) {
        bucket = [];
        byDelay.set(delayMs, bucket);
      }
      bucket.push({ r: rr, c: cc });
    }
  }
  return Array.from(byDelay.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([delayMs, cells]) => ({ delayMs, cells }));
}

function awardAutoExcludeCell(r: number, c: number): boolean {
  const scoreKey = `2:${r},${c}`;
  if (state.scoredCells.has(scoreKey)) return false;
  state.scoredCells.add(scoreKey);
  state.puzzlePointsEarned += 1;
  scores.record({ kind: "move", points: 1, level: 1, count: 1 });
  return true;
}

function applyAutoExcludeWaves(waves: AutoExcludeWave[], elapsed: number, animate: boolean): void {
  let awarded = false;
  while (waves.length && waves[0].delayMs <= elapsed) {
    const wave = waves.shift()!;
    for (const { r, c } of wave.cells) {
      if (state.stateGrid[r][c] === PLACED) continue;
      const cell = state.cellEls[r][c];
      if (state.stateGrid[r][c] === EXCLUDED) {
        if (animate) {
          cell.classList.add("sweep-flash-wave");
          cell.querySelector(".x-layer:not(.wave-pop)")?.classList.add("wave-echo");
        }
        continue;
      }
      state.stateGrid[r][c] = EXCLUDED;
      if (awardAutoExcludeCell(r, c)) awarded = true;
      renderCellMark(cell, "x", state.currentLang, animate ? "wave" : undefined);
    }
  }
  if (awarded) {
    autoAssistScoreDirty = true;
    if (animate) updateScorePill(true);
  }
}

function findAutoPlaceStep(): AutoPlaceStep | null {
  if (!state.puzzle) return null;
  return findBasicAutoPlaceStep(state.puzzle.flatRegions, state.stateGrid, state.puzzle.solutionCols);
}

// Land one Auto Pekora: Lv1 placement points, the springy chain pop, a soft bloom and motes.
function landAutoPlaceStep(step: AutoPlaceStep, index: number, animate: boolean): boolean {
  const { r, c } = step;
  if (!state.puzzle || state.stateGrid[r][c] !== UNKNOWN || state.puzzle.solutionCols[r] !== c) return false;
  state.stateGrid[r][c] = PLACED;
  state.wrongFlashGrid[r][c] = false;
  const cell = state.cellEls[r][c];
  cell.classList.remove("chain-target-cue");
  renderCellMark(cell, "placed", state.currentLang, animate ? "chain" : undefined);

  const scoreKey = `1:${r},${c}`;
  let points = 0;
  if (!state.scoredCells.has(scoreKey)) {
    const award = awardFromLevel(1, 1, state.currentLang);
    state.scoredCells.add(scoreKey);
    state.puzzlePointsEarned += award.points;
    scores.record({ kind: "move", points: award.points, level: 1, count: 1 });
    points = award.points;
    autoAssistScoreDirty = true;
  }
  if (!animate) return true;

  removeChainSpark(true);
  cell.classList.add("chain-place-flash");
  appendChainBurst(r, c, index);
  if (points) {
    const s = ui();
    const label = index >= 2 ? s.autoPlaceChainLabel(index) : s.autoPlaceFirstLabel;
    showFloatingPoints(r, c, points, label, index >= 2 ? 3 : 1);
    updateScorePill(true);
  }
  render();
  return true;
}

function finishAutoAssist(result: { placed: number; cleared: boolean; animated: boolean }): void {
  if (autoAssistFrame !== null) {
    cancelAnimationFrame(autoAssistFrame);
    autoAssistFrame = null;
  }
  removeChainSpark();
  if (!result.animated) clearChainVisuals();
  if (autoAssistScoreDirty) {
    autoAssistScoreDirty = false;
    saveProgress();
    updateScorePill(true);
  }
  if (result.cleared && !state.isCleared && !state.gameOver) {
    triggerPuzzleClear();
    return;
  }
  if (!result.animated) render();
}

function onAutoAssistFrame(now: number): void {
  autoAssistFrame = null;
  if (autoAssist.tick(now) && autoAssistFrame === null) {
    autoAssistFrame = requestAnimationFrame(onAutoAssistFrame);
  }
}

// Start Auto x waves and/or an Auto Pekora chain after a board change.
export function startAutoAssist(opts: AutoAssistStart): void {
  if (!autoAssist.start(opts, performance.now())) return;
  if (document.hidden || prefersReducedMotion()) {
    flushAutoAssistNow();
    return;
  }
  if (autoAssistFrame === null) autoAssistFrame = requestAnimationFrame(onAutoAssistFrame);
}

// Complete every pending wave and chain step at once (reduced motion, hidden tab, puzzle clear).
export function flushAutoAssistNow(): void {
  if (autoAssistFrame !== null) {
    cancelAnimationFrame(autoAssistFrame);
    autoAssistFrame = null;
  }
  autoAssist.flush();
}

// Interrupt an active chain after finishing only the step already in flight (and its Auto x waves).
export function interruptAutoAssist(): void {
  if (autoAssistFrame !== null) {
    cancelAnimationFrame(autoAssistFrame);
    autoAssistFrame = null;
  }
  autoAssist.interrupt();
}

// Drop pending work without touching the board (undo, retry, new or shared puzzle).
export function cancelAutoAssist(): void {
  autoAssist.cancel();
  if (autoAssistFrame !== null) {
    cancelAnimationFrame(autoAssistFrame);
    autoAssistFrame = null;
  }
  clearChainVisuals();
  if (autoAssistScoreDirty) {
    autoAssistScoreDirty = false;
    saveProgress();
  }
}

export function initAssistMenu(): void {
  autoExcludeToggleEl.checked = state.autoExcludeOnPlace;
  autoPlaceToggleEl.checked = state.autoPlaceOnBasic;

  autoExcludeToggleEl.addEventListener("change", () => {
    setAutoExclude(autoExcludeToggleEl.checked);
  });

  autoPlaceToggleEl.addEventListener("change", () => {
    setAutoPlace(autoPlaceToggleEl.checked);
  });

  autoAssistBtnEl.addEventListener("click", () => {
    setAutoAssistMenuOpen(!isAutoAssistMenuOpen());
  });

  document.addEventListener(
    "pointerdown",
    (e) => {
      if (isAutoAssistMenuOpen() && !autoAssistEl.contains(e.target as Node)) setAutoAssistMenuOpen(false);
    },
    true,
  );

  autoAssistEl.addEventListener("focusout", (e) => {
    const next = e.relatedTarget as Node | null;
    if (next && !autoAssistEl.contains(next)) setAutoAssistMenuOpen(false);
  });

  window.addEventListener("resize", () => {
    if (isAutoAssistMenuOpen()) positionAutoAssistMenu();
  });
}
