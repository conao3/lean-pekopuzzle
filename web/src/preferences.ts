// Storage keys of display and assist preferences, and their initial values.
import type { ColorTheme } from "./generator.ts";

export const PATTERN_MODE_KEY = "lean-pekopuzzle-pattern-v1";
export const COLOR_THEME_KEY = "lean-pekopuzzle-theme-v1";
export const AUTO_EXCLUDE_KEY = "pekopuzzle.autoExclude.v1";
export const AUTO_PLACE_KEY = "pekopuzzle.autoPlace.v1";
export const HINT_LIMIT_KEY = "pekopuzzle.hintLimit.v1";

export function loadColorTheme(): ColorTheme {
  try {
    return localStorage.getItem(COLOR_THEME_KEY) === "cud" ? "cud" : "pastel";
  } catch {
    return "pastel";
  }
}

export function loadPatternMode(): boolean {
  try {
    return localStorage.getItem(PATTERN_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

export function loadHintLimit(): number {
  try {
    const level = Number(localStorage.getItem(HINT_LIMIT_KEY));
    if (Number.isInteger(level) && level >= 1 && level <= 5) return level;
  } catch {
    return 5;
  }
  return 5;
}

export function loadAutoExclude(): boolean {
  try {
    return localStorage.getItem(AUTO_EXCLUDE_KEY) === "1";
  } catch {
    return false;
  }
}

export function loadAutoPlace(): boolean {
  try {
    return localStorage.getItem(AUTO_PLACE_KEY) === "1";
  } catch {
    return false;
  }
}
