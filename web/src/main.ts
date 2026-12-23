import "./styles.css";
import { createRegionBordersSvg, renderCellMark } from "./boardView.ts";
import {
  SIZE,
  getRegionMeta,
  setActiveColorTheme,
  UNKNOWN,
  PLACED,
  EXCLUDED,
  DIFFICULTY_CONFIG,
  awardFromLevel,
  computeClearBonus,
  UNMARKED_CLEAR_CELL_POINTS,
  getRankInfo,
  type ColorTheme,
  type Difficulty,
  type VerifiedPuzzle,
  type HumanHint,
  type LastPlayerMove,
  type MoveExplanation,
  type ClearStyle,
} from "./generator.ts";
import { ProgressStore, PROGRESS_KEY, BACKUP_KEY } from "./progress.ts";
import { PuzzlePool } from "./puzzlePool.ts";
import { MoveHistory } from "./moveHistory.ts";
import { cellsAlongDrag, type GridCell } from "./dragPath.ts";
import { LogicWorkerClient } from "./logicClient.ts";
import { encodeBoardCode } from "./shareCode.ts";
import { PEKORA_ICON_URLS, createPekoraSvg, createCarrotSvg, createClearStampSvg } from "./icons.ts";
import { describeHint, describeAction, describeMoveExplanation } from "./hints.ts";
import {
  ASSIST_TIMING,
  AutoAssistSequencer,
  relayControlPoint,
  findBasicAutoPlaceStep,
  groupCellsOf,
  type AssistCoord,
  type AutoAssistStart,
  type AutoExcludeWave,
  type AutoPlaceStep,
} from "./autoAssist.ts";
import {
  detectInitialLang,
  LANG_STORAGE_NAME,
  getCoordHeaders,
  UI_STRINGS,
  type Lang,
} from "./i18n.ts";

const MAX_LIVES = 3;
const DOUBLE_TAP_MS = 300;
const PATTERN_MODE_KEY = "lean-pekopuzzle-pattern-v1";
const COLOR_THEME_KEY = "lean-pekopuzzle-theme-v1";
const AUTO_EXCLUDE_KEY = "pekopuzzle.autoExclude.v1";
const AUTO_PLACE_KEY = "pekopuzzle.autoPlace.v1";
const HINT_LIMIT_KEY = "pekopuzzle.hintLimit.v1";

let currentDifficulty: Difficulty = "normal";
let puzzle: VerifiedPuzzle | null = null;
let renderedPuzzleRef: VerifiedPuzzle | null = null;
let renderedThemeRef: ColorTheme | null = null;
let cellEls: HTMLDivElement[][] = [];
let borderSvgEl: SVGSVGElement | null = null;
const puzzlePool = new PuzzlePool();
const logicClient = new LogicWorkerClient();
let loadSeq = 0;
let puzzleRunSeq = 0;
let isLoadingPuzzle = false;
let isSharedArrival = false;
let logicGuideReturnTarget: "stats" | "tutorial" = "stats";
let shareToastTimer: ReturnType<typeof setTimeout> | null = null;
let clearShareResetTimer: ReturnType<typeof setTimeout> | null = null;
let pendingConfirmAction: (() => void) | null = null;
let stateGrid: number[][] = [];
let wrongFlashGrid: boolean[][] = [];
let lives = MAX_LIVES;
let gameOver = false;
let isCleared = false;
let isSweepingClear = false;
let sweepStartedAt = 0;
let clearSweepTimer: ReturnType<typeof setTimeout> | null = null;
let clearSweepSeq = 0;
let clearedAt = 0;
let renderedStampStyle: ClearStyle = "normal";
let clearFxTimer: ReturnType<typeof setTimeout> | null = null;
let puzzleActiveMs = 0;
let puzzleTimerStartedAt: number | null = null;
let puzzleTimerHasStarted = false;
let colorTheme: ColorTheme = loadColorTheme();
let patternMode = loadPatternMode();
let autoExcludeOnPlace = loadAutoExclude();
let autoPlaceOnBasic = loadAutoPlace();
let autoAssistFrame: number | null = null;
let autoAssistScoreDirty = false;
let chainRelay: {
  group: SVGGElement;
  spark: SVGGElement;
  ribbonGlow: SVGPathElement;
  ribbonCore: SVGPathElement;
  motes: SVGCircleElement[];
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  start: number;
  durationMs: number;
} | null = null;
let currentLang: Lang = detectInitialLang();
let lastMistakeCell: { r: number; c: number } | null = null;
let lastMove: LastPlayerMove | null = null;
let hintLimit = loadHintLimit();
type HelpPanel =
  | { kind: "hint"; hint: HumanHint | null; pending: boolean; counted: boolean }
  | { kind: "explain"; explanation: MoveExplanation | null };
let helpPanel: HelpPanel | null = null;
let activeExplainStepIdx = 0;
const moveHistory = new MoveHistory<{ grid: number[][]; lastMove: LastPlayerMove | null }>();
let popCellKey: string | null = null;
const scores = new ProgressStore(() => localStorage);
let settingError = false;
let scoredCells = new Set<string>();
let puzzlePointsEarned = 0;
let hintsUsedInPuzzle = 0;
let lastClearSummary: {
  total: number;
  sweepPoints: number;
  difficulty: Difficulty;
  lives: number;
  hintsUsed: number;
  elapsedMs: number;
  clearStyle: ClearStyle;
} | null = null;

let activePointer: {
  id: number;
  x: number;
  y: number;
  r: number;
  c: number;
  moved: boolean;
  doubleTap: boolean;
} | null = null;
let pressedAfterClear = false;
let isDraggingMark = false;
let dragTargetValue = EXCLUDED;
let dragMarkedAny = false;
let lastDragCell: GridCell | null = null;
const draggedCells = new Set<string>();

let pendingTap: {
  r: number;
  c: number;
  releasedAt: number;
  timer: ReturnType<typeof setTimeout>;
} | null = null;

const boardCardEl = document.querySelector(".board-card") as HTMLElement;
const boardEl = document.getElementById("board") as HTMLDivElement;
const statusEl = document.getElementById("status") as HTMLDivElement;
const countDisplayEl = document.getElementById("pekoraCountDisplay") as HTMLSpanElement;
const livesListEl = document.getElementById("livesList") as HTMLSpanElement;
const clearOverlayEl = document.getElementById("clearStampOverlay") as HTMLDivElement;
const clearStampBadgeEl = document.getElementById("clearStampBadge") as HTMLDivElement;
const clearStyleChipEl = document.getElementById("clearStyleChip") as HTMLDivElement;
const clearTimeValueEl = document.getElementById("clearTimeValue") as HTMLSpanElement;
const clearActionsEl = document.getElementById("clearActions") as HTMLDivElement;
const clearShareBtnEl = document.getElementById("clearShareBtn") as HTMLButtonElement;
const clearShareIconEl = document.getElementById("clearShareIcon") as unknown as SVGSVGElement;
const clearShareBtnLabelEl = document.getElementById("clearShareBtnLabel") as HTMLSpanElement;
const clearNextBtnEl = document.getElementById("clearNextBtn") as HTMLButtonElement;
const sharedChipEl = document.getElementById("sharedChip") as HTMLDivElement;
const toastEl = document.getElementById("toast") as HTMLDivElement;
const hintCardEl = document.getElementById("hintCard") as HTMLDivElement;
const hintLimitEl = document.getElementById("hintLimit") as HTMLSelectElement;
const hintTextEl = document.getElementById("hintText") as HTMLParagraphElement;
const hintPillEl = document.getElementById("hintPill") as HTMLSpanElement;
const hintLegendEl = document.getElementById("hintLegend") as HTMLSpanElement;
const hintChainListEl = document.getElementById("hintChainList") as HTMLOListElement;
const hintApplyBtnEl = document.getElementById("hintApplyBtn") as HTMLButtonElement;
const hintBtnEl = document.getElementById("hintBtn") as HTMLButtonElement;
const explainLastBtnEl = document.getElementById("explainLastBtn") as HTMLButtonElement;
const undoBtnEl = document.getElementById("undoBtn") as HTMLButtonElement;
const redoBtnEl = document.getElementById("redoBtn") as HTMLButtonElement;
const scorePillBtnEl = document.getElementById("scorePillBtn") as HTMLButtonElement;
const scoreDisplayEl = document.getElementById("scoreDisplay") as HTMLSpanElement;
const floatLayerEl = document.getElementById("floatLayer") as HTMLDivElement;
const clearFxLayerEl = document.getElementById("clearFxLayer") as HTMLDivElement;
const autoExcludeToggleEl = document.getElementById("autoExcludeToggle") as HTMLInputElement;
const autoPlaceToggleEl = document.getElementById("autoPlaceToggle") as HTMLInputElement;
const autoAssistEl = document.getElementById("autoAssist") as HTMLDivElement;
const autoAssistBtnEl = document.getElementById("autoAssistBtn") as HTMLButtonElement;
const autoAssistMenuEl = document.getElementById("autoAssistMenu") as HTMLDivElement;
const autoAssistSummaryEl = document.getElementById("autoAssistSummary") as HTMLSpanElement;
const chainLayerEl = document.getElementById("chainLayer") as unknown as SVGSVGElement;
const loadingOverlayEl = document.getElementById("loadingOverlay") as HTMLDivElement;

function initStaticIcons(): void {
  // Preload SVG icons so first placement and clear stamp render without decode delay
  for (const src of PEKORA_ICON_URLS) {
    const img = new Image();
    img.src = src;
  }

  const pillIcon = document.getElementById("pillPekoraIcon") as HTMLSpanElement;
  pillIcon.innerHTML = "";
  pillIcon.appendChild(createPekoraSvg("pekora-icon"));
  for (const id of ["tutorialIcon", "aboutIcon"]) {
    document.getElementById(id)?.appendChild(createPekoraSvg("pekora-icon", "normal"));
  }
  document.getElementById("statsIcon")?.appendChild(createPekoraSvg("pekora-icon", "clear"));

  livesListEl.innerHTML = "";
  for (let i = 0; i < MAX_LIVES; i++) {
    const icon = createCarrotSvg("carrot-icon");
    icon.dataset.life = String(i);
    livesListEl.appendChild(icon);
  }

  clearStampBadgeEl.innerHTML = createClearStampSvg();
}

function clearPendingTap(): void {
  if (pendingTap) clearTimeout(pendingTap.timer);
  pendingTap = null;
}

function captureBoard() {
  return { grid: stateGrid.map((row) => row.slice()), lastMove };
}

function pushUndoSnapshot(): void {
  moveHistory.record(captureBoard());
}

function navigateHistory(direction: "undo" | "redo"): void {
  if (!puzzle || isLoadingPuzzle || gameOver || isCleared) return;
  resetPointer();
  commitPendingTap();
  if (gameOver || isCleared || !(direction === "undo" ? moveHistory.canUndo : moveHistory.canRedo)) return;
  cancelAutoAssist();
  const snapshot = moveHistory[direction](captureBoard());
  if (!snapshot) return;
  stateGrid = snapshot.grid;
  lastMove = snapshot.lastMove;
  invalidateBoardHelp();
  const active = document.activeElement;
  render();
  // Keep keyboard focus in the controls if the action exhausted one stack.
  if (active === undoBtnEl && undoBtnEl.disabled) redoBtnEl.focus({ preventScroll: true });
  if (active === redoBtnEl && redoBtnEl.disabled) undoBtnEl.focus({ preventScroll: true });
}

function loadColorTheme(): ColorTheme {
  try {
    return localStorage.getItem(COLOR_THEME_KEY) === "cud" ? "cud" : "pastel";
  } catch {
    return "pastel";
  }
}

function ui() {
  return UI_STRINGS[currentLang];
}

function difficultyLabel(diff: Difficulty): string {
  return ui().difficultyLabels[diff];
}

function themeLabel(theme: ColorTheme): string {
  return ui().themeLabels[theme];
}

