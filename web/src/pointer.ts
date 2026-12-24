// Pointer, drag, double tap, and keyboard input on the board.
import {
  autoAssist,
  flushAutoAssistNow,
  interruptAutoAssist,
  isAutoAssistMenuOpen,
  setAutoAssistMenuOpen,
  startAutoAssist,
} from "./assistController.ts";
import { ASSIST_TIMING } from "./autoAssist.ts";
import {
  checkCleared,
  ensurePuzzleTimerStarted,
  pausePuzzleTimer,
  resumePuzzleTimer,
} from "./boardStatus.ts";
import { finishClearSweepNow, triggerPuzzleClear } from "./clearSequence.ts";
import {
  autoAssistBtnEl,
  boardCardEl,
  boardEl,
  clearActionsEl,
  clearNextBtnEl,
  clearShareBtnEl,
  explainLastBtnEl,
  hintBtnEl,
  hintLimitEl,
  redoBtnEl,
  undoBtnEl,
} from "./dom.ts";
import { cellsAlongDrag, type GridCell } from "./dragPath.ts";
import {
  applyActiveHint,
  awardMovePoints,
  closeHelp,
  invalidateBoardHelp,
  navigateHistory,
  pushUndoSnapshot,
  requestHint,
  startNewPuzzle,
  toggleExcludeAt,
  toggleHelp,
  togglePekoraAt,
} from "./game.ts";
import { EXCLUDED, PLACED, SIZE, UNKNOWN } from "./generator.ts";
import { requestNewPuzzleWithConfirm, requestRetryWithConfirm } from "./modals.ts";
import { HINT_LIMIT_KEY } from "./preferences.ts";
import { render } from "./render.ts";
import { saveSetting } from "./settings.ts";
import { shareCurrentPuzzle } from "./share.ts";
import { state } from "./state.ts";

let pressedAfterClear = false;
let dragTargetValue = EXCLUDED;
let dragMarkedAny = false;
let lastDragCell: GridCell | null = null;
const DOUBLE_TAP_MS = 300;
const draggedCells = new Set<string>();

export function clearPendingTap(): void {
  if (state.pendingTap) clearTimeout(state.pendingTap.timer);
  state.pendingTap = null;
}

export function commitPendingTap(): void {
  const target = state.pendingTap;
  clearPendingTap();
  if (target) toggleExcludeAt(target.r, target.c);
}

export function reserveDoubleTap(r: number, c: number, pressedAt: number): boolean {
  if (!state.pendingTap) return false;
  const elapsed = pressedAt - state.pendingTap.releasedAt;
  if (state.pendingTap.r === r && state.pendingTap.c === c && elapsed >= 0 && elapsed <= DOUBLE_TAP_MS) {
    clearTimeout(state.pendingTap.timer);
    return true;
  }
  commitPendingTap();
  return false;
}

function beginMarkDrag(r: number, c: number, targetVal: number): void {
  interruptAutoAssist();
  if (state.gameOver || state.isCleared) return;
  if (state.stateGrid[r][c] === PLACED) return;
  ensurePuzzleTimerStarted();
  state.isSharedArrival = false;
  invalidateBoardHelp();
  pushUndoSnapshot();
  state.isDraggingMark = true;
  dragMarkedAny = false;
  draggedCells.clear();
  dragTargetValue = targetVal;
  lastDragCell = { r, c };
  applyMarkDragCell(r, c);
}

function applyMarkDragCell(r: number, c: number): void {
  interruptAutoAssist();
  if (!state.isDraggingMark || state.gameOver || state.isCleared) return;
  if (state.stateGrid[r][c] === PLACED) return;
  const key = `${r},${c}`;
  if (draggedCells.has(key)) return;
  draggedCells.add(key);
  if (state.stateGrid[r][c] !== dragTargetValue) {
    invalidateBoardHelp();
    const prevState = state.stateGrid.map((row) => row.slice());
    state.stateGrid[r][c] = dragTargetValue;
    if (dragTargetValue === EXCLUDED) {
      state.lastMove = { r, c, mark: EXCLUDED, prevState };
      dragMarkedAny = true;
    } else {
      state.lastMove = null;
    }
    if (checkCleared()) {
      state.isDraggingMark = false;
      draggedCells.clear();
      if (dragTargetValue === EXCLUDED) awardMovePoints(prevState, r, c, 2);
      triggerPuzzleClear();
      return;
    }
    render();
    if (dragTargetValue === EXCLUDED) {
      awardMovePoints(prevState, r, c, 2);
    }
  }
}

