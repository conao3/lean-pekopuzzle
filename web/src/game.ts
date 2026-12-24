// Puzzle lifecycle, player moves, history, hints, and explanations.
import { cancelAutoAssist, interruptAutoAssist, startAutoAssist } from "./assistController.ts";
import { ASSIST_TIMING } from "./autoAssist.ts";
import {
  checkCleared,
  ensurePuzzleTimerStarted,
  pausePuzzleTimer,
  resetPuzzleTimer,
} from "./boardStatus.ts";
import { cancelClearSweep, clearClearFx, triggerPuzzleClear } from "./clearSequence.ts";
import { floatLayerEl, loadingOverlayEl, redoBtnEl, statusEl, undoBtnEl } from "./dom.ts";
import { EXCLUDED, PLACED, SIZE, UNKNOWN, awardFromLevel, type Difficulty } from "./generator.ts";
import { clearPendingTap, commitPendingTap, resetPointer } from "./pointer.ts";
import { saveProgress, showFloatingPoints, updateScorePill } from "./progressUi.ts";
import { render } from "./render.ts";
import { clearBoardUrlParam, resetClearShareButton, showToast } from "./share.ts";
import {
  MAX_LIVES,
  difficultyLabel,
  logicClient,
  moveHistory,
  puzzlePool,
  scores,
  state,
  ui,
  type HelpPanel,
} from "./state.ts";

let loadSeq = 0;
let puzzleRunSeq = 0;

function captureBoard() {
  return { grid: state.stateGrid.map((row) => row.slice()), lastMove: state.lastMove };
}

export function pushUndoSnapshot(): void {
  moveHistory.record(captureBoard());
}

export function navigateHistory(direction: "undo" | "redo"): void {
  if (!state.puzzle || state.isLoadingPuzzle || state.gameOver || state.isCleared) return;
  resetPointer();
  commitPendingTap();
  if (state.gameOver || state.isCleared || !(direction === "undo" ? moveHistory.canUndo : moveHistory.canRedo)) return;
  cancelAutoAssist();
  const snapshot = moveHistory[direction](captureBoard());
  if (!snapshot) return;
  state.stateGrid = snapshot.grid;
  state.lastMove = snapshot.lastMove;
  invalidateBoardHelp();
  const active = document.activeElement;
  render();
  // Keep keyboard focus in the controls if the action exhausted one stack.
  if (active === undoBtnEl && undoBtnEl.disabled) redoBtnEl.focus({ preventScroll: true });
  if (active === redoBtnEl && redoBtnEl.disabled) undoBtnEl.focus({ preventScroll: true });
}

export async function startNewPuzzle(diff: Difficulty = state.currentDifficulty): Promise<void> {
  const seq = ++loadSeq;
  state.currentDifficulty = diff;
  state.isSharedArrival = false;
  clearBoardUrlParam();
  updateDifficultyTabs();
  cancelAutoAssist();
  cancelClearSweep();
  clearPendingTap();
  state.lastMove = null;
  invalidateBoardHelp();

  const needsWait = !puzzlePool.hasCached(diff);
  if (needsWait) {
    state.isLoadingPuzzle = true;
    loadingOverlayEl.classList.add("active");
    if (!state.puzzle) {
      statusEl.className = "message-banner playing";
      statusEl.textContent = ui().loadingDiff(difficultyLabel(diff));
    }
  }

  const nextPuzzle = await puzzlePool.take(diff);
  if (seq !== loadSeq) return;

  state.isLoadingPuzzle = false;
  loadingOverlayEl.classList.remove("active");
  state.puzzle = nextPuzzle;
  retryCurrentPuzzle();
  puzzlePool.warmAll(diff);
}