function applyLanguageUI(): void {
  const s = ui();
  document.documentElement.lang = currentLang;
  document.title = s.pageTitle;

  const setText = (id: string, text: string) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  const setHtml = (id: string, html: string) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  };
  const setAttr = (id: string, attr: string, val: string) => {
    const el = document.getElementById(id);
    if (el) el.setAttribute(attr, val);
  };

  setText("headerTitle", s.headerTitle);
  setAttr("retryBtn", "title", s.retryTitle);
  setAttr("retryBtn", "aria-label", s.retryTitle);
  setAttr("undoBtn", "title", s.undoTitle);
  setAttr("undoBtn", "aria-label", s.undoTitle);
  setAttr("redoBtn", "title", s.redoTitle);
  setAttr("redoBtn", "aria-label", s.redoTitle);
  setAttr("helpBtn", "title", s.helpTitle);
  setAttr("helpBtn", "aria-label", s.helpTitle);
  setAttr("menuBtn", "title", s.menuTitle);
  setAttr("menuBtn", "aria-label", s.menuTitle);
  setAttr("remainingPill", "aria-label", s.remainingAria);
  setText("statusLabelPrefix", s.statusLabelPrefix);
  setAttr("livesPill", "aria-label", s.livesAria);
  setAttr("scorePillBtn", "title", s.scoreTitle);
  setAttr("scorePillBtn", "aria-label", s.scoreAria);
  document.querySelector(".difficulty-tabs")?.setAttribute("aria-label", s.diffAria);
  document.querySelectorAll<HTMLButtonElement>(".diff-tab").forEach((btn) => {
    const d = btn.dataset.diff as Difficulty | undefined;
    if (d && DIFFICULTY_CONFIG[d]) btn.textContent = difficultyLabel(d);
  });

  // Update board coordinates (Shogi files/ranks for ja; A..I / 1..9 for en)
  const coords = getCoordHeaders(currentLang);
  const colSpans = document.querySelectorAll(".coord-cols span");
  colSpans.forEach((sp, i) => {
    if (coords.cols[i] !== undefined) sp.textContent = coords.cols[i];
  });
  const rowSpans = document.querySelectorAll(".coord-rows span");
  rowSpans.forEach((sp, i) => {
    if (coords.rows[i] !== undefined) sp.textContent = coords.rows[i];
  });

  setAttr("board", "aria-label", s.boardAria);
  setText("clearNextBtnLabel", s.nextPuzzleBtn);
  setText(
    "clearShareBtnLabel",
    clearShareBtnEl.classList.contains("copied") ? s.clearShareCopiedBtn : s.clearShareBtn,
  );
  setText("loadingText", s.loadingBoard);
  setAttr("rulesStrip", "aria-label", s.rulesAria);
  setText("ruleColor", s.ruleColor);
  setText("ruleLine", s.ruleLine);
  setText("ruleNoTouch", s.ruleNoTouch);
  setText("hintBtnLabel", s.hintBtn);
  setText("hintLimitLabel", s.hintLimit);
  setText("explainLastBtnLabel", s.explainLastBtn);
  setAttr("explainLastBtn", "title", s.explainLastTitle);
  setAttr("explainLastBtn", "aria-label", s.explainLastTitle);
  setText("newPuzzleBtnLabel", s.newPuzzleBtn);
  setText("hintCloseBtn", s.hintCloseBtn);
  setText("aboutBtn", s.footerAbout);
  setText("footerBlogLink", s.footerBlog);
  setAttr("footerBlogLink", "href", s.blogUrl);
  setText("footerSitesLink", s.footerSites);
  setText("footerGithubLabel", s.footerGithub);
  setText("langToggleBtn", s.footerLangToggle);

  // Tutorial modal
  setText("tutorialTitle", s.tutorialTitle);
  const tutorialList = document.getElementById("tutorialList");
  if (tutorialList) {
    tutorialList.innerHTML = s.tutorialItems
      .map(
        (item) =>
          `<li><span class="howto-mark ${item.cls}">${item.mark}</span><span>${item.html}</span></li>`,
      )
      .join("");
  }
  setText("tutorialNote", s.tutorialNote);
  setText("tutorialLogicGuideBtn", s.openLogicGuideBtn);
  setText("closeTutorialBtn", s.tutorialStartBtn);

  // Menu modal
  setText("menuTitle", s.menuTitle);
  setText("menuShareBtnLabel", s.sharePuzzleBtn);
  setText("menuProofBtn", s.menuProofBtn);
  setText("menuThemeBtn", s.menuThemeLabel(themeLabel(colorTheme)));
  setText("menuPatternBtn", s.menuPatternLabel(patternMode));
  setText("autoAssistMenuTitle", s.autoAssistTitle);
  setText("autoExcludeToggleLabel", s.autoExcludeLabel);
  setText("autoExcludeToggleDesc", s.autoExcludeDesc);
  setText("autoPlaceToggleLabel", s.autoPlaceLabel);
  setText("autoPlaceToggleDesc", s.autoPlaceDesc);
  autoAssistBtnEl.title = s.autoAssistButtonTitle;
  updateAutoAssistSummary();
  setText("menuLangBtn", s.menuLangLabel);
  setText("menuGithubLabel", s.menuGithubLabel);
  setText("menuAboutBtn", s.menuAboutBtn);
  setText("menuCloseBtn", s.closeBtn);

  // About modal
  setText("aboutTitle", s.aboutTitle);
  setText("aboutP1", s.aboutP1);
  setHtml("aboutP2", s.aboutP2Html);
  setText("aboutP3", s.aboutP3);
  setAttr("aboutBlogLink", "href", s.blogUrl);
  setText("aboutBlogLabel", s.footerBlog);
  setText("aboutGithubLabel", s.aboutGithubLabel);
  setText("aboutSitesLink", s.aboutSitesLabel);
  setText("aboutPortfolioLink", s.aboutPortfolioLabel);
  setAttr("aboutPortfolioLink", "href", s.portfolioUrl);
  setText("aboutCloseBtn", s.closeBtn);

  // Stats modal
  setText("statsClearedLabel", s.statsCleared);
  setText("statsStreakLabel", s.statsStreak);
  setText("statsBestStreakLabel", s.statsBestStreak);
  setText("statsLevelsTitle", s.statsLevelsTitle);
  setText("statsLv1Label", s.statsLvLabels[0]);
  setText("statsLv2Label", s.statsLvLabels[1]);
  setText("statsLv3Label", s.statsLvLabels[2]);
  setText("statsLv4Label", s.statsLvLabels[3]);
  setText("statsLv5Label", s.statsLvLabels[4]);
  setText("openLogicGuideBtn", s.openLogicGuideBtn);
  setText("statsNote", s.statsNote);
  setText("exportBtn", s.exportBtn);
  updateSaveWarning();
  setText("statsCloseBtn", s.closeBtn);

  // Logic Guide modal
  setText("guideTitle", s.guideTitle);
  setText("guideIntro", s.guideIntro);
  s.guideSections.forEach((sec, idx) => {
    const el = document.getElementById(`guideLv${idx + 1}`);
    if (!el) return;
    const badge = el.querySelector(".guide-badge");
    const pts = el.querySelector(".guide-pts");
    const desc = el.querySelector(".guide-desc");
    if (badge) badge.textContent = sec.badge;
    if (pts) pts.textContent = sec.pts;
    if (desc) desc.innerHTML = sec.descHtml;
  });
  setText("hallTitle", s.hallTitle);
  setHtml("hallText", s.hallTextHtml);
  setText("hallProofLinkLabel", s.hallProofLinkLabel);
  setText(
    "logicGuideBackBtn",
    logicGuideReturnTarget === "tutorial" ? s.guideBackTutorialBtn : s.guideBackBtn,
  );
  setText("logicGuideCloseBtn", s.closeBtn);

  // Confirm & Proof modal static labels
  setText("confirmCancelBtn", s.confirmCancelBtn);
  setText("proofTitle", s.proofTitle);
  setText("proofGithubLabel", s.proofGithubLabel);
  setText("proofCloseBtn", s.closeBtn);

  if (document.getElementById("statsModal")?.classList.contains("open")) {
    openStatsModal();
  }
  if (document.getElementById("proofModal")?.classList.contains("open")) {
    openProofModal();
  }
  if (puzzle) {
    render();
  } else {
    countDisplayEl.textContent = s.remainingCount(SIZE);
  }
}

function updateSaveWarning(): void {
  const warning = document.getElementById("saveWarning")!;
  warning.hidden = !scores.unsaved && !settingError;
  warning.textContent = warning.hidden ? "" : ui().saveWarning;
}

function saveSetting(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    settingError = true;
    updateSaveWarning();
  }
}

function refreshScoreUI(): void {
  updateSaveWarning();
  if (!isSweepingClear) updateScorePill();
  if (statsModal.classList.contains("open")) openStatsModal();
}

function saveProgress(): void {
  void scores.flush().then(refreshScoreUI);
}

window.addEventListener("storage", (event) => {
  if (event.key !== PROGRESS_KEY && event.key !== null) return;
  scores.refresh();
  refreshScoreUI();
});

document.getElementById("exportBtn")!.onclick = () => {
  const keys = [PROGRESS_KEY, BACKUP_KEY, LANG_STORAGE_NAME, COLOR_THEME_KEY, PATTERN_MODE_KEY, AUTO_EXCLUDE_KEY, AUTO_PLACE_KEY, HINT_LIMIT_KEY];
  let stored = null;
  try {
    stored = Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)]));
  } catch {
    settingError = true;
    updateSaveWarning();
  }
  const currentSettings = { currentLang, colorTheme, patternMode, autoExcludeOnPlace, autoPlaceOnBasic, hintLimit };
  const data = JSON.stringify({ stored, currentProgress: scores.value, currentSettings }, null, 2);
  const link = document.createElement("a");
  link.download = "pekopuzzle-backup.json";
  link.href = URL.createObjectURL(new Blob([data], { type: "application/json" }));
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};

function setLanguage(lang: Lang): void {
  currentLang = lang;
  saveSetting(LANG_STORAGE_NAME, lang);
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has("lang")) {
      url.searchParams.set("lang", lang);
      window.history.replaceState(null, "", url.toString());
    }
  } catch {
    // Ignore history API restrictions
  }
  applyLanguageUI();
}

function setColorTheme(theme: ColorTheme): void {
  colorTheme = theme;
  setActiveColorTheme(theme);
  saveSetting(COLOR_THEME_KEY, theme);
  boardEl.classList.toggle("theme-cud", theme === "cud");
  const btn = document.getElementById("menuThemeBtn");
  if (btn) {
    btn.textContent = ui().menuThemeLabel(themeLabel(theme));
  }
  if (puzzle) render();
}

