import {
  SIZE,
  REGION_META,
  UNKNOWN,
  PLACED,
  EXCLUDED,
  DIFFICULTY_CONFIG,
  generateVerifiedPuzzle,
  findHumanHint,
  describeActionJa,
} from "./engine.js";
import { createPekoraSvg, createCarrotSvg, createClearStampSvg } from "./icons.js";

const MAX_LIVES = 3;
const DOUBLE_TAP_MS = 230;

let currentDifficulty = "normal";
let puzzle = null;
let stateGrid = [];
let wrongFlashGrid = [];
let lives = MAX_LIVES;
let gameOver = false;
let isCleared = false;
let lastMistakeCell = null;
let activeHint = null;
let undoStack = [];

let pointerDownPos = null;
let pointerDownCell = null;
let hasMovedBeyondTap = false;
let isDraggingMark = false;
let dragTargetValue = EXCLUDED;
let draggedCells = new Set();

let pendingTapTimer = null;
let pendingTapCell = null;
let lastTapTime = 0;
let lastTapCellKey = "";

const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status");
const countDisplayEl = document.getElementById("pekoraCountDisplay");
const livesListEl = document.getElementById("livesList");
const proofBadgeEl = document.getElementById("proofBadge");
const clearOverlayEl = document.getElementById("clearStampOverlay");
const clearStampBadgeEl = document.getElementById("clearStampBadge");
const hintCardEl = document.getElementById("hintCard");
const hintTextEl = document.getElementById("hintText");
const undoBtnEl = document.getElementById("undoBtn");

function initStaticIcons() {
  const pillIcon = document.getElementById("pillPekoraIcon");
  pillIcon.innerHTML = "";
  pillIcon.appendChild(createPekoraSvg("pekora-icon"));

  livesListEl.innerHTML = "";
  for (let i = 0; i < MAX_LIVES; i++) {
    const icon = createCarrotSvg("carrot-icon");
    icon.dataset.life = String(i);
    livesListEl.appendChild(icon);
  }

  clearStampBadgeEl.innerHTML = createClearStampSvg();
}

function clearPendingTap() {
  if (pendingTapTimer !== null) {
    clearTimeout(pendingTapTimer);
    pendingTapTimer = null;
  }
  pendingTapCell = null;
}

function pushUndoSnapshot() {
  undoStack.push(stateGrid.map((row) => row.slice()));
  if (undoStack.length > 100) undoStack.shift();
  undoBtnEl.disabled = undoStack.length === 0;
}

function undoLastMove() {
  if (gameOver || isCleared || undoStack.length === 0) return;
  stateGrid = undoStack.pop();
  activeHint = null;
  undoBtnEl.disabled = undoStack.length === 0;
  render();
}

function createXOverlay() {
  const layer = document.createElement("span");
  layer.className = "x-layer";
  layer.innerHTML = `
    <svg class="x-svg" viewBox="0 0 24 24" aria-hidden="true">
      <line x1="4.5" y1="4.5" x2="19.5" y2="19.5" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round" />
      <line x1="19.5" y1="4.5" x2="4.5" y2="19.5" stroke="#ffffff" stroke-width="4.2" stroke-linecap="round" />
    </svg>
  `;
  return layer;
}

function countPlaced() {
  let cnt = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (stateGrid[r][c] === PLACED) cnt++;
    }
  }
  return cnt;
}

function checkCleared() {
  for (let r = 0; r < SIZE; r++) {
    if (stateGrid[r][puzzle.solutionCols[r]] !== PLACED) return false;
  }
  return countPlaced() === SIZE;
}

function startNewPuzzle(diff = currentDifficulty) {
  currentDifficulty = diff;
  updateDifficultyTabs();
  clearPendingTap();
  activeHint = null;
  puzzle = generateVerifiedPuzzle(currentDifficulty);
  retryCurrentPuzzle();
  proofBadgeEl.textContent = `Lean 4 検証済み・最大 Lv${puzzle.maxLevelUsed}・${puzzle.trace.length}手証明`;
}

function retryCurrentPuzzle() {
  clearPendingTap();
  lastTapTime = 0;
  lastTapCellKey = "";
  lives = MAX_LIVES;
  gameOver = false;
  isCleared = false;
  lastMistakeCell = null;
  activeHint = null;
  undoStack = [];
  undoBtnEl.disabled = true;
  wrongFlashGrid = Array.from({ length: SIZE }, () => Array(SIZE).fill(false));
  stateGrid = Array.from({ length: SIZE }, () => Array(SIZE).fill(UNKNOWN));
  render();
}