export async function loadInitialPuzzle(): Promise<void> {
  let sharedParam: string | null = null;
  try {
    sharedParam = new URLSearchParams(window.location.search).get("b");
  } catch {
    sharedParam = null;
  }

  if (sharedParam) {
    const seq = ++loadSeq;
    state.isLoadingPuzzle = true;
    loadingOverlayEl.classList.add("active");
    statusEl.className = "message-banner playing";
    statusEl.textContent = ui().loadingBoard;

    const shared = await logicClient.loadShared(sharedParam);
    if (seq !== loadSeq) return;

    state.isLoadingPuzzle = false;
    loadingOverlayEl.classList.remove("active");
    if (shared) {
      state.currentDifficulty = shared.difficulty;
      state.isSharedArrival = true;
      updateDifficultyTabs();
      cancelAutoAssist();
      state.puzzle = shared;
      retryCurrentPuzzle();
      puzzlePool.warmAll(shared.difficulty);
      return;
    }
    clearBoardUrlParam();
    showToast(ui().shareInvalidToast);
  }

  void startNewPuzzle("normal");
}

export function awardMovePoints(
  prevState: number[][],
  r: number,
  c: number,
  mark: 1 | 2,
): void {
  const scoreKey = `${mark}:${r},${c}`;
  if (!state.puzzle || state.scoredCells.has(scoreKey)) return;
  // A mistaken x on a true Pekora cell can never be justified by any sound deduction rule
  if (mark === EXCLUDED && state.puzzle.solutionCols[r] === c) return;

  const runSeq = puzzleRunSeq;
  const flatRegions = state.puzzle.flatRegions;
  void logicClient.classifyMove(flatRegions, prevState, r, c, mark).then((lv) => {
    if (runSeq !== puzzleRunSeq || state.scoredCells.has(scoreKey)) return;
    const award = awardFromLevel(lv, mark, state.currentLang);
    if (award.points <= 0 || award.level < 1 || award.level > 5) return;

    state.scoredCells.add(scoreKey);
    state.puzzlePointsEarned += award.points;
    scores.record({ kind: "move", points: award.points, level: award.level, count: 1 });
    if (state.lastClearSummary) {
      state.lastClearSummary.total += award.points;
    }
    saveProgress();
    if (!state.isSweepingClear) {
      updateScorePill(true);
      if (state.lastClearSummary) {
        render();
      }
    }

    if (mark === PLACED || award.level >= 2) {
      showFloatingPoints(r, c, award.points, award.label, award.level);
    }
  });
}

export function retryCurrentPuzzle(): void {
  clearPendingTap();
  resetPointer();
  puzzleRunSeq += 1;
  logicClient.clearPendingClassifications();
  cancelAutoAssist();
  cancelClearSweep();
  resetClearShareButton();
  state.lives = MAX_LIVES;
  state.gameOver = false;
  state.isCleared = false;
  state.clearedAt = 0;
  state.lastMistakeCell = null;
  state.lastMove = null;
  invalidateBoardHelp();
  state.activeExplainStepIdx = 0;
  moveHistory.reset();
  state.scoredCells = new Set<string>();
  state.puzzlePointsEarned = 0;
  state.hintsUsedInPuzzle = 0;
  state.lastClearSummary = null;
  floatLayerEl.innerHTML = "";
  clearClearFx();
  undoBtnEl.disabled = true;
  redoBtnEl.disabled = true;
  state.wrongFlashGrid = Array.from({ length: SIZE }, () => Array<boolean>(SIZE).fill(false));
  state.stateGrid = Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(UNKNOWN));
  for (const row of state.cellEls) {
    for (const cell of row) {
      cell.classList.remove(
        "wrong-flash",
        "sweep-flash",
        "sweep-flash-wave",
        "sweep-flash-gold",
        "sweep-flash-xonly",
        "last-mistake",
        "revealed-pekora",
      );
    }
  }
  resetPuzzleTimer();
  updateScorePill(false);
  render();
}

