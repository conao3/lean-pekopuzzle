import type { ClearStyle, ColorTheme, Difficulty, VerifiedPuzzle } from "./generator.ts";
import type { Lang } from "./i18n.ts";

// `window.__pekopuzzle`: the inspection and automation surface used by browser checks.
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