function togglePekoraAt(r, c) {
  if (gameOver || isCleared) return;
  activeHint = null;

  if (stateGrid[r][c] === PLACED) {
    pushUndoSnapshot();
    stateGrid[r][c] = UNKNOWN;
    render();
    return;
  }

  if (puzzle.solutionCols[r] === c) {
    pushUndoSnapshot();
    stateGrid[r][c] = PLACED;
    wrongFlashGrid[r][c] = false;
    if (checkCleared()) {
      isCleared = true;
    }
  } else {
    lives = Math.max(0, lives - 1);
    wrongFlashGrid[r][c] = true;
    setTimeout(() => {
      wrongFlashGrid[r][c] = false;
      render();
    }, 360);
    if (lives <= 0) {
      gameOver = true;
      lastMistakeCell = { r, c };
    }
  }
  render();
}

function toggleExcludeAt(r, c) {
  if (gameOver || isCleared) return;
  if (stateGrid[r][c] === PLACED) return;
  activeHint = null;
  pushUndoSnapshot();
  stateGrid[r][c] = stateGrid[r][c] === EXCLUDED ? UNKNOWN : EXCLUDED;
  render();
}

function handleTapCandidate(r, c) {
  const now = performance.now();
  const key = `${r},${c}`;

  if (
    pendingTapTimer !== null &&
    pendingTapCell &&
    lastTapCellKey === key &&
    now - lastTapTime <= DOUBLE_TAP_MS
  ) {
    clearPendingTap();
    lastTapTime = 0;
    lastTapCellKey = "";
    togglePekoraAt(r, c);
    return;
  }

  clearPendingTap();
  lastTapTime = now;
  lastTapCellKey = key;
  pendingTapCell = { r, c };

  pendingTapTimer = setTimeout(() => {
    const target = pendingTapCell;
    clearPendingTap();
    if (target) {
      toggleExcludeAt(target.r, target.c);
    }
  }, DOUBLE_TAP_MS);
}

function beginMarkDrag(r, c, targetVal) {
  if (gameOver || isCleared) return;
  if (stateGrid[r][c] === PLACED) return;
  activeHint = null;
  pushUndoSnapshot();
  isDraggingMark = true;
  draggedCells.clear();
  dragTargetValue = targetVal;
  applyMarkDragCell(r, c);
}

function applyMarkDragCell(r, c) {
  if (!isDraggingMark || gameOver || isCleared) return;
  if (stateGrid[r][c] === PLACED) return;
  const key = `${r},${c}`;
  if (draggedCells.has(key)) return;
  draggedCells.add(key);
  if (stateGrid[r][c] !== dragTargetValue) {
    stateGrid[r][c] = dragTargetValue;
    render();
  }
}

function getCellFromPoint(clientX, clientY) {
  const el = document.elementFromPoint(clientX, clientY);
  if (!el) return null;
  const cellEl = el.closest ? el.closest(".cell") : null;
  if (!cellEl || cellEl.dataset.r === undefined) return null;
  return { r: Number(cellEl.dataset.r), c: Number(cellEl.dataset.c) };
}

function requestHint() {
  if (gameOver || isCleared) return;
  const hint = findHumanHint(puzzle.regionGrid, stateGrid, puzzle.solutionCols);
  if (!hint) return;
  activeHint = hint;
  render();
}

function applyActiveHint() {
  if (!activeHint || gameOver || isCleared) return;
  const [r, c] = activeHint.target;
  pushUndoSnapshot();
  if (activeHint.kind === "mistakeX") {
    stateGrid[r][c] = UNKNOWN;
  } else if (activeHint.action.rule === "placeSingle") {
    stateGrid[r][c] = PLACED;
    if (checkCleared()) isCleared = true;
  } else {
    stateGrid[r][c] = EXCLUDED;
  }
  activeHint = null;
  render();
}

function updateDifficultyTabs() {
  document.querySelectorAll(".diff-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.diff === currentDifficulty);
  });
}