function loadPatternMode(): boolean {
  try {
    return localStorage.getItem(PATTERN_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

function setPatternMode(on: boolean): void {
  patternMode = on;
  saveSetting(PATTERN_MODE_KEY, on ? "1" : "0");
  boardEl.classList.toggle("pattern-mode", on);
  const btn = document.getElementById("menuPatternBtn");
  if (btn) {
    btn.textContent = ui().menuPatternLabel(on);
  }
}

function loadHintLimit(): number {
  try {
    const level = Number(localStorage.getItem(HINT_LIMIT_KEY));
    if (Number.isInteger(level) && level >= 1 && level <= 5) return level;
  } catch {
    return 5;
  }
  return 5;
}

function loadAutoExclude(): boolean {
  try {
    return localStorage.getItem(AUTO_EXCLUDE_KEY) === "1";
  } catch {
    return false;
  }
}

function setAutoExclude(on: boolean): void {
  autoExcludeOnPlace = on;
  saveSetting(AUTO_EXCLUDE_KEY, on ? "1" : "0");
  autoExcludeToggleEl.checked = on;
  updateAutoAssistSummary();
}

function loadAutoPlace(): boolean {
  try {
    return localStorage.getItem(AUTO_PLACE_KEY) === "1";
  } catch {
    return false;
  }
}

function setAutoPlace(on: boolean): void {
  const wasOn = autoPlaceOnBasic;
  autoPlaceOnBasic = on;
  saveSetting(AUTO_PLACE_KEY, on ? "1" : "0");
  autoPlaceToggleEl.checked = on;
  updateAutoAssistSummary();
  if (on && !wasOn) startAutoPlaceOnCurrentBoard();
}

function boardHasMarks(): boolean {
  return stateGrid.some((row) => row.some((v) => v !== UNKNOWN));
}

// Turning Auto Pekora on mid-game places what is already forced, as one undoable move.
// A fresh board waits for the first move so Peko starter regions are not solved for the player.
function startAutoPlaceOnCurrentBoard(): void {
  if (!puzzle || isLoadingPuzzle || gameOver || isCleared || isDraggingMark || !boardHasMarks()) return;
  flushAutoAssistNow();
  if (isCleared || gameOver || !findAutoPlaceStep()) return;
  pushUndoSnapshot();
  invalidateBoardHelp();
  render();
  startAutoAssist({ chain: true, holdMs: ASSIST_TIMING.crossLeadMs });
}

function updateAutoAssistSummary(): void {
  const s = ui();
  autoAssistSummaryEl.textContent =
    autoExcludeOnPlace && autoPlaceOnBasic
      ? s.autoAssistBoth
      : autoExcludeOnPlace
        ? s.autoAssistExcludeOnly
        : autoPlaceOnBasic
          ? s.autoAssistPlaceOnly
          : s.autoAssistOff;
  autoAssistBtnEl.classList.toggle("active", autoExcludeOnPlace || autoPlaceOnBasic);
  // The summary width can rewrap the status row, so keep an open menu on screen.
  if (isAutoAssistMenuOpen()) positionAutoAssistMenu();
}

function isAutoAssistMenuOpen(): boolean {
  return !autoAssistMenuEl.hidden;
}

function setAutoAssistMenuOpen(open: boolean): void {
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
  if (!puzzle) return [];
  const region = puzzle.regionGrid[r][c];
  const byDelay = new Map<number, { r: number; c: number }[]>();
  for (let rr = 0; rr < SIZE; rr++) {
    for (let cc = 0; cc < SIZE; cc++) {
      if (rr === r && cc === c) continue;
      const st = stateGrid[rr][cc];
      if (st !== UNKNOWN && st !== EXCLUDED) continue;
      const conflicts =
        rr === r ||
        cc === c ||
        puzzle.regionGrid[rr][cc] === region ||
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
  if (scoredCells.has(scoreKey)) return false;
  scoredCells.add(scoreKey);
  puzzlePointsEarned += 1;
  scores.record({ kind: "move", points: 1, level: 1, count: 1 });
  return true;
}

function applyAutoExcludeWaves(waves: AutoExcludeWave[], elapsed: number, animate: boolean): void {
  let awarded = false;
  while (waves.length && waves[0].delayMs <= elapsed) {
    const wave = waves.shift()!;
    for (const { r, c } of wave.cells) {
      if (stateGrid[r][c] === PLACED) continue;
      const cell = cellEls[r][c];
      if (stateGrid[r][c] === EXCLUDED) {
        if (animate) {
          cell.classList.add("sweep-flash-wave");
          cell.querySelector(".x-layer:not(.wave-pop)")?.classList.add("wave-echo");
        }
        continue;
      }
      stateGrid[r][c] = EXCLUDED;
      if (awardAutoExcludeCell(r, c)) awarded = true;
      renderCellMark(cell, "x", currentLang, animate ? "wave" : undefined);
    }
  }
  if (awarded) {
    autoAssistScoreDirty = true;
    if (animate) updateScorePill(true);
  }
}

const CHAIN_CELL_CLASSES = [
  "chain-reason-flash-a",
  "chain-reason-flash-b",
  "chain-target-cue",
  "chain-place-flash",
];

boardEl.style.setProperty("--chain-place", `${ASSIST_TIMING.placeMs}ms`);

boardEl.addEventListener("animationend", (e) => {
  const target = e.target as Element;
  if (e.animationName === "cellWaveFlash") target.classList.remove("sweep-flash-wave");
  if (e.animationName === "xWavePop") target.classList.remove("wave-pop");
  if (e.animationName === "xWaveEcho") target.classList.remove("wave-echo");
  if (e.animationName === "chainReasonFlashA") target.classList.remove("chain-reason-flash-a");
  if (e.animationName === "chainReasonFlashB") target.classList.remove("chain-reason-flash-b");
  if (e.animationName === "chainPlaceFlash") target.classList.remove("chain-place-flash");
  if (e.animationName === "pekoChainPop") target.classList.remove("chain-pop");
  if (e.animationName === "chainSendBounce") target.classList.remove("chain-send-bounce");
});

// Overlay nodes remove themselves when their longest animation ends, so nothing leaks.
chainLayerEl.addEventListener("animationend", (e) => {
  const target = e.target as Element;
  if (e.animationName === "chainRelayOut" && target.classList.contains("chain-relay")) target.remove();
  if (e.animationName === "chainBurstBloom" && target.classList.contains("chain-burst-bloom")) {
    (target.parentNode as Element | null)?.remove();
  }
});

function findAutoPlaceStep(): AutoPlaceStep | null {
  if (!puzzle) return null;
  return findBasicAutoPlaceStep(puzzle.flatRegions, stateGrid, puzzle.solutionCols);
}

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>): SVGElementTagNameMap[K] {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
}

// Shared radial gradients for the relay and landing glows; kept across clearChainVisuals.
const chainDefsEl = (() => {
  const defs = svgEl("defs", {});
  const gradient = (id: string, stops: [string, string][]) => {
    const g = svgEl("radialGradient", { id });
    for (const [offset, color] of stops) g.append(svgEl("stop", { offset, "stop-color": color }));
    defs.append(g);
  };
  gradient("chainGlowWarm", [
    ["0%", "rgba(255, 246, 214, 0.95)"],
    ["38%", "rgba(255, 206, 102, 0.6)"],
    ["100%", "rgba(255, 166, 48, 0)"],
  ]);
  gradient("chainGlowSoft", [
    ["0%", "rgba(255, 226, 140, 0.55)"],
    ["55%", "rgba(255, 184, 72, 0.22)"],
    ["100%", "rgba(255, 160, 40, 0)"],
  ]);
  return defs;
})();
chainLayerEl.append(chainDefsEl);

const RELAY_EASE = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const RELAY_TAIL = 0.36;
const RELAY_MOTES = [
  { lag: 0.08, r: 0.075, opacity: 0.85 },
  { lag: 0.16, r: 0.058, opacity: 0.6 },
  { lag: 0.24, r: 0.042, opacity: 0.38 },
];

// Reason cue: a warm glow converges along the forcing row, column, or region into the forced
// cell, a soft bloom gathers there, and when chaining, the previous Pekora hops as it sends a
// comet spark along an arc. The overlay uses grid coordinates (viewBox 0 0 9 9), so nothing on
// the board is measured.
function cueAutoPlaceStep(
  step: AutoPlaceStep,
  index: number,
  prev: AssistCoord | null,
  now: number,
  leadMs: number,
): void {
  if (!puzzle) return;
  const parity = index % 2 === 0 ? "a" : "b";
  boardEl.style.setProperty("--chain-lead", `${leadMs}ms`);
  const groupCells = groupCellsOf(puzzle.regionGrid, step.group);
  const distOf = ({ r, c }: AssistCoord) => Math.hypot(r - step.r, c - step.c);
  const farthest = Math.max(1, ...groupCells.map(distOf));
  for (const coord of groupCells) {
    const cell = cellEls[coord.r][coord.c];
    // Farthest cells glow first and the wave gathers inward to the forced cell.
    const stagger = Math.round((1 - distOf(coord) / farthest) * 95);
    cell.style.setProperty("--chain-stagger", `${stagger}ms`);
    cell.classList.remove("chain-reason-flash-a", "chain-reason-flash-b");
    cell.classList.add(`chain-reason-flash-${parity}`);
  }
  cellEls[step.r][step.c].classList.add("chain-target-cue");
  removeChainSpark(false);
  if (!prev) return;

  const x0 = prev.c + 0.5;
  const y0 = prev.r + 0.5;
  const x1 = step.c + 0.5;
  const y1 = step.r + 0.5;
  const { x: cx, y: cy } = relayControlPoint(prev, step, index);

  const sender = cellEls[prev.r][prev.c].querySelector(".pekora-icon");
  if (sender) {
    const dist = Math.hypot(x1 - x0, y1 - y0) || 1;
    // Lean toward the start of the arc, a few percent of the icon size (kept small so the
    // hop stays inside the cell, which clips its content).
    const lean = Math.hypot(cx - x0, cy - y0) || 1;
    const lx = (cx - x0) / lean;
    const ly = (cy - y0) / lean;
    sender.classList.remove("chain-pop", "pop", "chain-send-bounce");
    (sender as HTMLElement).style.setProperty("--send-x", `${(lx * Math.min(3, 1.5 + 0.3 * dist)).toFixed(2)}%`);
    (sender as HTMLElement).style.setProperty("--send-y", `${(ly * Math.min(3, 1.5 + 0.3 * dist)).toFixed(2)}%`);
    sender.classList.add("chain-send-bounce");
  }

  const group = svgEl("g", { class: `chain-relay${index >= 2 ? " chain-relay-deep" : ""}` });
  const ribbonGlow = svgEl("path", { class: "chain-ribbon-glow", d: "" });
  const ribbonCore = svgEl("path", { class: "chain-ribbon-core", d: "" });
  const motes = RELAY_MOTES.map(m =>
    svgEl("circle", { class: "chain-relay-mote", r: String(m.r), cx: String(x0), cy: String(y0), opacity: "0" }),
  );
  const spark = svgEl("g", { class: "chain-spark", transform: `translate(${x0} ${y0})` });
  spark.append(
    svgEl("ellipse", { class: "chain-spark-halo", rx: "0.36", ry: "0.3", fill: "url(#chainGlowWarm)" }),
    svgEl("path", { class: "chain-spark-core", d: "M0.17 0C0.17 0.09 0.09 0.12 -0.02 0.1Q-0.2 0.06 -0.3 0Q-0.2 -0.06 -0.02 -0.1C0.09 -0.12 0.17 -0.09 0.17 0Z" }),
  );
  group.append(ribbonGlow, ribbonCore, ...motes, spark);
  chainLayerEl.append(group);
  chainRelay = { group, spark, ribbonGlow, ribbonCore, motes, x0, y0, cx, cy, x1, y1, start: now, durationMs: leadMs };
  updateChainSpark(now);
}

function relayPoint(relay: NonNullable<typeof chainRelay>, e: number): [number, number] {
  const u = 1 - e;
  return [
    u * u * relay.x0 + 2 * u * e * relay.cx + e * e * relay.x1,
    u * u * relay.y0 + 2 * u * e * relay.cy + e * e * relay.y1,
  ];
}

function relayTangent(relay: NonNullable<typeof chainRelay>, e: number): [number, number] {
  return [
    2 * (1 - e) * (relay.cx - relay.x0) + 2 * e * (relay.x1 - relay.cx),
    2 * (1 - e) * (relay.cy - relay.y0) + 2 * e * (relay.y1 - relay.cy),
  ];
}

// Tapered comet ribbon from progress e0 (tail, zero width) to e1 (head, full width).
function relayRibbonPath(relay: NonNullable<typeof chainRelay>, e0: number, e1: number, width: number): string {
  if (e1 - e0 < 0.002) return "";
  const n = 12;
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const e = e0 + (e1 - e0) * k;
    const [x, y] = relayPoint(relay, e);
    const [tx, ty] = relayTangent(relay, e);
    const len = Math.hypot(tx, ty) || 1;
    const half = (width / 2) * Math.pow(k, 0.85);
    const nx = (-ty / len) * half;
    const ny = (tx / len) * half;
    left.push(`${(x + nx).toFixed(3)} ${(y + ny).toFixed(3)}`);
    right.push(`${(x - nx).toFixed(3)} ${(y - ny).toFixed(3)}`);
  }
  return `M${left.join("L")}L${right.reverse().join("L")}Z`;
}

// Per frame: move the spark along the arc, stretched along its velocity, and redraw the comet
// ribbon and trailing motes. Only SVG attributes change; nothing is measured.
function updateChainSpark(now: number): void {
  const relay = chainRelay;
  if (!relay) return;
  const t = Math.min(1, Math.max(0, (now - relay.start) / relay.durationMs));
  const e = RELAY_EASE(t);
  const [x, y] = relayPoint(relay, e);
  const [tx, ty] = relayTangent(relay, e);
  // Speed in cells per second: derivative of the cubic in-out ease times the arc tangent.
  const de = t < 0.5 ? 12 * t * t : 3 * Math.pow(2 - 2 * t, 2);
  const speed = (de * Math.hypot(tx, ty)) / (relay.durationMs / 1000);
  const stretch = 1 + Math.min(0.75, speed * 0.018);
  const angle = (Math.atan2(ty, tx) * 180) / Math.PI;
  relay.spark.setAttribute(
    "transform",
    `translate(${x.toFixed(3)} ${y.toFixed(3)}) rotate(${angle.toFixed(1)}) scale(${stretch.toFixed(3)} ${(1 / Math.sqrt(stretch)).toFixed(3)})`,
  );
  const tail = RELAY_EASE(Math.max(0, t - RELAY_TAIL));
  relay.ribbonGlow.setAttribute("d", relayRibbonPath(relay, tail, e, 0.3));
  relay.ribbonCore.setAttribute("d", relayRibbonPath(relay, tail, e, 0.1));
  RELAY_MOTES.forEach((m, i) => {
    const mt = t - m.lag;
    const mote = relay.motes[i];
    if (mt <= 0) {
      mote.setAttribute("opacity", "0");
      return;
    }
    const [mx, my] = relayPoint(relay, RELAY_EASE(mt));
    // Fade in as the mote leaves the sender and soften as the spark arrives.
    const fade = Math.min(1, mt / 0.08) * (1 - 0.6 * Math.max(0, (t - 0.85) / 0.15));
    mote.setAttribute("cx", mx.toFixed(3));
    mote.setAttribute("cy", my.toFixed(3));
    mote.setAttribute("opacity", (m.opacity * fade).toFixed(3));
  });
}

// Detach the current relay. With `fade`, it melts into the landing and removes itself on
// animationend; otherwise it is removed at once.
function removeChainSpark(fade = false): void {
  const relay = chainRelay;
  chainRelay = null;
  if (!relay) return;
  if (fade) relay.group.classList.add("chain-relay-out");
  else relay.group.remove();
}

// Soft landing burst: a warm bloom plus golden and carrot motes drifting outward on curls.
function appendChainBurst(r: number, c: number, index: number): void {
  const deep = index >= 2;
  const burst = svgEl("g", { class: `chain-burst${deep ? " chain-burst-deep" : ""}`, transform: `translate(${c + 0.5} ${r + 0.5})` });
  burst.append(
    svgEl("circle", { class: "chain-burst-bloom", r: "0.62", fill: "url(#chainGlowSoft)" }),
    svgEl("circle", { class: "chain-burst-halo", r: "0.5", fill: "url(#chainGlowWarm)" }),
  );
  const count = deep ? 7 : 5;
  const spin = (index * 37) % 360;
  for (let i = 0; i < count; i++) {
    const wobble = ((i * 53 + index * 29) % 17) - 8;
    const angle = spin + (i * 360) / count + wobble;
    const dir = i % 2 === 0 ? 1 : -1;
    const wrap = svgEl("g", { transform: `rotate(${angle.toFixed(1)})` });
    const mote = svgEl("circle", {
      class: `chain-burst-mote ${i % 3 === 1 ? "carrot" : "gold"}`,
      r: (0.068 + ((i * 7 + index) % 4) * 0.013).toFixed(3),
    });
    mote.style.setProperty("--mote-dist", `${(0.62 + ((i * 11 + index * 5) % 5) * 0.06).toFixed(2)}px`);
    mote.style.setProperty("--mote-curl", `${dir * (18 + ((i * 13) % 4) * 6)}deg`);
    mote.style.setProperty("--mote-delay", `${(i % 3) * 22}ms`);
    // Delay plus duration stays under the bloom (540ms), which removes the burst, and under the
    // fastest next landing (placeMs + relayMinMs).
    mote.style.setProperty("--mote-dur", `${400 + ((i * 41) % 4) * 30}ms`);
    wrap.append(mote);
    burst.append(wrap);
  }
  chainLayerEl.append(burst);
}

// Land one Auto Pekora: Lv1 placement points, the springy chain pop, a soft bloom and motes.
function landAutoPlaceStep(step: AutoPlaceStep, index: number, animate: boolean): boolean {
  const { r, c } = step;
  if (!puzzle || stateGrid[r][c] !== UNKNOWN || puzzle.solutionCols[r] !== c) return false;
  stateGrid[r][c] = PLACED;
  wrongFlashGrid[r][c] = false;
  const cell = cellEls[r][c];
  cell.classList.remove("chain-target-cue");
  renderCellMark(cell, "placed", currentLang, animate ? "chain" : undefined);

  const scoreKey = `1:${r},${c}`;
  let points = 0;
  if (!scoredCells.has(scoreKey)) {
    const award = awardFromLevel(1, 1, currentLang);
    scoredCells.add(scoreKey);
    puzzlePointsEarned += award.points;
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

function clearChainVisuals(): void {
  removeChainSpark();
  chainLayerEl.replaceChildren(chainDefsEl);
  for (const row of cellEls) {
    for (const cell of row) {
      cell.classList.remove(...CHAIN_CELL_CLASSES);
      cell.style.removeProperty("--chain-stagger");
    }
  }
  for (const icon of boardEl.querySelectorAll(".chain-send-bounce")) icon.classList.remove("chain-send-bounce");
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
  if (result.cleared && !isCleared && !gameOver) {
    triggerPuzzleClear();
    return;
  }
  if (!result.animated) render();
}

const autoAssist = new AutoAssistSequencer({
  autoExclude: () => autoExcludeOnPlace,
  autoPlace: () => autoPlaceOnBasic,
  canContinue: () => Boolean(puzzle) && !isLoadingPuzzle && !gameOver && !isCleared,
  findStep: findAutoPlaceStep,
  collectWaves: collectAutoExcludeWaves,
  applyWaves: applyAutoExcludeWaves,
  cueStep: cueAutoPlaceStep,
  updateCue: updateChainSpark,
  landStep: landAutoPlaceStep,
  isCleared: () => checkCleared(),
  finish: finishAutoAssist,
});

function prefersReducedMotion(): boolean {
  return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

function onAutoAssistFrame(now: number): void {
  autoAssistFrame = null;
  if (autoAssist.tick(now) && autoAssistFrame === null) {
    autoAssistFrame = requestAnimationFrame(onAutoAssistFrame);
  }
}

// Start Auto x waves and/or an Auto Pekora chain after a board change.
function startAutoAssist(opts: AutoAssistStart): void {
  if (!autoAssist.start(opts, performance.now())) return;
  if (document.hidden || prefersReducedMotion()) {
    flushAutoAssistNow();
    return;
  }
  if (autoAssistFrame === null) autoAssistFrame = requestAnimationFrame(onAutoAssistFrame);
}

// Complete every pending wave and chain step at once (reduced motion, hidden tab, puzzle clear).
function flushAutoAssistNow(): void {
  if (autoAssistFrame !== null) {
    cancelAnimationFrame(autoAssistFrame);
    autoAssistFrame = null;
  }
  autoAssist.flush();
}

// Interrupt an active chain after finishing only the step already in flight (and its Auto x waves).
function interruptAutoAssist(): void {
  if (autoAssistFrame !== null) {
    cancelAnimationFrame(autoAssistFrame);
    autoAssistFrame = null;
  }
  autoAssist.interrupt();
}

// Drop pending work without touching the board (undo, retry, new or shared puzzle).
function cancelAutoAssist(): void {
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

function countPlaced(): number {
  let cnt = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (stateGrid[r][c] === PLACED) cnt++;
    }
  }
  return cnt;
}

function countExcluded(): number {
  let cnt = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (stateGrid[r][c] === EXCLUDED) cnt++;
    }
  }
  return cnt;
}

function allSolutionPlaced(): boolean {
  if (!puzzle) return false;
  for (let r = 0; r < SIZE; r++) {
    if (stateGrid[r][puzzle.solutionCols[r]] !== PLACED) return false;
  }
  return true;
}

// True when every non-solution cell carries an x and no true Pekora cell does
function allNonSolutionExcluded(): boolean {
  if (!puzzle) return false;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const isSolution = puzzle.solutionCols[r] === c;
      const excluded = stateGrid[r][c] === EXCLUDED;
      if (isSolution === excluded) return false;
    }
  }
  return true;
}

function checkCleared(): boolean {
  if (!puzzle) return false;
  if (allSolutionPlaced() && countPlaced() === SIZE) return true;
  // Auto-clearing by marking all non-solution cells with x applies only to pure x-only runs
  return countPlaced() === 0 && allNonSolutionExcluded();
}

function computeClearStyle(): ClearStyle {
  if (allSolutionPlaced() && countExcluded() === 0) return "pekora-only";
  if (allNonSolutionExcluded() && countPlaced() === 0) return "x-only";
  return "normal";
}

function clearClearFx(): void {
  if (clearFxTimer !== null) {
    clearTimeout(clearFxTimer);
    clearFxTimer = null;
  }
  clearFxLayerEl.replaceChildren();
}

const CLEAR_FX_COLORS: Record<Exclude<ClearStyle, "normal">, string[]> = {
  "pekora-only": ["#ffd84d", "#f59e0b", "#ff8a1f", "#fff3c4", "#ffe066"],
  "x-only": ["#3b82f6", "#22d3ee", "#a78bfa", "#ffd84d", "#6366f1"],
};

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

const SHARE_ICON_MARKUP =
  '<circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><line x1="8.6" y1="13.5" x2="15.4" y2="17.5" /><line x1="15.4" y1="6.5" x2="8.6" y2="10.5" />';
const CHECK_ICON_MARKUP = '<polyline points="20 6 9 17 4 12" />';

function formatSolveTime(ms: number): string {
  const totalSec = Math.max(1, Math.round(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad2 = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad2(mins)}:${pad2(secs)}` : `${mins}:${pad2(secs)}`;
}

function resetPuzzleTimer(): void {
  puzzleActiveMs = 0;
  puzzleTimerStartedAt = null;
  puzzleTimerHasStarted = false;
}

function ensurePuzzleTimerStarted(): void {
  if (puzzleTimerHasStarted || isCleared || gameOver || isLoadingPuzzle || !puzzle) return;
  puzzleTimerHasStarted = true;
  if (!document.hidden) {
    puzzleTimerStartedAt = performance.now();
  }
}

function pausePuzzleTimer(): void {
  if (puzzleTimerStartedAt !== null) {
    puzzleActiveMs += Math.max(0, performance.now() - puzzleTimerStartedAt);
    puzzleTimerStartedAt = null;
  }
}

function resumePuzzleTimer(): void {
  if (
    puzzleTimerHasStarted &&
    puzzleTimerStartedAt === null &&
    puzzle &&
    !isCleared &&
    !gameOver &&
    !isLoadingPuzzle
  ) {
    puzzleTimerStartedAt = performance.now();
  }
}

function getElapsedSolveMs(): number {
  const running = puzzleTimerStartedAt !== null ? Math.max(0, performance.now() - puzzleTimerStartedAt) : 0;
  return Math.max(0, Math.round(puzzleActiveMs + running));
}

function getBoardShareUrl(p: VerifiedPuzzle): string {
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set("b", encodeBoardCode(p.flatRegions));
  return url.toString();
}

function clearBoardUrlParam(): void {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("b")) return;
    url.searchParams.delete("b");
    window.history.replaceState(null, "", url.toString());
  } catch {
    // Ignore history API restrictions
  }
}

function showToast(msg: string): void {
  if (shareToastTimer !== null) {
    clearTimeout(shareToastTimer);
  }
  toastEl.textContent = msg;
  toastEl.classList.add("active");
  shareToastTimer = setTimeout(() => {
    shareToastTimer = null;
    toastEl.classList.remove("active");
    toastEl.textContent = "";
  }, 2200);
}

function resetClearShareButton(): void {
  if (clearShareResetTimer !== null) {
    clearTimeout(clearShareResetTimer);
    clearShareResetTimer = null;
  }
  clearShareBtnEl.classList.remove("copied");
  clearShareIconEl.innerHTML = SHARE_ICON_MARKUP;
  clearShareBtnLabelEl.textContent = ui().clearShareBtn;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy execCommand copy
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

async function shareCurrentPuzzle(fromClearOverlay = false): Promise<void> {
  if (!puzzle) return;
  const s = ui();
  const url = getBoardShareUrl(puzzle);

  const isCoarsePointer = Boolean(window.matchMedia?.("(pointer: coarse)").matches);
  if (isCoarsePointer && typeof navigator.share === "function") {
    try {
      const text =
        isCleared && lastClearSummary
          ? s.shareClearedText(
              difficultyLabel(puzzle.difficulty),
              puzzle.maxLevelUsed,
              formatSolveTime(lastClearSummary.elapsedMs),
              lastClearSummary.clearStyle,
            )
          : s.shareText(difficultyLabel(puzzle.difficulty), puzzle.maxLevelUsed);
      await navigator.share({
        title: s.headerTitle,
        text,
        url,
      });
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      // Fall through to clipboard copy if Web Share fails
    }
  }

  const copied = await copyTextToClipboard(url);
  if (copied) {
    showToast(s.shareCopiedToast);
    if (fromClearOverlay) {
      resetClearShareButton();
      clearShareBtnEl.classList.add("copied");
      clearShareIconEl.innerHTML = CHECK_ICON_MARKUP;
      clearShareBtnLabelEl.textContent = s.clearShareCopiedBtn;
      clearShareResetTimer = setTimeout(() => {
        resetClearShareButton();
      }, 2200);
    }
  } else {
    showToast(s.shareCopyFailedToast);
  }
}

async function startNewPuzzle(diff: Difficulty = currentDifficulty): Promise<void> {
  const seq = ++loadSeq;
  currentDifficulty = diff;
  isSharedArrival = false;
  clearBoardUrlParam();
  updateDifficultyTabs();
  cancelAutoAssist();
  cancelClearSweep();
  clearPendingTap();
  lastMove = null;
  invalidateBoardHelp();

  const needsWait = !puzzlePool.hasCached(diff);
  if (needsWait) {
    isLoadingPuzzle = true;
    loadingOverlayEl.classList.add("active");
    if (!puzzle) {
      statusEl.className = "message-banner playing";
      statusEl.textContent = ui().loadingDiff(difficultyLabel(diff));
    }
  }

  const nextPuzzle = await puzzlePool.take(diff);
  if (seq !== loadSeq) return;

  isLoadingPuzzle = false;
  loadingOverlayEl.classList.remove("active");
  puzzle = nextPuzzle;
  retryCurrentPuzzle();
  puzzlePool.warmAll(diff);
}

async function loadInitialPuzzle(): Promise<void> {
  let sharedParam: string | null = null;
  try {
    sharedParam = new URLSearchParams(window.location.search).get("b");
  } catch {
    sharedParam = null;
  }

  if (sharedParam) {
    const seq = ++loadSeq;
    isLoadingPuzzle = true;
    loadingOverlayEl.classList.add("active");
    statusEl.className = "message-banner playing";
    statusEl.textContent = ui().loadingBoard;

    const shared = await logicClient.loadShared(sharedParam);
    if (seq !== loadSeq) return;

    isLoadingPuzzle = false;
    loadingOverlayEl.classList.remove("active");
    if (shared) {
      currentDifficulty = shared.difficulty;
      isSharedArrival = true;
      updateDifficultyTabs();
      cancelAutoAssist();
      puzzle = shared;
      retryCurrentPuzzle();
      puzzlePool.warmAll(shared.difficulty);
      return;
    }
    clearBoardUrlParam();
    showToast(ui().shareInvalidToast);
  }

  void startNewPuzzle("normal");
}

function updateScorePill(bump = false, overridePoints?: number): void {
  const shown = overridePoints ?? scores.value.totalPoints;
  const text = `${shown}pt`;
  if (scoreDisplayEl.textContent !== text) scoreDisplayEl.textContent = text;
  if (bump) scorePillBtnEl.classList.add("bump");
}

scorePillBtnEl.addEventListener("animationend", (e) => {
  if (e.animationName === "scoreBump") scorePillBtnEl.classList.remove("bump");
});

function showFloatingPoints(
  r: number,
  c: number,
  points: number,
  label: string,
  level: number,
  mini = false,
): void {
  const el = document.createElement("div");
  el.className = "float-pts";
  if (mini) el.classList.add("sweep-mini");
  if (level === 3) el.classList.add("lv3");
  if (level === 4) el.classList.add("lv4");
  if (level >= 5) el.classList.add("lv5");
  el.textContent = label ? `+${points}pt ${label}` : `+${points}pt`;
  const rawLeft = ((c + 0.5) / SIZE) * 100;
  const rawTop = ((r + 0.5) / SIZE) * 100;
  el.style.left = `${Math.min(mini ? 92 : 80, Math.max(mini ? 8 : 20, rawLeft))}%`;
  el.style.top = `${Math.max(10, rawTop)}%`;
  floatLayerEl.appendChild(el);
  setTimeout(() => el.remove(), mini ? 600 : 1100);
}

function awardMovePoints(
  prevState: number[][],
  r: number,
  c: number,
  mark: 1 | 2,
): void {
  const scoreKey = `${mark}:${r},${c}`;
  if (!puzzle || scoredCells.has(scoreKey)) return;
  // A mistaken x on a true Pekora cell can never be justified by any sound deduction rule
  if (mark === EXCLUDED && puzzle.solutionCols[r] === c) return;

  const runSeq = puzzleRunSeq;
  const flatRegions = puzzle.flatRegions;
  void logicClient.classifyMove(flatRegions, prevState, r, c, mark).then((lv) => {
    if (runSeq !== puzzleRunSeq || scoredCells.has(scoreKey)) return;
    const award = awardFromLevel(lv, mark, currentLang);
    if (award.points <= 0 || award.level < 1 || award.level > 5) return;

    scoredCells.add(scoreKey);
    puzzlePointsEarned += award.points;
    scores.record({ kind: "move", points: award.points, level: award.level, count: 1 });
    if (lastClearSummary) {
      lastClearSummary.total += award.points;
    }
    saveProgress();
    if (!isSweepingClear) {
      updateScorePill(true);
      if (lastClearSummary) {
        render();
      }
    }

    if (mark === PLACED || award.level >= 2) {
      showFloatingPoints(r, c, award.points, award.label, award.level);
    }
  });
}

function cancelClearSweep(): void {
  clearSweepSeq += 1;
  if (clearSweepTimer !== null) {
    clearTimeout(clearSweepTimer);
    clearSweepTimer = null;
  }
  isSweepingClear = false;
}

function finishClearSweepNow(): void {
  if (!isSweepingClear) return;
  cancelClearSweep();
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (stateGrid[r][c] === UNKNOWN) {
        stateGrid[r][c] = puzzle && puzzle.solutionCols[r] === c ? PLACED : EXCLUDED;
      }
    }
  }
  clearedAt = performance.now();
  updateScorePill(true);
  render();
  if (lastClearSummary) spawnClearFx(lastClearSummary.clearStyle);
}

function triggerPuzzleClear(): void {
  flushAutoAssistNow();
  if (isCleared) return;
  cancelClearSweep();
  clearClearFx();
  pausePuzzleTimer();
  const clearStyle = computeClearStyle();
  isCleared = true;
  const elapsedMs = getElapsedSolveMs();

  // Collect all unmarked cells; true Pekora cells become Pekoras, the rest become x
  type SweepItem = { r: number; c: number; target: number; awardPoint: boolean };
  const sweepCells: SweepItem[] = [];
  let sweepPoints = 0;
  let sweepAwardCount = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (stateGrid[r][c] === UNKNOWN) {
        const target = puzzle && puzzle.solutionCols[r] === c ? PLACED : EXCLUDED;
        const scoreKey = `${target === PLACED ? 1 : 2}:${r},${c}`;
        const awardPoint = !scoredCells.has(scoreKey);
        if (awardPoint) {
          scoredCells.add(scoreKey);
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

  const clearedDiff = puzzle ? puzzle.difficulty : currentDifficulty;
  const startDisplayedPoints = scores.value.totalPoints;
  const bonus = computeClearBonus(clearedDiff, lives, hintsUsedInPuzzle, currentLang, clearStyle);

  // Persist final total immediately so points are never lost on navigation/reload
  puzzlePointsEarned += sweepPoints + bonus.total;
  scores.record({ kind: "clear", points: sweepPoints + bonus.total, count: sweepAwardCount });
  saveProgress();

  lastClearSummary = {
    total: puzzlePointsEarned,
    sweepPoints,
    difficulty: clearedDiff,
    lives,
    hintsUsed: hintsUsedInPuzzle,
    elapsedMs,
    clearStyle,
  };

  if (sweepCells.length === 0) {
    clearedAt = performance.now();
    updateScorePill(true);
    render();
    spawnClearFx(clearStyle);
    return;
  }

  isSweepingClear = true;
  sweepStartedAt = performance.now();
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
        isSweepingClear = false;
        clearSweepTimer = null;
        clearedAt = performance.now();
        updateScorePill(true);
        render();
        spawnClearFx(clearStyle);
      }, clearStyle === "x-only" ? 260 : 140);
      return;
    }

    const item = sweepCells[idx++];
    stateGrid[item.r][item.c] = item.target;
    renderCellMark(
      cellEls[item.r][item.c],
      item.target === PLACED ? "placed" : "x",
      currentLang,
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

function openStatsModal(): void {
  const progress = scores.value;
  const s = ui();
  const rank = getRankInfo(progress.totalPoints, currentLang);
  document.getElementById("statsRankTitle")!.textContent = rank.title;
  document.getElementById("statsTotalPoints")!.textContent = `${progress.totalPoints}pt`;
  const nextEl = document.getElementById("statsNextRank")!;
  const barEl = document.getElementById("statsProgressBar") as HTMLDivElement;
  if (rank.nextPoints !== null) {
    const remain = Math.max(0, rank.nextPoints - progress.totalPoints);
    nextEl.textContent = s.statsNextRank(remain);
    const pct = Math.min(100, Math.round((progress.totalPoints / rank.nextPoints) * 100));
    barEl.style.width = `${pct}%`;
  } else {
    nextEl.textContent = s.statsMaxRank;
    barEl.style.width = "100%";
  }
  document.getElementById("statsCleared")!.textContent = String(progress.clearedCount);
  document.getElementById("statsStreak")!.textContent = String(progress.streak);
  document.getElementById("statsBestStreak")!.textContent = String(progress.bestStreak);
  document.getElementById("statsLv1")!.textContent = s.statsLvCount(progress.levelCounts[0]);
  document.getElementById("statsLv2")!.textContent = s.statsLvCount(progress.levelCounts[1]);
  document.getElementById("statsLv3")!.textContent = s.statsLvCount(progress.levelCounts[2]);
  document.getElementById("statsLv4")!.textContent = s.statsLvCount(progress.levelCounts[3]);
  document.getElementById("statsLv5")!.textContent = s.statsLvCount(progress.levelCounts[4]);
  document.getElementById("statsModal")!.classList.add("open");
}

function retryCurrentPuzzle(): void {
  clearPendingTap();
  resetPointer();
  puzzleRunSeq += 1;
  logicClient.clearPendingClassifications();
  cancelAutoAssist();
  cancelClearSweep();
  resetClearShareButton();
  lives = MAX_LIVES;
  gameOver = false;
  isCleared = false;
  clearedAt = 0;
  lastMistakeCell = null;
  lastMove = null;
  invalidateBoardHelp();
  activeExplainStepIdx = 0;
  moveHistory.reset();
  scoredCells = new Set<string>();
  puzzlePointsEarned = 0;
  hintsUsedInPuzzle = 0;
  lastClearSummary = null;
  floatLayerEl.innerHTML = "";
  clearClearFx();
  undoBtnEl.disabled = true;
  redoBtnEl.disabled = true;
  wrongFlashGrid = Array.from({ length: SIZE }, () => Array<boolean>(SIZE).fill(false));
  stateGrid = Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(UNKNOWN));
  for (const row of cellEls) {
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

function togglePekoraAt(r: number, c: number): void {
  const wasPlaced = stateGrid[r]?.[c] === PLACED;
  interruptAutoAssist();
  if (!puzzle || isLoadingPuzzle || gameOver || isCleared) return;
  // The interrupted step already placed this Pekora; do not remove it again.
  if (!wasPlaced && stateGrid[r][c] === PLACED) return;
  ensurePuzzleTimerStarted();
  isSharedArrival = false;
  invalidateBoardHelp();

  if (stateGrid[r][c] === PLACED) {
    pushUndoSnapshot();
    stateGrid[r][c] = UNKNOWN;
    lastMove = null;
    render();
    return;
  }

  if (puzzle.solutionCols[r] === c) {
    const prevState = stateGrid.map((row) => row.slice());
    pushUndoSnapshot();
    stateGrid[r][c] = PLACED;
    lastMove = { r, c, mark: PLACED, prevState };
    popCellKey = `${r},${c}`;
    wrongFlashGrid[r][c] = false;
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
    lives = Math.max(0, lives - 1);
    wrongFlashGrid[r][c] = true;
    const seq = puzzleRunSeq;
    setTimeout(() => {
      if (seq !== puzzleRunSeq) return;
      wrongFlashGrid[r][c] = false;
      render();
    }, 360);
    if (lives <= 0) {
      gameOver = true;
      pausePuzzleTimer();
      lastMistakeCell = { r, c };
      scores.record({ kind: "loss" });
      saveProgress();
    }
  }
  render();
}

function toggleExcludeAt(r: number, c: number): void {
  const markBefore = stateGrid[r]?.[c];
  interruptAutoAssist();
  if (!puzzle || isLoadingPuzzle || gameOver || isCleared) return;
  if (stateGrid[r][c] === PLACED) return;
  // The interrupted step's Auto x already marked this cell; do not toggle it back.
  if (stateGrid[r][c] !== markBefore) return;
  ensurePuzzleTimerStarted();
  isSharedArrival = false;
  invalidateBoardHelp();
  const prevState = stateGrid.map((row) => row.slice());
  pushUndoSnapshot();
  const nextVal = stateGrid[r][c] === EXCLUDED ? UNKNOWN : EXCLUDED;
  stateGrid[r][c] = nextVal;
  if (nextVal === EXCLUDED) {
    lastMove = { r, c, mark: EXCLUDED, prevState };
  } else {
    lastMove = null;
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

function commitPendingTap(): void {
  const target = pendingTap;
  clearPendingTap();
  if (target) toggleExcludeAt(target.r, target.c);
}

function reserveDoubleTap(r: number, c: number, pressedAt: number): boolean {
  if (!pendingTap) return false;
  const elapsed = pressedAt - pendingTap.releasedAt;
  if (pendingTap.r === r && pendingTap.c === c && elapsed >= 0 && elapsed <= DOUBLE_TAP_MS) {
    clearTimeout(pendingTap.timer);
    return true;
  }
  commitPendingTap();
  return false;
}

function beginMarkDrag(r: number, c: number, targetVal: number): void {
  interruptAutoAssist();
  if (gameOver || isCleared) return;
  if (stateGrid[r][c] === PLACED) return;
  ensurePuzzleTimerStarted();
  isSharedArrival = false;
  invalidateBoardHelp();
  pushUndoSnapshot();
  isDraggingMark = true;
  dragMarkedAny = false;
  draggedCells.clear();
  dragTargetValue = targetVal;
  lastDragCell = { r, c };
  applyMarkDragCell(r, c);
}

function applyMarkDragCell(r: number, c: number): void {
  interruptAutoAssist();
  if (!isDraggingMark || gameOver || isCleared) return;
  if (stateGrid[r][c] === PLACED) return;
  const key = `${r},${c}`;
  if (draggedCells.has(key)) return;
  draggedCells.add(key);
  if (stateGrid[r][c] !== dragTargetValue) {
    invalidateBoardHelp();
    const prevState = stateGrid.map((row) => row.slice());
    stateGrid[r][c] = dragTargetValue;
    if (dragTargetValue === EXCLUDED) {
      lastMove = { r, c, mark: EXCLUDED, prevState };
      dragMarkedAny = true;
    } else {
      lastMove = null;
    }
    if (checkCleared()) {
      isDraggingMark = false;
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

function invalidateBoardHelp(): void {
  helpPanel = null;
  logicClient.clearHelpCache();
}

function closeHelp(): void {
  helpPanel = null;
  render();
}

function toggleHelp(kind: HelpPanel["kind"]): void {
  if (helpPanel?.kind === kind) closeHelp();
  else if (kind === "hint") void requestHint();
  else void requestExplainLastMove();
}

async function requestHint(): Promise<void> {
  interruptAutoAssist();
  if (!puzzle || isLoadingPuzzle || gameOver || isCleared) return;
  const counted = helpPanel?.kind === "hint" && helpPanel.counted;
  const panel: HelpPanel = { kind: "hint", hint: null, pending: true, counted };
  helpPanel = panel;
  requestAnimationFrame(() => {
    if (helpPanel === panel && panel.pending) render();
  });
  const { regionGrid, flatRegions, solutionCols } = puzzle;
  const hint = await logicClient.findHint(regionGrid, flatRegions, stateGrid, solutionCols, hintLimit);
  if (helpPanel !== panel || gameOver || isCleared) return;
  if (hint && !counted) hintsUsedInPuzzle += 1;
  panel.hint = hint;
  panel.pending = false;
  panel.counted = counted || Boolean(hint);
  render();
}

async function requestExplainLastMove(): Promise<void> {
  interruptAutoAssist();
  if (!puzzle || !lastMove || isLoadingPuzzle || gameOver || isCleared) return;
  const panel: HelpPanel = { kind: "explain", explanation: null };
  helpPanel = panel;
  requestAnimationFrame(() => {
    if (helpPanel === panel && !panel.explanation) render();
  });
  const { regionGrid, flatRegions, solutionCols } = puzzle;
  const exp = await logicClient.explainMove(regionGrid, flatRegions, solutionCols, lastMove);
  if (helpPanel !== panel || gameOver || isCleared) return;
  panel.explanation = exp;
  activeExplainStepIdx = Math.max(0, exp.steps.length - 1);
  render();
}

function applyActiveHint(): void {
  const activeHint = helpPanel?.kind === "hint" ? helpPanel.hint : null;
  const activeExplanation = helpPanel?.kind === "explain" ? helpPanel.explanation : null;
  if (!activeHint && activeExplanation?.kind !== "mistakeX") return;
  interruptAutoAssist();
  if (gameOver || isCleared) return;
  ensurePuzzleTimerStarted();
  isSharedArrival = false;
  invalidateBoardHelp();
  if (activeExplanation && activeExplanation.kind === "mistakeX") {
    const { r, c } = activeExplanation.move;
    pushUndoSnapshot();
    stateGrid[r][c] = UNKNOWN;
    lastMove = null;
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
      stateGrid[r][c] = UNKNOWN;
    }
  } else if (Number(activeHint.action.rule) === 0) {
    const [r, c] = targets[0];
    scoredCells.add(`1:${r},${c}`);
    stateGrid[r][c] = PLACED;
    popCellKey = `${r},${c}`;
    if (checkCleared()) {
      triggerPuzzleClear();
      return;
    }
    lastMove = null;
    render();
    startAutoAssist({ waveFrom: { r, c }, chain: true, holdMs: ASSIST_TIMING.manualPopMs, prev: { r, c } });
    return;
  }
  const crossesApplied = activeHint.kind !== "mistakeX";
  if (crossesApplied) {
    for (const [r, c] of targets) {
      scoredCells.add(`2:${r},${c}`);
      stateGrid[r][c] = EXCLUDED;
    }
  }
  lastMove = null;
  if (checkCleared()) {
    triggerPuzzleClear();
    return;
  }
  render();
  if (crossesApplied) startAutoAssist({ chain: true, holdMs: ASSIST_TIMING.crossLeadMs });
}

function hasUnsavedProgress(): boolean {
  if (!puzzle || isCleared || gameOver) return false;
  if (lives < MAX_LIVES) return true;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (stateGrid[r][c] !== UNKNOWN) return true;
    }
  }
  return false;
}

function requestNewPuzzleWithConfirm(diff: Difficulty = currentDifficulty): void {
  if (isLoadingPuzzle) return;
  if (!hasUnsavedProgress()) {
    void startNewPuzzle(diff);
    return;
  }
  const s = ui();
  const titleEl = document.getElementById("confirmTitle")!;
  const textEl = document.getElementById("confirmText")!;
  const okBtn = document.getElementById("confirmOkBtn")!;
  textEl.textContent = s.confirmDefaultText;
  if (diff !== currentDifficulty) {
    titleEl.textContent = s.confirmSwitchTitle(difficultyLabel(diff));
    okBtn.textContent = s.confirmSwitchOk;
  } else {
    titleEl.textContent = s.confirmNewTitle;
    okBtn.textContent = s.confirmNewOk;
  }
  pendingConfirmAction = () => {
    void startNewPuzzle(diff);
  };
  confirmModal.classList.add("open");
}

function requestRetryWithConfirm(): void {
  if (isLoadingPuzzle || !puzzle) return;
  if (!hasUnsavedProgress()) {
    retryCurrentPuzzle();
    return;
  }
  const s = ui();
  const titleEl = document.getElementById("confirmTitle")!;
  const textEl = document.getElementById("confirmText")!;
  const okBtn = document.getElementById("confirmOkBtn")!;
  titleEl.textContent = s.confirmRetryTitle;
  textEl.textContent = s.confirmRetryText;
  okBtn.textContent = s.confirmRetryOk;
  pendingConfirmAction = () => {
    retryCurrentPuzzle();
  };
  confirmModal.classList.add("open");
}

function updateDifficultyTabs(): void {
  document.querySelectorAll<HTMLButtonElement>(".diff-tab").forEach((btn) => {
    const isActive = btn.dataset.diff === currentDifficulty;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
    btn.tabIndex = isActive ? 0 : -1;
  });
}

function openProofModal(): void {
  if (!puzzle) return;
  const summaryEl = document.getElementById("proofSummary") as HTMLDivElement;
  const listEl = document.getElementById("proofList") as HTMLOListElement;
  const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const act of puzzle.trace) {
    const lv = Number(act.level);
    counts[lv] = (counts[lv] || 0) + 1;
  }
  summaryEl.innerHTML = "";
  const summaryText = document.createElement("div");
  summaryText.textContent = ui().proofSummary(difficultyLabel(puzzle.difficulty), puzzle.trace.length);
  summaryEl.appendChild(summaryText);

  const chipRow = document.createElement("div");
  chipRow.className = "proof-summary-chips";
  for (const lv of [1, 2, 3, 4, 5]) {
    if (!counts[lv]) continue;
    const chip = document.createElement("span");
    chip.className = `proof-level lv${lv}`;
    chip.textContent = `Lv${lv} × ${counts[lv]}`;
    chipRow.appendChild(chip);
  }
  summaryEl.appendChild(chipRow);

  listEl.innerHTML = "";
  for (const act of puzzle.trace) {
    const li = document.createElement("li");
    const view = describeAction(act, puzzle.regionGrid, undefined, currentLang, 1, colorTheme);
    const lv = document.createElement("span");
    lv.className = `proof-level lv${view.level ?? 1}`;
    lv.textContent = `Lv${view.level}`;
    li.appendChild(lv);
    li.appendChild(document.createTextNode(view.message));
    listEl.appendChild(li);
  }
  listEl.scrollTop = 0;
  document.getElementById("proofModal")!.classList.add("open");
}

function onCellKey(e: KeyboardEvent, r: number, c: number): void {
  if (e.ctrlKey || e.metaKey || e.altKey || isLoadingPuzzle) return;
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
  cellEls[row]?.[col]?.focus();
}

function rebuildBoardDom(p: VerifiedPuzzle): void {
  boardEl.innerHTML = "";
  cellEls = [];
  for (let r = 0; r < SIZE; r++) {
    const rowEls: HTMLDivElement[] = [];
    for (let c = 0; c < SIZE; c++) {
      const cell = document.createElement("div");
      const reg = p.regionGrid[r][c];
      cell.className = "cell";
      cell.setAttribute("role", "button");
      cell.tabIndex = r === 0 && c === 0 ? 0 : -1;
      cell.addEventListener("focus", () => {
        const previous = boardEl.querySelector<HTMLElement>('[tabindex="0"]');
        if (previous) previous.tabIndex = -1;
        cell.tabIndex = 0;
      });
      cell.addEventListener("keydown", (e) => onCellKey(e, r, c));
      cell.addEventListener("click", (e) => {
        if (e.detail === 0) {
          if (autoAssist.isAutoPlacing) {
            clearPendingTap();
            interruptAutoAssist();
            return;
          }
          toggleExcludeAt(r, c);
        }
      });
      cell.dataset.r = String(r);
      cell.dataset.c = String(c);
      cell.dataset.reg = String(reg);
      cell.dataset.mark = "empty";
      cell.style.backgroundColor = getRegionMeta(reg)?.color || "#e0e0e0";

      cell.addEventListener("pointerdown", (e) => {
        if (gameOver || isCleared || isLoadingPuzzle || !e.isPrimary) return;
        resetPointer();
        if (autoAssist.isAutoPlacing) {
          e.preventDefault();
          clearPendingTap();
          interruptAutoAssist();
          return;
        }
        if (e.pointerType === "mouse" && e.button === 2) {
          e.preventDefault();
          if (pendingTap?.r === r && pendingTap.c === c) clearPendingTap();
          else commitPendingTap();
          togglePekoraAt(r, c);
          return;
        }
        if (e.button !== 0) return;
        e.preventDefault();
        const doubleTap = reserveDoubleTap(r, c, e.timeStamp);
        if (isCleared || gameOver) return;
        activePointer = { id: e.pointerId, x: e.clientX, y: e.clientY, r, c, moved: false, doubleTap };
        try {
          cell.setPointerCapture(e.pointerId);
        } catch {
          return;
        }
      });

      boardEl.appendChild(cell);
      rowEls.push(cell);
    }
    cellEls.push(rowEls);
  }
  borderSvgEl = createRegionBordersSvg(p.regionGrid, colorTheme);
  boardEl.appendChild(borderSvgEl);
  renderedPuzzleRef = p;
  renderedThemeRef = colorTheme;
}

function render(): void {
  if (!puzzle) return;
  const hintPanel = helpPanel?.kind === "hint" ? helpPanel : null;
  const explainPanel = helpPanel?.kind === "explain" ? helpPanel : null;
  const activeHint = hintPanel?.hint;
  const activeExplanation = explainPanel?.explanation ?? null;
  const hintPremiseSet = new Set<string>();
  const hintScopeSet = new Set<string>();
  const hintTargetSet = new Set<string>();
  let hintTargetKind: "exclude" | "place" | "mistake" | null = null;
  if (activeHint) {
    for (const [hr, hc] of activeHint.premiseCells) {
      hintPremiseSet.add(`${hr},${hc}`);
    }
    for (const [hr, hc] of activeHint.scopeCells) {
      hintScopeSet.add(`${hr},${hc}`);
    }
    for (const [tr, tc] of activeHint.targets) {
      hintTargetSet.add(`${tr},${tc}`);
    }
    if (activeHint.kind === "mistakeX") {
      hintTargetKind = "mistake";
    } else if (Number(activeHint.action.rule) === 0) {
      hintTargetKind = "place";
    } else {
      hintTargetKind = "exclude";
    }
  } else if (activeExplanation) {
    const step = activeExplanation.steps[activeExplainStepIdx];
    if (step) {
      for (const [hr, hc] of step.premiseCells) {
        hintPremiseSet.add(`${hr},${hc}`);
      }
      for (const [hr, hc] of step.scopeCells) {
        hintScopeSet.add(`${hr},${hc}`);
      }
      hintTargetSet.add(`${step.target[0]},${step.target[1]}`);
      hintTargetKind = Number(step.action.rule) === 0 ? "place" : "exclude";
    } else {
      hintTargetSet.add(`${activeExplanation.move.r},${activeExplanation.move.c}`);
      hintTargetKind =
        activeExplanation.kind === "mistakeX"
          ? "mistake"
          : activeExplanation.move.mark === PLACED
            ? "place"
            : "exclude";
    }
  }

  if (renderedPuzzleRef !== puzzle) {
    rebuildBoardDom(puzzle);
  } else if (renderedThemeRef !== colorTheme) {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const reg = puzzle.regionGrid[r][c];
        cellEls[r][c].style.backgroundColor = getRegionMeta(reg)?.color || "#e0e0e0";
      }
    }
    const nextBorderSvg = createRegionBordersSvg(puzzle.regionGrid, colorTheme);
    if (borderSvgEl) {
      borderSvgEl.replaceWith(nextBorderSvg);
    } else {
      boardEl.appendChild(nextBorderSvg);
    }
    borderSvgEl = nextBorderSvg;
    renderedThemeRef = colorTheme;
  }

  const canTapNext = isCleared && !isSweepingClear;
  boardEl.classList.toggle("cleared-board", canTapNext);
  boardCardEl.classList.toggle("cleared-board", canTapNext);
  const endedOrLoading = isLoadingPuzzle || gameOver || isCleared;
  hintBtnEl.disabled = endedOrLoading;
  hintBtnEl.setAttribute("aria-expanded", String(Boolean(hintPanel)));
  explainLastBtnEl.setAttribute("aria-expanded", String(helpPanel?.kind === "explain"));
  undoBtnEl.disabled = !moveHistory.canUndo || endedOrLoading;
  redoBtnEl.disabled = !moveHistory.canRedo || endedOrLoading;
  explainLastBtnEl.disabled = !lastMove || endedOrLoading;
  boardEl.classList.toggle("theme-cud", colorTheme === "cud");
  boardEl.classList.toggle("pattern-mode", patternMode);

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const cell = cellEls[r][c];
      const key = `${r},${c}`;
      const val = stateGrid[r][c];
      const isRevealed = gameOver && puzzle.solutionCols[r] === c && val !== PLACED;

      cell.classList.toggle("ended-cell", gameOver || isCleared);
      cell.classList.toggle("wrong-flash", wrongFlashGrid[r][c]);
      cell.classList.toggle(
        "last-mistake",
        Boolean(gameOver && lastMistakeCell && lastMistakeCell.r === r && lastMistakeCell.c === c),
      );
      const isHintTarget = hintTargetSet.has(key);
      cell.classList.toggle("hint-premise", hintPremiseSet.has(key));
      cell.classList.toggle("hint-scope", hintScopeSet.has(key));
      cell.classList.toggle("hint-target", isHintTarget);
      cell.classList.toggle(
        "hint-target-exclude",
        isHintTarget && hintTargetKind === "exclude" && val === UNKNOWN,
      );
      cell.classList.toggle("hint-target-place", isHintTarget && hintTargetKind === "place");
      cell.classList.toggle("revealed-pekora", isRevealed);

      const desiredMark =
        val === PLACED ? "placed" : isRevealed ? "revealed" : val === EXCLUDED ? "x" : "empty";

      renderCellMark(cell, desiredMark, currentLang, popCellKey === key ? "pop" : undefined);
      if (cell.getAttribute("aria-disabled") !== String(endedOrLoading)) {
        cell.setAttribute("aria-disabled", String(endedOrLoading));
      }
    }
  }

  popCellKey = null;

  const s = ui();
  const remaining = Math.max(0, SIZE - countPlaced());
  countDisplayEl.textContent = s.remainingCount(remaining);

  livesListEl.querySelectorAll(".carrot-icon").forEach((el, idx) => {
    el.classList.toggle("lost", idx >= lives);
  });

  const clearOverlayVisible = isCleared && !isSweepingClear;
  clearOverlayEl.classList.toggle("active", clearOverlayVisible);
  clearOverlayEl.setAttribute("aria-hidden", String(!clearOverlayVisible));
  const shownClearStyle: ClearStyle =
    isCleared && lastClearSummary ? lastClearSummary.clearStyle : "normal";
  if (isCleared && renderedStampStyle !== shownClearStyle) {
    clearStampBadgeEl.innerHTML = createClearStampSvg(shownClearStyle);
    renderedStampStyle = shownClearStyle;
  }
  clearOverlayEl.classList.toggle("style-pekora-only", shownClearStyle === "pekora-only");
  clearOverlayEl.classList.toggle("style-x-only", shownClearStyle === "x-only");
  clearStyleChipEl.hidden = shownClearStyle === "normal";
  clearStyleChipEl.textContent =
    shownClearStyle === "pekora-only"
      ? s.clearStyleChip.pekoraOnly
      : shownClearStyle === "x-only"
        ? s.clearStyleChip.xOnly
        : "";
  if (lastClearSummary) {
    clearTimeValueEl.textContent = formatSolveTime(lastClearSummary.elapsedMs);
  }

  const sharedChipVisible = isSharedArrival && !isCleared && !gameOver && !isLoadingPuzzle;
  sharedChipEl.classList.toggle("active", sharedChipVisible);
  sharedChipEl.setAttribute("aria-hidden", String(!sharedChipVisible));
  if (sharedChipVisible) {
    sharedChipEl.textContent = s.statusSharedPuzzle(
      difficultyLabel(puzzle.difficulty),
      puzzle.maxLevelUsed,
    );
  }

  if (hintPanel) {
    const view = activeHint ? describeHint(activeHint, puzzle.regionGrid, currentLang, colorTheme) : {
      message: hintPanel.pending ? s.hintSearching : s.hintUnavailable(hintLimit),
      tag: s.hintBtn,
      level: null,
      legend: "",
      applyLabel: "",
    };
    hintCardEl.classList.remove("explain-mode");
    hintTextEl.textContent = view.message;
    hintChainListEl.innerHTML = "";
    hintPillEl.className = view.level !== null ? `hint-pill lv${view.level}` : "hint-pill";
    hintPillEl.textContent = view.tag;
    if (view.level !== null) {
      const lv = document.createElement("span");
      lv.className = "hint-level";
      lv.textContent = `Lv${view.level}`;
      hintPillEl.appendChild(lv);
    }
    hintLegendEl.textContent = view.legend;
    hintApplyBtnEl.hidden = !activeHint;
    hintApplyBtnEl.textContent = view.applyLabel;
    hintCardEl.classList.add("open");
  } else if (explainPanel) {
    const view = activeExplanation
      ? describeMoveExplanation(activeExplanation, puzzle.regionGrid, currentLang, colorTheme)
      : {
          tag: s.explainLastBtn,
          level: null,
          legend: "",
          message: s.explainSearching,
          steps: [],
          canRemoveMistake: false,
          removeLabel: "",
        };
    hintCardEl.classList.add("explain-mode");
    hintTextEl.textContent = view.message;
    hintPillEl.className = view.level !== null ? `hint-pill lv${view.level}` : "hint-pill";
    hintPillEl.textContent = view.tag;
    if (view.level !== null) {
      const lv = document.createElement("span");
      lv.className = "hint-level";
      lv.textContent = `Lv${view.level}`;
      hintPillEl.appendChild(lv);
    }
    hintLegendEl.textContent = view.legend;
    hintChainListEl.innerHTML = "";
    view.steps.forEach((stepItem, idx) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = idx === activeExplainStepIdx ? "hint-chain-btn active" : "hint-chain-btn";
      const num = document.createElement("span");
      num.className = "hint-chain-num";
      num.textContent = `${idx + 1}.`;
      const lv = document.createElement("span");
      lv.className = `proof-level lv${stepItem.level}`;
      lv.textContent = `Lv${stepItem.level}`;
      const msg = document.createElement("span");
      msg.textContent = stepItem.message;
      btn.appendChild(num);
      btn.appendChild(lv);
      btn.appendChild(msg);
      btn.onclick = () => {
        activeExplainStepIdx = idx;
        render();
      };
      li.appendChild(btn);
      hintChainListEl.appendChild(li);
    });
    hintApplyBtnEl.hidden = !view.canRemoveMistake;
    hintApplyBtnEl.textContent = view.removeLabel;
    hintCardEl.classList.add("open");
  } else {
    hintCardEl.classList.remove("open", "explain-mode");
    hintChainListEl.innerHTML = "";
  }

  statusEl.className = "message-banner";
  statusEl.innerHTML = "";
  if (isCleared && isSweepingClear) {
    statusEl.classList.add("clear");
    const msg = document.createElement("span");
    msg.textContent = s.statusSweeping;
    statusEl.appendChild(msg);
  } else if (isCleared) {
    statusEl.classList.add("clear");
    const msgWrap = document.createElement("div");
    const msg = document.createElement("span");
    const style = lastClearSummary ? lastClearSummary.clearStyle : "normal";
    msg.textContent =
      style === "pekora-only"
        ? s.statusClearedPekoraOnly
        : style === "x-only"
          ? s.statusClearedXOnly
          : s.statusCleared;
    msgWrap.appendChild(msg);
    if (lastClearSummary) {
      const bonus = computeClearBonus(
        lastClearSummary.difficulty,
        lastClearSummary.lives,
        lastClearSummary.hintsUsed,
        currentLang,
        lastClearSummary.clearStyle,
      );
      const parts =
        lastClearSummary.sweepPoints > 0
          ? [s.remainingCellsPart(lastClearSummary.sweepPoints), ...bonus.parts]
          : bonus.parts;
      const sub = document.createElement("span");
      sub.className = "clear-bonus-line";
      sub.textContent = s.clearBonusLine(lastClearSummary.total, parts);
      msgWrap.appendChild(sub);
    }
    statusEl.appendChild(msgWrap);
  } else if (gameOver) {
    statusEl.classList.add("gameover");
    const msg = document.createElement("span");
    msg.textContent = s.statusGameOver;
    const actions = document.createElement("span");
    actions.className = "banner-actions";
    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.className = "banner-sub-btn";
    retryBtn.textContent = s.retryBtn;
    retryBtn.onclick = () => retryCurrentPuzzle();
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "next-stage-btn";
    btn.textContent = s.newPuzzleBtn;
    btn.onclick = () => startNewPuzzle(currentDifficulty);
    actions.appendChild(retryBtn);
    actions.appendChild(btn);
    statusEl.appendChild(msg);
    statusEl.appendChild(actions);
  } else {
    statusEl.classList.add("playing");
    statusEl.textContent = s.statusPlaying;
  }
}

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
  pressedAfterClear = isCleared;
  if (!boardEl.contains(e.target as Node)) {
    resetPointer();
    commitPendingTap();
  }
}, true);

document.addEventListener("pointermove", (e) => {
  const pointer = activePointer;
  if (!pointer || e.pointerId !== pointer.id || gameOver || isCleared) return;
  if (e.pointerType === "mouse" && !(e.buttons & 1)) {
    finishMarkDragPointer();
    return;
  }
  updateMarkDrag(e);
});

function updateMarkDrag(e: PointerEvent): void {
  const pointer = activePointer;
  if (!pointer || gameOver || isCleared || isLoadingPuzzle) return;
  const { r, c } = pointer;
  const dx = e.clientX - pointer.x;
  const dy = e.clientY - pointer.y;
  if (!pointer.moved && dx * dx + dy * dy > 64) {
    pointer.moved = true;
    commitPendingTap();
    if (stateGrid[r][c] !== PLACED) {
      beginMarkDrag(r, c, stateGrid[r][c] === EXCLUDED ? UNKNOWN : EXCLUDED);
    }
  }
  if (!isDraggingMark) return;
  const target = getCellFromPoint(e.clientX, e.clientY);
  if (target) {
    if (lastDragCell) {
      for (const cell of cellsAlongDrag(lastDragCell, target)) {
        applyMarkDragCell(cell.r, cell.c);
        if (!isDraggingMark) break;
      }
    } else {
      applyMarkDragCell(target.r, target.c);
    }
  }
  lastDragCell = isDraggingMark ? target : null;
}

// End the pointer interaction; a drag that added x marks may now force Auto Pekoras.
// The chain never starts mid-drag, so the player is not interrupted.
function finishMarkDragPointer(): void {
  const endedWithCrosses = isDraggingMark && dragTargetValue === EXCLUDED && dragMarkedAny;
  resetPointer();
  if (endedWithCrosses && !gameOver && !isCleared) {
    startAutoAssist({ chain: true, holdMs: ASSIST_TIMING.crossLeadMs });
  }
}

function resetPointer(): void {
  if (activePointer?.doubleTap) commitPendingTap();
  activePointer = null;
  isDraggingMark = false;
  dragMarkedAny = false;
  lastDragCell = null;
  draggedCells.clear();
}

function finishPointerInteraction(e: PointerEvent): void {
  const pointer = activePointer;
  if (!pointer || e.pointerId !== pointer.id) return;
  const { r, c } = pointer;
  if (e.type === "lostpointercapture" && e.target !== cellEls[r][c]) return;
  if (e.type === "pointerup") updateMarkDrag(e);
  const target = e.type === "pointerup" && !pointer.moved
    ? getCellFromPoint(e.clientX, e.clientY)
    : null;
  const tapped = target?.r === r && target.c === c && !gameOver && !isCleared && !isLoadingPuzzle;
  const doubleTap = tapped && pointer.doubleTap && pendingTap !== null;
  if (doubleTap) clearPendingTap();
  finishMarkDragPointer();
  if (!tapped) return;
  if (doubleTap) {
    togglePekoraAt(r, c);
  } else {
    pendingTap = { r, c, releasedAt: e.timeStamp, timer: setTimeout(commitPendingTap, DOUBLE_TAP_MS) };
  }
}

clearActionsEl.addEventListener("pointerdown", (e) => {
  e.stopPropagation();
});
clearActionsEl.addEventListener("click", (e) => {
  e.stopPropagation();
});
clearShareBtnEl.addEventListener("click", (e) => {
  e.stopPropagation();
  if (!isCleared || isSweepingClear || isLoadingPuzzle) return;
  if (performance.now() - clearedAt < 450) return;
  void shareCurrentPuzzle(true);
});
clearNextBtnEl.addEventListener("click", (e) => {
  e.stopPropagation();
  if (!isCleared || isSweepingClear || isLoadingPuzzle) return;
  if (performance.now() - clearedAt < 450) return;
  void startNewPuzzle(currentDifficulty);
});

boardCardEl.addEventListener("click", (e) => {
  if (e.detail !== 0 && !pressedAfterClear) return;
  if ((e.target as HTMLElement | null)?.closest("#clearActions")) return;
  if (!isCleared || isLoadingPuzzle) return;
  if (isSweepingClear) {
    if (performance.now() - sweepStartedAt < 300) return;
    finishClearSweepNow();
    return;
  }
  if (performance.now() - clearedAt < 450) return;
  void startNewPuzzle(currentDifficulty);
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

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (isAutoAssistMenuOpen()) {
      setAutoAssistMenuOpen(false);
      autoAssistBtnEl.focus();
      return;
    }
    pendingConfirmAction = null;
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
hintLimitEl.value = String(hintLimit);
hintLimitEl.onchange = () => {
  hintLimit = Number(hintLimitEl.value);
  saveSetting(HINT_LIMIT_KEY, hintLimitEl.value);
  void requestHint();
};
hintBtnEl.onclick = () => toggleHelp("hint");
explainLastBtnEl.onclick = () => toggleHelp("explain");
document.getElementById("hintApplyBtn")!.onclick = () => applyActiveHint();
document.getElementById("hintCloseBtn")!.onclick = closeHelp;
document.getElementById("newPuzzleBtn")!.onclick = () => requestNewPuzzleWithConfirm(currentDifficulty);

const diffTabEls = Array.from(document.querySelectorAll<HTMLButtonElement>(".diff-tab"));
diffTabEls.forEach((btn, idx) => {
  btn.onclick = () => {
    const nextDiff = (btn.dataset.diff as Difficulty) || "normal";
    if (nextDiff === currentDifficulty) return;
    requestNewPuzzleWithConfirm(nextDiff);
  };
  btn.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % diffTabEls.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + diffTabEls.length) % diffTabEls.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = diffTabEls.length - 1;
    else return;
    e.preventDefault();
    diffTabEls.forEach((tab, i) => {
      tab.tabIndex = i === nextIdx ? 0 : -1;
    });
    diffTabEls[nextIdx]?.focus();
  });
});

const tutorialModal = document.getElementById("tutorialModal") as HTMLDivElement;
const menuModal = document.getElementById("menuModal") as HTMLDivElement;
const proofModal = document.getElementById("proofModal") as HTMLDivElement;
const aboutModal = document.getElementById("aboutModal") as HTMLDivElement;
const statsModal = document.getElementById("statsModal") as HTMLDivElement;
const confirmModal = document.getElementById("confirmModal") as HTMLDivElement;
const logicGuideModal = document.getElementById("logicGuideModal") as HTMLDivElement;

function openLogicGuide(focusLv?: number, from: "stats" | "tutorial" = "stats"): void {
  logicGuideReturnTarget = from;
  statsModal.classList.remove("open");
  tutorialModal.classList.remove("open");
  document.getElementById("logicGuideBackBtn")!.textContent =
    from === "tutorial" ? ui().guideBackTutorialBtn : ui().guideBackBtn;
  logicGuideModal.classList.add("open");
  const card = logicGuideModal.querySelector<HTMLElement>(".modal-card");
  if (card) card.scrollTop = 0;
  if (focusLv) {
    const sec = document.getElementById(`guideLv${focusLv}`);
    sec?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

document.getElementById("openLogicGuideBtn")!.onclick = () => openLogicGuide(undefined, "stats");
document.getElementById("tutorialLogicGuideBtn")!.onclick = () =>
  openLogicGuide(undefined, "tutorial");
document.getElementById("logicGuideBackBtn")!.onclick = () => {
  logicGuideModal.classList.remove("open");
  if (logicGuideReturnTarget === "tutorial") {
    tutorialModal.classList.add("open");
  } else {
    openStatsModal();
  }
};
document.getElementById("logicGuideCloseBtn")!.onclick = () =>
  logicGuideModal.classList.remove("open");

document.querySelectorAll<HTMLButtonElement>(".stats-lv-chip[data-guide-lv]").forEach((btn) => {
  btn.onclick = () => openLogicGuide(Number(btn.dataset.guideLv));
});

document.getElementById("confirmOkBtn")!.onclick = () => {
  confirmModal.classList.remove("open");
  const action = pendingConfirmAction;
  pendingConfirmAction = null;
  if (action) action();
};
document.getElementById("confirmCancelBtn")!.onclick = () => {
  pendingConfirmAction = null;
  confirmModal.classList.remove("open");
};

scorePillBtnEl.onclick = () => openStatsModal();
document.getElementById("menuThemeBtn")!.onclick = () => {
  setColorTheme(colorTheme === "pastel" ? "cud" : "pastel");
};
document.getElementById("menuPatternBtn")!.onclick = () => {
  setPatternMode(!patternMode);
};
document.getElementById("statsCloseBtn")!.onclick = () => statsModal.classList.remove("open");

document.getElementById("helpBtn")!.onclick = () => tutorialModal.classList.add("open");
document.getElementById("menuBtn")!.onclick = () => menuModal.classList.add("open");
document.getElementById("menuCloseBtn")!.onclick = () => menuModal.classList.remove("open");
document.getElementById("menuShareBtn")!.onclick = () => {
  menuModal.classList.remove("open");
  void shareCurrentPuzzle(false);
};
document.getElementById("menuProofBtn")!.onclick = () => {
  menuModal.classList.remove("open");
  openProofModal();
};
document.getElementById("menuAboutBtn")!.onclick = () => {
  menuModal.classList.remove("open");
  aboutModal.classList.add("open");
};
document.getElementById("aboutBtn")!.onclick = () => aboutModal.classList.add("open");
document.getElementById("langToggleBtn")!.onclick = () => {
  setLanguage(currentLang === "ja" ? "en" : "ja");
};
document.getElementById("menuLangBtn")!.onclick = () => {
  setLanguage(currentLang === "ja" ? "en" : "ja");
};
document.getElementById("aboutCloseBtn")!.onclick = () => aboutModal.classList.remove("open");
document.getElementById("closeTutorialBtn")!.onclick = () => tutorialModal.classList.remove("open");
document.getElementById("proofCloseBtn")!.onclick = () => proofModal.classList.remove("open");

const shell = document.querySelector<HTMLElement>(".app-shell")!;
let returnFocus: HTMLElement | null = null;
const dialogObserver = new MutationObserver(() => {
  const open = document.querySelector<HTMLElement>(".modal-backdrop.open");
  if (open) {
    if (open.contains(document.activeElement)) return;
    if (!shell.inert) returnFocus = document.activeElement as HTMLElement | null;
    shell.inert = true;
    open.tabIndex = -1;
    open.focus({ preventScroll: true });
  } else {
    shell.inert = false;
    returnFocus?.focus({ preventScroll: true });
    returnFocus = null;
  }
});

for (const modal of [
  tutorialModal,
  menuModal,
  proofModal,
  aboutModal,
  statsModal,
  confirmModal,
  logicGuideModal,
]) {
  dialogObserver.observe(modal, { attributes: true, attributeFilter: ["class"] });
  modal.addEventListener("click", (e) => {
    if (e.target === modal) {
      modal.classList.remove("open");
      if (modal === confirmModal) pendingConfirmAction = null;
    }
  });
}

declare global {
  interface Window {
    __pekopuzzle: {
      getPuzzle: () => VerifiedPuzzle | null;
      getState: () => {
        difficulty: Difficulty;
        lives: number;
        gameOver: boolean;
        isCleared: boolean;
        isSweepingClear: boolean;
        elapsedMs: number;
        placedCount: number;
        clearStyle: ClearStyle | null;
        hasHint: boolean;
        hasExplanation: boolean;
        canExplainLast: boolean;
        totalPoints: number;
        rankTitle: string;
        isLoading: boolean;
        colorTheme: ColorTheme;
        patternMode: boolean;
        autoExclude: boolean;
        autoPlace: boolean;
        isAutoAssisting: boolean;
        language: Lang;
      };
      startNewPuzzle: (diff?: Difficulty) => Promise<void>;
      getShareUrl: () => string | null;
      shareCurrentPuzzle: (fromClearOverlay?: boolean) => Promise<void>;
      requestHint: () => Promise<void>;
      requestExplainLastMove: () => Promise<void>;
      applyActiveHint: () => void;
      toggleExcludeAt: (r: number, c: number) => void;
      togglePekoraAt: (r: number, c: number) => void;
      setColorTheme: (theme: ColorTheme) => void;
      setPatternMode: (on: boolean) => void;
      setAutoExclude: (on: boolean) => void;
      setAutoPlace: (on: boolean) => void;
      setLanguage: (lang: Lang) => void;
    };
  }
}

window.__pekopuzzle = {
  getPuzzle: () => puzzle,
  getState: () => ({
    difficulty: currentDifficulty,
    lives,
    gameOver,
    isCleared,
    isSweepingClear,
    elapsedMs: lastClearSummary ? lastClearSummary.elapsedMs : getElapsedSolveMs(),
    placedCount: countPlaced(),
    clearStyle: lastClearSummary ? lastClearSummary.clearStyle : null,
    hasHint: helpPanel?.kind === "hint" && Boolean(helpPanel.hint),
    hasExplanation: helpPanel?.kind === "explain" && Boolean(helpPanel.explanation),
    canExplainLast: Boolean(lastMove),
    totalPoints: scores.value.totalPoints,
    rankTitle: getRankInfo(scores.value.totalPoints, currentLang).title,
    isLoading: isLoadingPuzzle,
    colorTheme,
    patternMode,
    autoExclude: autoExcludeOnPlace,
    autoPlace: autoPlaceOnBasic,
    isAutoAssisting: autoAssist.active,
    language: currentLang,
  }),
  startNewPuzzle,
  getShareUrl: () => (puzzle ? getBoardShareUrl(puzzle) : null),
  shareCurrentPuzzle,
  requestHint,
  requestExplainLastMove,
  applyActiveHint,
  toggleExcludeAt,
  togglePekoraAt,
  setColorTheme,
  setPatternMode,
  setAutoExclude,
  setAutoPlace,
  setLanguage,
};

initStaticIcons();
setActiveColorTheme(colorTheme);
autoExcludeToggleEl.checked = autoExcludeOnPlace;
autoPlaceToggleEl.checked = autoPlaceOnBasic;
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
applyLanguageUI();
updateScorePill(false);
void loadInitialPuzzle();