function getCellFromPoint(clientX: number, clientY: number): { r: number; c: number } | null {
  const el = document.elementFromPoint(clientX, clientY);
  if (!el) return null;
  const cellEl = el.closest(".cell") as HTMLElement | null;
  if (!cellEl || cellEl.dataset.r === undefined || cellEl.dataset.c === undefined) return null;
  return { r: Number(cellEl.dataset.r), c: Number(cellEl.dataset.c) };
}

export function onCellKey(e: KeyboardEvent, r: number, c: number): void {
  if (e.ctrlKey || e.metaKey || e.altKey || state.isLoadingPuzzle) return;
  let row = r;
  let col = c;
  switch (e.key) {
    case "ArrowUp": row--; break;
    case "ArrowDown": row++; break;
    case "ArrowLeft": col--; break;
    case "ArrowRight": col++; break;
    case "Home": col = 0; break;
    case "End": col = SIZE - 1; break;
    case " ":
    case "Enter":
      e.preventDefault();
      if (e.repeat) return;
      if (autoAssist.isAutoPlacing) {
        clearPendingTap();
        interruptAutoAssist();
        return;
      }
      commitPendingTap();
      if (e.key === " ") toggleExcludeAt(r, c);
      else togglePekoraAt(r, c);
      return;
    default: return;
  }
  e.preventDefault();
  state.cellEls[row]?.[col]?.focus();
}

function updateMarkDrag(e: PointerEvent): void {
  const pointer = state.activePointer;
  if (!pointer || state.gameOver || state.isCleared || state.isLoadingPuzzle) return;
  const { r, c } = pointer;
  const dx = e.clientX - pointer.x;
  const dy = e.clientY - pointer.y;
  if (!pointer.moved && dx * dx + dy * dy > 64) {
    pointer.moved = true;
    commitPendingTap();
    if (state.stateGrid[r][c] !== PLACED) {
      beginMarkDrag(r, c, state.stateGrid[r][c] === EXCLUDED ? UNKNOWN : EXCLUDED);
    }
  }
  if (!state.isDraggingMark) return;
  const target = getCellFromPoint(e.clientX, e.clientY);
  if (target) {
    if (lastDragCell) {
      for (const cell of cellsAlongDrag(lastDragCell, target)) {
        applyMarkDragCell(cell.r, cell.c);
        if (!state.isDraggingMark) break;
      }
    } else {
      applyMarkDragCell(target.r, target.c);
    }
  }
  lastDragCell = state.isDraggingMark ? target : null;
}

// End the pointer interaction; a drag that added x marks may now force Auto Pekoras.
// The chain never starts mid-drag, so the player is not interrupted.
function finishMarkDragPointer(): void {
  const endedWithCrosses = state.isDraggingMark && dragTargetValue === EXCLUDED && dragMarkedAny;
  resetPointer();
  if (endedWithCrosses && !state.gameOver && !state.isCleared) {
    startAutoAssist({ chain: true, holdMs: ASSIST_TIMING.crossLeadMs });
  }
}

export function resetPointer(): void {
  if (state.activePointer?.doubleTap) commitPendingTap();
  state.activePointer = null;
  state.isDraggingMark = false;
  dragMarkedAny = false;
  lastDragCell = null;
  draggedCells.clear();
}

function finishPointerInteraction(e: PointerEvent): void {
  const pointer = state.activePointer;
  if (!pointer || e.pointerId !== pointer.id) return;
  const { r, c } = pointer;
  if (e.type === "lostpointercapture" && e.target !== state.cellEls[r][c]) return;
  if (e.type === "pointerup") updateMarkDrag(e);
  const target = e.type === "pointerup" && !pointer.moved
    ? getCellFromPoint(e.clientX, e.clientY)
    : null;
  const tapped = target?.r === r && target.c === c && !state.gameOver && !state.isCleared && !state.isLoadingPuzzle;
  const doubleTap = tapped && pointer.doubleTap && state.pendingTap !== null;
  if (doubleTap) clearPendingTap();
  finishMarkDragPointer();
  if (!tapped) return;
  if (doubleTap) {
    togglePekoraAt(r, c);
  } else {
    state.pendingTap = { r, c, releasedAt: e.timeStamp, timer: setTimeout(commitPendingTap, DOUBLE_TAP_MS) };
  }
}