function openProofModal() {
  const summaryEl = document.getElementById("proofSummary");
  const listEl = document.getElementById("proofList");
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const act of puzzle.trace) counts[act.level]++;
  summaryEl.textContent =
    `難易度: ${DIFFICULTY_CONFIG[currentDifficulty].label} / 最大 Lv${puzzle.maxLevelUsed} / 全 ${puzzle.trace.length} ステップ（Lv1:${counts[1]}, Lv2:${counts[2]}, Lv3:${counts[3]}, Lv4:${counts[4]}）— 仮定法ゼロで唯一解を証明済み`;

  listEl.innerHTML = "";
  for (const act of puzzle.trace) {
    const li = document.createElement("li");
    li.textContent = describeActionJa(act);
    listEl.appendChild(li);
  }
  document.getElementById("proofModal").classList.add("open");
}

function render() {
  const hintGroupSet = new Set();
  let hintTargetKey = null;
  if (activeHint) {
    for (const [hr, hc] of activeHint.highlightCells) {
      hintGroupSet.add(`${hr},${hc}`);
    }
    hintTargetKey = `${activeHint.target[0]},${activeHint.target[1]}`;
  }

  boardEl.innerHTML = "";
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const cell = document.createElement("div");
      const reg = puzzle.regionGrid[r][c];
      cell.className = "cell";
      if (gameOver || isCleared) cell.classList.add("ended-cell");
      cell.dataset.r = String(r);
      cell.dataset.c = String(c);
      cell.style.backgroundColor = REGION_META[reg]?.color || "#e0e0e0";

      if (r > 0 && puzzle.regionGrid[r - 1][c] !== reg) {
        cell.classList.add("border-top-region");
      }
      if (c > 0 && puzzle.regionGrid[r][c - 1] !== reg) {
        cell.classList.add("border-left-region");
      }

      if (wrongFlashGrid[r][c]) cell.classList.add("wrong-flash");
      if (gameOver && lastMistakeCell && lastMistakeCell.r === r && lastMistakeCell.c === c) {
        cell.classList.add("last-mistake");
      }

      const key = `${r},${c}`;
      if (hintGroupSet.has(key)) cell.classList.add("hint-group");
      if (hintTargetKey === key) cell.classList.add("hint-target");

      const val = stateGrid[r][c];
      const isRevealed = gameOver && puzzle.solutionCols[r] === c && val !== PLACED;

      if (val === PLACED) {
        cell.appendChild(createPekoraSvg("pekora-icon"));
      } else if (isRevealed) {
        cell.classList.add("revealed-pekora");
        cell.appendChild(createPekoraSvg("pekora-icon"));
      } else if (val === EXCLUDED) {
        cell.classList.add("mark-x");
        cell.appendChild(createXOverlay());
      }

      cell.addEventListener("pointerdown", (e) => {
        if (gameOver || isCleared) return;
        if (e.button === 2) return;
        if (e.cancelable) e.preventDefault();
        pointerDownPos = { x: e.clientX, y: e.clientY };
        pointerDownCell = { r, c };
        hasMovedBeyondTap = false;
        isDraggingMark = false;
      });

      cell.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        if (gameOver || isCleared) return;
        clearPendingTap();
        togglePekoraAt(r, c);
      });

      boardEl.appendChild(cell);
    }
  }

  const remaining = Math.max(0, SIZE - countPlaced());
  countDisplayEl.textContent = `${remaining}人`;

  livesListEl.querySelectorAll(".carrot-icon").forEach((el, idx) => {
    el.classList.toggle("lost", idx >= lives);
  });

  clearOverlayEl.classList.toggle("active", isCleared);

  if (activeHint) {
    hintTextEl.textContent = activeHint.message;
    hintCardEl.classList.add("open");
  } else {
    hintCardEl.classList.remove("open");
  }

  statusEl.className = "message-banner";
  statusEl.innerHTML = "";
  if (isCleared) {
    statusEl.classList.add("clear");
    const msg = document.createElement("span");
    msg.textContent = "🎉 クリア！8人すべてのぺこらを論理で発見しました！";
    const btn = document.createElement("button");
    btn.className = "next-stage-btn";
    btn.textContent = "次の問題へ";
    btn.onclick = () => startNewPuzzle(currentDifficulty);
    statusEl.appendChild(msg);
    statusEl.appendChild(btn);
  } else if (gameOver) {
    statusEl.classList.add("gameover");
    const msg = document.createElement("span");
    msg.textContent = "🥕 ゲームオーバー（点線枠が隠れていたぺこらです）";
    const btn = document.createElement("button");
    btn.className = "next-stage-btn";
    btn.textContent = "新しい盤面へ";
    btn.onclick = () => startNewPuzzle(currentDifficulty);
    statusEl.appendChild(msg);
    statusEl.appendChild(btn);
  } else {
    statusEl.textContent = "ダブルタップ（右クリック）でぺこら配置、タップかなぞって × 除外";
  }
}