export function togglePekoraAt(r: number, c: number): void {
  const wasPlaced = state.stateGrid[r]?.[c] === PLACED;
  interruptAutoAssist();
  if (!state.puzzle || state.isLoadingPuzzle || state.gameOver || state.isCleared) return;
  // The interrupted step already placed this Pekora; do not remove it again.
  if (!wasPlaced && state.stateGrid[r][c] === PLACED) return;
  ensurePuzzleTimerStarted();
  state.isSharedArrival = false;
  invalidateBoardHelp();

  if (state.stateGrid[r][c] === PLACED) {
    pushUndoSnapshot();
    state.stateGrid[r][c] = UNKNOWN;
    state.lastMove = null;
    render();
    return;
  }

  if (state.puzzle.solutionCols[r] === c) {
    const prevState = state.stateGrid.map((row) => row.slice());
    pushUndoSnapshot();
    state.stateGrid[r][c] = PLACED;
    state.lastMove = { r, c, mark: PLACED, prevState };
    state.popCellKey = `${r},${c}`;
    state.wrongFlashGrid[r][c] = false;
    if (checkCleared()) {
      awardMovePoints(prevState, r, c, 1);
      triggerPuzzleClear();
      return;
    }
    render();
    awardMovePoints(prevState, r, c, 1);
    startAutoAssist({ waveFrom: { r, c }, chain: true, holdMs: ASSIST_TIMING.manualPopMs, prev: { r, c } });
    return;
  } else {
    state.lives = Math.max(0, state.lives - 1);
    state.wrongFlashGrid[r][c] = true;
    const seq = puzzleRunSeq;
    setTimeout(() => {
      if (seq !== puzzleRunSeq) return;
      state.wrongFlashGrid[r][c] = false;
      render();
    }, 360);
    if (state.lives <= 0) {
      state.gameOver = true;
      pausePuzzleTimer();
      state.lastMistakeCell = { r, c };
      scores.record({ kind: "loss" });
      saveProgress();
    }
  }
  render();
}

export function toggleExcludeAt(r: number, c: number): void {
  const markBefore = state.stateGrid[r]?.[c];
  interruptAutoAssist();
  if (!state.puzzle || state.isLoadingPuzzle || state.gameOver || state.isCleared) return;
  if (state.stateGrid[r][c] === PLACED) return;
  // The interrupted step's Auto x already marked this cell; do not toggle it back.
  if (state.stateGrid[r][c] !== markBefore) return;
  ensurePuzzleTimerStarted();
  state.isSharedArrival = false;
  invalidateBoardHelp();
  const prevState = state.stateGrid.map((row) => row.slice());
  pushUndoSnapshot();
  const nextVal = state.stateGrid[r][c] === EXCLUDED ? UNKNOWN : EXCLUDED;
  state.stateGrid[r][c] = nextVal;
  if (nextVal === EXCLUDED) {
    state.lastMove = { r, c, mark: EXCLUDED, prevState };
  } else {
    state.lastMove = null;
  }
  if (checkCleared()) {
    if (nextVal === EXCLUDED) awardMovePoints(prevState, r, c, 2);
    triggerPuzzleClear();
    return;
  }
  render();
  if (nextVal === EXCLUDED) {
    awardMovePoints(prevState, r, c, 2);
    startAutoAssist({ chain: true, holdMs: ASSIST_TIMING.crossLeadMs });
  }
}

export function invalidateBoardHelp(): void {
  state.helpPanel = null;
  logicClient.clearHelpCache();
}

export function closeHelp(): void {
  state.helpPanel = null;
  render();
}

export function toggleHelp(kind: HelpPanel["kind"]): void {
  if (state.helpPanel?.kind === kind) closeHelp();
  else if (kind === "hint") void requestHint();
  else void requestExplainLastMove();
}

