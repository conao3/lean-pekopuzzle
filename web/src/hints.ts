// Player-facing hint formatting built on the Lean-verified deduction engine (see generator.ts).
// All localized templates live in i18n.ts.

import { getActiveColorTheme, type HumanHint } from "./generator.ts";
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
  /** Deduction level (1-4), or null for a non-deduction nudge */
  level: number | null;
  message: string;
  applyLabel: string;
}

function localizedRegionName(idx: number, lang: Lang): string | undefined {
  return UI_STRINGS[lang].regionNames[getActiveColorTheme()][idx];
}

function groupLabel(g: Pekopuzzle_ApiGroup, n: number, lang: Lang): string {
  const kind = Number(g.kind);
  const idx = Number(g.idx);
  if (kind === 0) return formatRowLabel(idx, lang);
  if (kind === 1) return formatColLabel(idx, n, lang);
  return UI_STRINGS[lang].hints.regionGroup(localizedRegionName(idx, lang), idx);
}

function relationKind(fr: number, fc: number, r: number, c: number): RelationKind {
  if (Math.abs(fr - r) <= 1 && Math.abs(fc - c) <= 1) {
    return fr !== r && fc !== c ? "diag" : "ortho";
  }
  if (fr === r) return "row";
  if (fc === c) return "col";
  return "region";
}

export function describeHint(hint: HumanHint, regionGrid: number[][], lang: Lang = "en"): HintView {
  const [r, c] = hint.target;
  const coord = formatCoordForLang(r, c, regionGrid.length, lang);
  const h = UI_STRINGS[lang].hints;
  const here = h.highlightedCell(coord);

  if (hint.kind === "mistakeX" || !hint.action) {
    return { level: null, ...h.mistake(here) };
  }

  return describeAction(hint.action, regionGrid, here, lang);
}

/** Friendly wording for one deduction step. `here` is how the target cell is referred to. */
export function describeAction(
  act: Pekopuzzle_ApiAction,
  regionGrid: number[][],
  here?: string,
  lang: Lang = "en",
): HintView {
  const n = regionGrid.length;
  const r = Number(act.targetRow);
  const c = Number(act.targetCol);
  const targetLabel = here ?? formatCoordForLang(r, c, n, lang);
  const groupName = (g: Pekopuzzle_ApiGroup) => groupLabel(g, n, lang);
  const rule = Number(act.rule);
  const level = Number(act.level);
  const g1 = act.groups1[0];
  const g2 = act.groups2[0];
  const h = UI_STRINGS[lang].hints;

  if (rule === 0) {
    return { level, ...h.forced(g1 ? groupName(g1) : undefined, targetLabel) };
  }

  if (rule === 1) {
    const fr = Number(act.fromRow);
    const fc = Number(act.fromCol);
    const fromCoord = formatCoordForLang(fr, fc, n, lang);
    const rel = h.relation(relationKind(fr, fc, r, c), localizedRegionName(regionGrid[r][c], lang));
    return { level, ...h.conflict(fromCoord, rel, targetLabel) };
  }

  if (rule === 2) {
    return {
      level,
      ...h.lockedLine(g1 ? groupName(g1) : undefined, g2 ? groupName(g2) : undefined, targetLabel),
    };
  }

  if (rule === 3) {
    return { level, ...h.touching(g1 ? groupName(g1) : undefined, targetLabel) };
  }

  const s1 = h.joinList(act.groups1.map(groupName));
  const s2 = h.joinList(act.groups2.map(groupName));
  return { level, ...h.hallGroup(s1, s2, act.groups1.length, targetLabel) };
}