export function initPointer(): void {
  boardCardEl.addEventListener("selectstart", (e) => {
    e.preventDefault();
    resetPointer();
  });

  boardEl.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    resetPointer();
  });

  document.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary) return;
    pressedAfterClear = state.isCleared;
    if (!boardEl.contains(e.target as Node)) {
      resetPointer();
      commitPendingTap();
    }
  }, true);

  document.addEventListener("pointermove", (e) => {
    const pointer = state.activePointer;
    if (!pointer || e.pointerId !== pointer.id || state.gameOver || state.isCleared) return;
    if (e.pointerType === "mouse" && !(e.buttons & 1)) {
      finishMarkDragPointer();
      return;
    }
    updateMarkDrag(e);
  });

  clearActionsEl.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
  });

  clearActionsEl.addEventListener("click", (e) => {
    e.stopPropagation();
  });

  clearShareBtnEl.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!state.isCleared || state.isSweepingClear || state.isLoadingPuzzle) return;
    if (performance.now() - state.clearedAt < 450) return;
    void shareCurrentPuzzle(true);
  });

  clearNextBtnEl.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!state.isCleared || state.isSweepingClear || state.isLoadingPuzzle) return;
    if (performance.now() - state.clearedAt < 450) return;
    void startNewPuzzle(state.currentDifficulty);
  });

  boardCardEl.addEventListener("click", (e) => {
    if (e.detail !== 0 && !pressedAfterClear) return;
    if ((e.target as HTMLElement | null)?.closest("#clearActions")) return;
    if (!state.isCleared || state.isLoadingPuzzle) return;
    if (state.isSweepingClear) {
      if (performance.now() - state.sweepStartedAt < 300) return;
      finishClearSweepNow();
      return;
    }
    if (performance.now() - state.clearedAt < 450) return;
    void startNewPuzzle(state.currentDifficulty);
  });

  document.addEventListener("pointerup", finishPointerInteraction, true);
  document.addEventListener("pointercancel", finishPointerInteraction, true);
  boardEl.addEventListener("lostpointercapture", finishPointerInteraction);
  window.addEventListener("blur", resetPointer);
  window.addEventListener("pagehide", resetPointer);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      resetPointer();
      commitPendingTap();
      flushAutoAssistNow();
      pausePuzzleTimer();
    } else {
      resumePuzzleTimer();
    }
  });
}

export function initShortcuts(): void {
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (isAutoAssistMenuOpen()) {
        setAutoAssistMenuOpen(false);
        autoAssistBtnEl.focus();
        return;
      }
      state.pendingConfirmAction = null;
      document.querySelectorAll(".modal-backdrop.open").forEach((el) => el.classList.remove("open"));
      return;
    }
    if (e.defaultPrevented || e.isComposing || e.altKey || e.repeat) return;
    const target = e.target instanceof HTMLElement ? e.target : null;
    if (target?.isContentEditable || target?.closest("input, select, textarea")) return;
    if (document.querySelector(".modal-backdrop.open")) return;
    const key = e.key.toLowerCase();
    const historyKey = key === "z" || key === "y";
    if (e.ctrlKey || e.metaKey) {
      // Do not override the browser's shortcuts outside the board and history controls.
      if (!historyKey || !target ||
        (!boardEl.contains(target) && target !== undoBtnEl && target !== redoBtnEl)) return;
    }
    if (historyKey) {
      e.preventDefault();
      navigateHistory(key === "y" || e.shiftKey ? "redo" : "undo");
    }
    if (key === "h") toggleHelp("hint");
    if (key === "e") toggleHelp("explain");
  });

  document.getElementById("retryBtn")!.onclick = () => requestRetryWithConfirm();
  undoBtnEl.onclick = () => navigateHistory("undo");
  redoBtnEl.onclick = () => navigateHistory("redo");
  hintLimitEl.value = String(state.hintLimit);

  hintLimitEl.onchange = () => {
    state.hintLimit = Number(hintLimitEl.value);
    saveSetting(HINT_LIMIT_KEY, hintLimitEl.value);
    void requestHint();
  };

  hintBtnEl.onclick = () => toggleHelp("hint");
  explainLastBtnEl.onclick = () => toggleHelp("explain");
  document.getElementById("hintApplyBtn")!.onclick = () => applyActiveHint();
  document.getElementById("hintCloseBtn")!.onclick = closeHelp;
  document.getElementById("newPuzzleBtn")!.onclick = () => requestNewPuzzleWithConfirm(state.currentDifficulty);
}