document.addEventListener("pointermove", (e) => {
  if (!pointerDownPos || !pointerDownCell || gameOver || isCleared) return;
  const dx = e.clientX - pointerDownPos.x;
  const dy = e.clientY - pointerDownPos.y;
  if (!hasMovedBeyondTap && dx * dx + dy * dy > 64) {
    hasMovedBeyondTap = true;
    clearPendingTap();
    if (stateGrid[pointerDownCell.r][pointerDownCell.c] !== PLACED) {
      const targetVal = stateGrid[pointerDownCell.r][pointerDownCell.c] === EXCLUDED ? UNKNOWN : EXCLUDED;
      beginMarkDrag(pointerDownCell.r, pointerDownCell.c, targetVal);
    }
  }
  if (isDraggingMark) {
    const target = getCellFromPoint(e.clientX, e.clientY);
    if (target) applyMarkDragCell(target.r, target.c);
  }
});

function finishPointerInteraction() {
  if (!pointerDownCell) return;
  const cell = pointerDownCell;
  const wasDragging = isDraggingMark;
  const moved = hasMovedBeyondTap;

  pointerDownPos = null;
  pointerDownCell = null;
  isDraggingMark = false;
  hasMovedBeyondTap = false;
  draggedCells.clear();

  if (!wasDragging && !moved && !gameOver && !isCleared) {
    handleTapCandidate(cell.r, cell.c);
  }
}

document.addEventListener("pointerup", finishPointerInteraction);
document.addEventListener("pointercancel", finishPointerInteraction);

document.addEventListener("keydown", (e) => {
  if (e.key === "h" || e.key === "H") requestHint();
  if (e.key === "z" || e.key === "Z") undoLastMove();
});

// UI controls
document.getElementById("retryBtn").onclick = () => retryCurrentPuzzle();
document.getElementById("undoBtn").onclick = () => undoLastMove();
document.getElementById("hintBtn").onclick = () => requestHint();
document.getElementById("hintApplyBtn").onclick = () => applyActiveHint();
document.getElementById("hintCloseBtn").onclick = () => {
  activeHint = null;
  render();
};
document.getElementById("newPuzzleBtn").onclick = () => startNewPuzzle(currentDifficulty);
document.getElementById("proofLogBtn").onclick = () => openProofModal();

document.querySelectorAll(".diff-tab").forEach((btn) => {
  btn.onclick = () => startNewPuzzle(btn.dataset.diff);
});

const tutorialModal = document.getElementById("tutorialModal");
const menuModal = document.getElementById("menuModal");
const proofModal = document.getElementById("proofModal");

document.getElementById("helpBtn").onclick = () => tutorialModal.classList.add("open");
document.getElementById("menuBtn").onclick = () => menuModal.classList.add("open");
document.getElementById("menuCloseBtn").onclick = () => menuModal.classList.remove("open");
document.getElementById("menuNewBtn").onclick = () => {
  menuModal.classList.remove("open");
  startNewPuzzle(currentDifficulty);
};
document.getElementById("menuRetryBtn").onclick = () => {
  menuModal.classList.remove("open");
  retryCurrentPuzzle();
};
document.getElementById("menuProofBtn").onclick = () => {
  menuModal.classList.remove("open");
  openProofModal();
};
document.getElementById("menuTutorialBtn").onclick = () => {
  menuModal.classList.remove("open");
  tutorialModal.classList.add("open");
};
document.getElementById("closeTutorialBtn").onclick = () => tutorialModal.classList.remove("open");
document.getElementById("proofCloseBtn").onclick = () => proofModal.classList.remove("open");

for (const modal of [tutorialModal, menuModal, proofModal]) {
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.classList.remove("open");
  });
}

// Expose state inspection hook for automated UX testing
window.__pekopuzzle = {
  getPuzzle: () => puzzle,
  getState: () => ({
    difficulty: currentDifficulty,
    lives,
    gameOver,
    isCleared,
    placedCount: countPlaced(),
    hasHint: Boolean(activeHint),
  }),
  startNewPuzzle,
  requestHint,
  applyActiveHint,
};

initStaticIcons();
startNewPuzzle("normal");