export async function requestHint(): Promise<void> {
  interruptAutoAssist();
  if (!state.puzzle || state.isLoadingPuzzle || state.gameOver || state.isCleared) return;
  const counted = state.helpPanel?.kind === "hint" && state.helpPanel.counted;
  const panel: HelpPanel = { kind: "hint", hint: null, pending: true, counted };
  state.helpPanel = panel;
  requestAnimationFrame(() => {
    if (state.helpPanel === panel && panel.pending) render();
  });
  const { regionGrid, flatRegions, solutionCols } = state.puzzle;
  const hint = await logicClient.findHint(regionGrid, flatRegions, state.stateGrid, solutionCols, state.hintLimit);
  if (state.helpPanel !== panel || state.gameOver || state.isCleared) return;
  if (hint && !counted) state.hintsUsedInPuzzle += 1;
  panel.hint = hint;
  panel.pending = false;
  panel.counted = counted || Boolean(hint);
  render();
}

export async function requestExplainLastMove(): Promise<void> {
  interruptAutoAssist();
  if (!state.puzzle || !state.lastMove || state.isLoadingPuzzle || state.gameOver || state.isCleared) return;
  const panel: HelpPanel = { kind: "explain", explanation: null };
  state.helpPanel = panel;
  requestAnimationFrame(() => {
    if (state.helpPanel === panel && !panel.explanation) render();
  });
  const { regionGrid, flatRegions, solutionCols } = state.puzzle;
  const exp = await logicClient.explainMove(regionGrid, flatRegions, solutionCols, state.lastMove);
  if (state.helpPanel !== panel || state.gameOver || state.isCleared) return;
  panel.explanation = exp;
  state.activeExplainStepIdx = Math.max(0, exp.steps.length - 1);
  render();
}

export function applyActiveHint(): void {
  const activeHint = state.helpPanel?.kind === "hint" ? state.helpPanel.hint : null;
  const activeExplanation = state.helpPanel?.kind === "explain" ? state.helpPanel.explanation : null;
  if (!activeHint && activeExplanation?.kind !== "mistakeX") return;
  interruptAutoAssist();
  if (state.gameOver || state.isCleared) return;
  ensurePuzzleTimerStarted();
  state.isSharedArrival = false;
  invalidateBoardHelp();
  if (activeExplanation && activeExplanation.kind === "mistakeX") {
    const { r, c } = activeExplanation.move;
    pushUndoSnapshot();
    state.stateGrid[r][c] = UNKNOWN;
    state.lastMove = null;
    if (checkCleared()) {
      triggerPuzzleClear();
      return;
    }
    render();
    return;
  }
  if (!activeHint) return;
  const { targets } = activeHint;
  pushUndoSnapshot();
  if (activeHint.kind === "mistakeX") {
    for (const [r, c] of targets) {
      state.stateGrid[r][c] = UNKNOWN;
    }
  } else if (activeHint.action.rule === "placeSingle") {
    const [r, c] = targets[0];
    state.scoredCells.add(`1:${r},${c}`);
    state.stateGrid[r][c] = PLACED;
    state.popCellKey = `${r},${c}`;
    if (checkCleared()) {
      triggerPuzzleClear();
      return;
    }
    state.lastMove = null;
    render();
    startAutoAssist({ waveFrom: { r, c }, chain: true, holdMs: ASSIST_TIMING.manualPopMs, prev: { r, c } });
    return;
  }
  const crossesApplied = activeHint.kind !== "mistakeX";
  if (crossesApplied) {
    for (const [r, c] of targets) {
      state.scoredCells.add(`2:${r},${c}`);
      state.stateGrid[r][c] = EXCLUDED;
    }
  }
  state.lastMove = null;
  if (checkCleared()) {
    triggerPuzzleClear();
    return;
  }
  render();
  if (crossesApplied) startAutoAssist({ chain: true, holdMs: ASSIST_TIMING.crossLeadMs });
}

function updateDifficultyTabs(): void {
  document.querySelectorAll<HTMLButtonElement>(".diff-tab").forEach((btn) => {
    const isActive = btn.dataset.diff === state.currentDifficulty;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
    btn.tabIndex = isActive ? 0 : -1;
  });
}
