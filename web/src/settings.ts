// Apply and save display and assist preferences.
import { startAutoPlaceOnCurrentBoard, updateAutoAssistSummary } from "./assistController.ts";
import { autoExcludeToggleEl, autoPlaceToggleEl, boardEl } from "./dom.ts";
import { setActiveColorTheme, type ColorTheme } from "./generator.ts";
import {
  AUTO_EXCLUDE_KEY,
  AUTO_PLACE_KEY,
  COLOR_THEME_KEY,
  PATTERN_MODE_KEY,
} from "./preferences.ts";
import { updateSaveWarning } from "./progressUi.ts";
import { render } from "./render.ts";
import { state, themeLabel, ui } from "./state.ts";

export function saveSetting(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    state.settingError = true;
    updateSaveWarning();
  }
}

export function setColorTheme(theme: ColorTheme): void {
  state.colorTheme = theme;
  setActiveColorTheme(theme);
  saveSetting(COLOR_THEME_KEY, theme);
  boardEl.classList.toggle("theme-cud", theme === "cud");
  const btn = document.getElementById("menuThemeBtn");
  if (btn) {
    btn.textContent = ui().menuThemeLabel(themeLabel(theme));
  }
  if (state.puzzle) render();
}

export function setPatternMode(on: boolean): void {
  state.patternMode = on;
  saveSetting(PATTERN_MODE_KEY, on ? "1" : "0");
  boardEl.classList.toggle("pattern-mode", on);
  const btn = document.getElementById("menuPatternBtn");
  if (btn) {
    btn.textContent = ui().menuPatternLabel(on);
  }
}

export function setAutoExclude(on: boolean): void {
  state.autoExcludeOnPlace = on;
  saveSetting(AUTO_EXCLUDE_KEY, on ? "1" : "0");
  autoExcludeToggleEl.checked = on;
  updateAutoAssistSummary();
}

export function setAutoPlace(on: boolean, applyToBoard = true): void {
  const wasOn = state.autoPlaceOnBasic;
  state.autoPlaceOnBasic = on;
  saveSetting(AUTO_PLACE_KEY, on ? "1" : "0");
  autoPlaceToggleEl.checked = on;
  updateAutoAssistSummary();
  if (on && !wasOn && applyToBoard) startAutoPlaceOnCurrentBoard();
}
