// Player-facing hint formatting built on the Lean-verified deduction engine (see generator.ts).
// All localized templates live in i18n.ts.

import {
  getActiveColorTheme,
  type ColorTheme,
  type HumanHint,
  type MoveExplanation,
} from "./generator.ts";
import {
  formatCoordForLang,
  formatColLabel,
  formatRowLabel,
  UI_STRINGS,
  type Lang,
  type RelationKind,
} from "./i18n.ts";
import type { Pekopuzzle_ApiAction, Pekopuzzle_ApiGroup } from "./_lean/Pekopuzzle/Api.ts";

export interface HintView {
  /** Short technique name shown in the pill, e.g. "Locked Line" */
  tag: string;
  /** Deduction level (1-5), or null for a non-deduction nudge */
  level: number | null;
  message: string;
  applyLabel: string;
  legend: string;
}

function localizedRegionName(
  idx: number,
  lang: Lang,
  colorTheme: ColorTheme,
): string | undefined {
  return UI_STRINGS[lang].regionNames[colorTheme][idx];
}

function groupLabel(
  g: Pekopuzzle_ApiGroup,
  n: number,
  lang: Lang,
  colorTheme: ColorTheme,
): string {
  const { kind } = g;
  const idx = Number(g.idx);
  if (kind === "row") return formatRowLabel(idx, lang);
  if (kind === "col") return formatColLabel(idx, n, lang);
  if (kind === "box2") {
    const idx2 = Number(g.idx2 ?? 0);
    const tl = formatCoordForLang(idx, idx2, n, lang);
    const br = formatCoordForLang(Math.min(n - 1, idx + 1), Math.min(n - 1, idx2 + 1), n, lang);
    return UI_STRINGS[lang].hints.box2Group(tl, br);
  }
  return UI_STRINGS[lang].hints.regionGroup(localizedRegionName(idx, lang, colorTheme), idx);
}

function relationKind(fr: number, fc: number, r: number, c: number): RelationKind {
  if (Math.abs(fr - r) <= 1 && Math.abs(fc - c) <= 1) {
    return fr !== r && fc !== c ? "diag" : "ortho";
  }
  if (fr === r) return "row";
  if (fc === c) return "col";
  return "region";
}

export interface MoveExplanationView {
  tag: string;
  level: number | null;
  legend: string;
  message: string;
  steps: { level: number; message: string }[];
  canRemoveMistake: boolean;
  removeLabel: string;
}

export function describeMoveExplanation(
  exp: MoveExplanation,
  regionGrid: number[][],
  lang: Lang = "en",
  colorTheme: ColorTheme = getActiveColorTheme(),
): MoveExplanationView {
  const n = regionGrid.length;
  const coord = formatCoordForLang(exp.move.r, exp.move.c, n, lang);
  const ex = UI_STRINGS[lang].explain;
  const markName = exp.move.mark === 1 ? ex.markPlace : ex.markExclude;

  if (exp.kind === "mistakeX") {
    return {
      level: null,
      legend: "",
      steps: [],
      canRemoveMistake: true,
      ...ex.mistake(coord),
    };
  }

  if (exp.kind === "undetermined" || exp.steps.length === 0) {
    return {
      level: null,
      legend: "",
      steps: [],
      canRemoveMistake: false,
      removeLabel: "",
      ...ex.undetermined(coord, markName),
    };
  }

  if (exp.kind === "direct" && exp.steps.length === 1) {
    const step = exp.steps[0];
    const stepView = describeAction(step.action, regionGrid, coord, lang, 1, colorTheme);
    const isPlace = step.action.rule === "placeSingle";
    return {
      tag: ex.directTag(stepView.tag),
      level: stepView.level,
      legend: isPlace ? ex.legendPlace : ex.legendExclude,
      message: ex.directMessage(coord, markName, stepView.message),
      steps: [],
      canRemoveMistake: false,
      removeLabel: "",
    };
  }

  const renderedSteps = exp.steps.map((s) => {
    const stepView = describeAction(s.action, regionGrid, undefined, lang, 1, colorTheme);
    return { level: stepView.level ?? 1, message: stepView.message };
  });
  return {
    tag: ex.chainTag,
    level: exp.level,
    legend: ex.legendChain,
    message: ex.chainMessage(coord, markName, renderedSteps.length),
    steps: renderedSteps,
    canRemoveMistake: false,
    removeLabel: "",
  };
}

export function describeHint(
  hint: HumanHint,
  regionGrid: number[][],
  lang: Lang = "en",
  colorTheme: ColorTheme = getActiveColorTheme(),
): HintView {
  const [r, c] = hint.targets[0];
  const count = hint.targets.length;
  const coord = formatCoordForLang(r, c, regionGrid.length, lang);
  const h = UI_STRINGS[lang].hints;
  const here = count > 1 ? h.highlightedCells(count) : h.highlightedCell(coord);

  if (hint.kind === "mistakeX") {
    return { level: null, legend: "", ...h.mistake(here) };
  }

  return describeAction(hint.action, regionGrid, here, lang, count, colorTheme);
}

/** Friendly wording for one deduction step (single or batched targets). */
export function describeAction(
  act: Pekopuzzle_ApiAction,
  regionGrid: number[][],
  here?: string,
  lang: Lang = "en",
  targetCount = 1,
  colorTheme: ColorTheme = getActiveColorTheme(),
): HintView {
  const n = regionGrid.length;
  const r = Number(act.targetRow);
  const c = Number(act.targetCol);
  const targetLabel = here ?? formatCoordForLang(r, c, n, lang);
  const groupName = (g: Pekopuzzle_ApiGroup) => groupLabel(g, n, lang, colorTheme);
  const { rule } = act;
  const level = Number(act.level);
  const g1 = act.groups1[0];
  const g2 = act.groups2[0];
  const h = UI_STRINGS[lang].hints;

  if (rule === "placeSingle") {
    return {
      level,
      legend: h.legendPlace,
      ...h.forced(g1 ? groupName(g1) : undefined, targetLabel),
    };
  }

  if (rule === "excludeConflict") {
    const fr = Number(act.fromRow);
    const fc = Number(act.fromCol);
    const fromCoord = formatCoordForLang(fr, fc, n, lang);
    const rel = h.relation(
      relationKind(fr, fc, r, c),
      localizedRegionName(regionGrid[r][c], lang, colorTheme),
    );
    return {
      level,
      legend: h.legendExclude,
      ...h.conflict(fromCoord, rel, targetLabel, targetCount),
    };
  }

  if (rule === "groupContainment") {
    return {
      level,
      legend: h.legendExclude,
      ...h.lockedLine(
        g1 ? groupName(g1) : undefined,
        g2 ? groupName(g2) : undefined,
        targetLabel,
        targetCount,
      ),
    };
  }

  if (rule === "commonNeighbor") {
    return {
      level,
      legend: h.legendExclude,
      ...h.touching(g1 ? groupName(g1) : undefined, targetLabel, targetCount),
    };
  }

  if (rule === "commonConflict") {
    return {
      level,
      legend: h.legendExclude,
      ...h.commonConflict(g1 ? groupName(g1) : undefined, targetLabel, targetCount),
    };
  }

  const s1 = h.joinList(act.groups1.map(groupName));
  const s2 = h.joinList(act.groups2.map(groupName));
  if (rule === "subsetExclusion") {
    return {
      level,
      legend: h.legendExclude,
      ...h.hallGroup(s1, s2, act.groups1.length, targetLabel, targetCount),
    };
  }

  return {
    level,
    legend: h.legendExclude,
    ...h.mixedHall(s1, s2, act.groups1.length, targetLabel, targetCount),
  };
}
