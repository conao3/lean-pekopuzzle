import "./styles.css";
import "./debugApi.ts";
import { autoAssist, initAssistMenu } from "./assistController.ts";
import { countPlaced, getElapsedSolveMs } from "./boardStatus.ts";
import { initChainEffects } from "./chainEffects.ts";
import {
  applyActiveHint,
  loadInitialPuzzle,
  requestExplainLastMove,
  requestHint,
  startNewPuzzle,
  toggleExcludeAt,
  togglePekoraAt,
} from "./game.ts";
import { getRankInfo, setActiveColorTheme } from "./generator.ts";
import { applyLanguageUI, setLanguage } from "./language.ts";
import { initModals } from "./modals.ts";
import { initPointer, initShortcuts } from "./pointer.ts";
import { initProgressUi, updateScorePill } from "./progressUi.ts";
import { initStaticIcons } from "./render.ts";
import { setAutoExclude, setAutoPlace, setColorTheme, setPatternMode } from "./settings.ts";
import { getBoardShareUrl, shareCurrentPuzzle } from "./share.ts";
import { scores, state } from "./state.ts";

initProgressUi();
initChainEffects();
initPointer();
initShortcuts();
initModals();

window.__pekopuzzle = {
  getPuzzle: () => state.puzzle,
  getState: () => ({
    difficulty: state.currentDifficulty,
    lives: state.lives,
    gameOver: state.gameOver,
    isCleared: state.isCleared,
    isSweepingClear: state.isSweepingClear,
    elapsedMs: state.lastClearSummary ? state.lastClearSummary.elapsedMs : getElapsedSolveMs(),
    placedCount: countPlaced(),
    clearStyle: state.lastClearSummary ? state.lastClearSummary.clearStyle : null,
    hasHint: state.helpPanel?.kind === "hint" && Boolean(state.helpPanel.hint),
    hasExplanation: state.helpPanel?.kind === "explain" && Boolean(state.helpPanel.explanation),
    canExplainLast: Boolean(state.lastMove),
    totalPoints: scores.value.totalPoints,
    rankTitle: getRankInfo(scores.value.totalPoints, state.currentLang).title,
    isLoading: state.isLoadingPuzzle,
    colorTheme: state.colorTheme,
    patternMode: state.patternMode,
    autoExclude: state.autoExcludeOnPlace,
    autoPlace: state.autoPlaceOnBasic,
    isAutoAssisting: autoAssist.active,
    language: state.currentLang,
  }),
  startNewPuzzle,
  getShareUrl: () => (state.puzzle ? getBoardShareUrl(state.puzzle) : null),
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
setActiveColorTheme(state.colorTheme);
initAssistMenu();
applyLanguageUI();
updateScorePill(false);
void loadInitialPuzzle();
