// Mutable state shared by the UI modules, and the services they talk to.
import type {
  ClearStyle,
  ColorTheme,
  Difficulty,
  HumanHint,
  LastPlayerMove,
  MoveExplanation,
  VerifiedPuzzle,
} from "./generator.ts";
import { UI_STRINGS, detectInitialLang, type Lang } from "./i18n.ts";
import { LogicWorkerClient } from "./logicClient.ts";
import { MoveHistory } from "./moveHistory.ts";
import {
  loadAutoExclude,
  loadAutoPlace,
  loadColorTheme,
  loadHintLimit,
  loadPatternMode,
} from "./preferences.ts";
import { ProgressStore } from "./progress.ts";
import { PuzzlePool } from "./puzzlePool.ts";

export const MAX_LIVES = 3;
export const puzzlePool = new PuzzlePool();
export const logicClient = new LogicWorkerClient();

export type HelpPanel =
  | { kind: "hint"; hint: HumanHint | null; pending: boolean; counted: boolean }
  | { kind: "explain"; explanation: MoveExplanation | null };

export const moveHistory = new MoveHistory<{ grid: number[][]; lastMove: LastPlayerMove | null }>();
export const scores = new ProgressStore(() => localStorage);

export function ui() {
  return UI_STRINGS[state.currentLang];
}

export function difficultyLabel(diff: Difficulty): string {
  return ui().difficultyLabels[diff];
}

export function themeLabel(theme: ColorTheme): string {
  return ui().themeLabels[theme];
}

interface UiState {
  currentDifficulty: Difficulty;
  puzzle: VerifiedPuzzle | null;
  cellEls: HTMLDivElement[][];
  isLoadingPuzzle: boolean;
  isSharedArrival: boolean;
  logicGuideReturnTarget: "stats" | "tutorial";
  pendingConfirmAction: (() => void) | null;
  stateGrid: number[][];
  wrongFlashGrid: boolean[][];
  lives: number;
  gameOver: boolean;
  isCleared: boolean;
  isSweepingClear: boolean;
  sweepStartedAt: number;
  clearedAt: number;
  colorTheme: ColorTheme;
  patternMode: boolean;
  autoExcludeOnPlace: boolean;
  autoPlaceOnBasic: boolean;
  currentLang: Lang;
  lastMistakeCell: { r: number; c: number } | null;
  lastMove: LastPlayerMove | null;
  hintLimit: number;
  helpPanel: HelpPanel | null;
  activeExplainStepIdx: number;
  popCellKey: string | null;
  settingError: boolean;
  scoredCells: Set<string>;
  puzzlePointsEarned: number;
  hintsUsedInPuzzle: number;
  lastClearSummary: {
    total: number;
    sweepPoints: number;
    difficulty: Difficulty;
    lives: number;
    hintsUsed: number;
    elapsedMs: number;
    clearStyle: ClearStyle;
  } | null;
  activePointer: {
    id: number;
    x: number;
    y: number;
    r: number;
    c: number;
    moved: boolean;
    doubleTap: boolean;
  } | null;
  isDraggingMark: boolean;
  pendingTap: {
    r: number;
    c: number;
    releasedAt: number;
    timer: ReturnType<typeof setTimeout>;
  } | null;
}

export const state: UiState = {
  currentDifficulty: "normal",
  puzzle: null,
  cellEls: [],
  isLoadingPuzzle: false,
  isSharedArrival: false,
  logicGuideReturnTarget: "stats",
  pendingConfirmAction: null,
  stateGrid: [],
  wrongFlashGrid: [],
  lives: MAX_LIVES,
  gameOver: false,
  isCleared: false,
  isSweepingClear: false,
  sweepStartedAt: 0,
  clearedAt: 0,
  colorTheme: loadColorTheme(),
  patternMode: loadPatternMode(),
  autoExcludeOnPlace: loadAutoExclude(),
  autoPlaceOnBasic: loadAutoPlace(),
  currentLang: detectInitialLang(),
  lastMistakeCell: null,
  lastMove: null,
  hintLimit: loadHintLimit(),
  helpPanel: null,
  activeExplainStepIdx: 0,
  popCellKey: null,
  settingError: false,
  scoredCells: new Set<string>(),
  puzzlePointsEarned: 0,
  hintsUsedInPuzzle: 0,
  lastClearSummary: null,
  activePointer: null,
  isDraggingMark: false,
  pendingTap: null,
};
