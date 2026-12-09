// Player-facing hint wording (Japanese & English). The deduction itself comes
// from the Lean-verified engine (see generator.ts).

import { getRegionMeta, type HumanHint } from "./generator.ts";
import { formatCoordForLang, formatColLabel, formatRowLabel, type Lang } from "./i18n.ts";
import type { Pekopuzzle_ApiAction, Pekopuzzle_ApiGroup } from "./_lean/Pekopuzzle/Api.ts";

export interface HintView {
  /** Short technique name shown in the pill, e.g. "絞り込み" / "Locked Line" */
  tag: string;
  /** Deduction level (1-4), or null for a non-deduction nudge */
  level: number | null;
  message: string;
  applyLabel: string;
}

function groupLabel(g: Pekopuzzle_ApiGroup, n: number, lang: Lang): string {
  const kind = Number(g.kind);
  const idx = Number(g.idx);
  if (kind === 0) return formatRowLabel(idx, lang);
  if (kind === 1) return formatColLabel(idx, n, lang);
  const meta = getRegionMeta(idx);
  if (lang === "en") {
    return meta ? `the ${meta.nameEn} region` : `region ${idx + 1}`;
  }
  return meta ? `${meta.name}エリア` : `エリア${idx + 1}`;
}

function relationLabelJa(regionGrid: number[][], fr: number, fc: number, r: number, c: number): string {
  if (Math.abs(fr - r) <= 1 && Math.abs(fc - c) <= 1) {
    return fr !== r && fc !== c ? "の斜め隣" : "のすぐ隣";
  }
  if (fr === r) return "と同じ段";
  if (fc === c) return "と同じ筋";
  const meta = getRegionMeta(regionGrid[r][c]);
  return meta ? `と同じ${meta.name}エリア` : "と同じエリア";
}

function relationLabelEn(regionGrid: number[][], fr: number, fc: number, r: number, c: number): string {
  if (Math.abs(fr - r) <= 1 && Math.abs(fc - c) <= 1) {
    return fr !== r && fc !== c ? "diagonally adjacent to" : "directly next to";
  }
  if (fr === r) return "in the same row as";
  if (fc === c) return "in the same column as";
  const meta = getRegionMeta(regionGrid[r][c]);
  return meta ? `in the same ${meta.nameEn} region as` : "in the same region as";
}

function joinListEn(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

export function describeHint(hint: HumanHint, regionGrid: number[][], lang: Lang = "ja"): HintView {
  const [r, c] = hint.target;
  const coord = formatCoordForLang(r, c, regionGrid.length, lang);
  const here = lang === "en" ? `the highlighted cell (${coord})` : `光っているマス（${coord}）`;

  if (hint.kind === "mistakeX" || !hint.action) {
    if (lang === "en") {
      return {
        tag: "Double Check",
        level: null,
        message: `Remove × from ${here}. Pekora actually belongs there.`,
        applyLabel: "Remove ×",
      };
    }
    return {
      tag: "見直し",
      level: null,
      message: `${here}の × を外してください。ここにはぺこらがいます。`,
      applyLabel: "× を外す",
    };
  }

  return describeAction(hint.action, regionGrid, here, lang);
}

/** Friendly wording for one deduction step. `here` is how the target cell is referred to. */
export function describeAction(
  act: Pekopuzzle_ApiAction,
  regionGrid: number[][],
  here?: string,
  lang: Lang = "ja",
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

  if (lang === "en") {
    if (rule === 0) {
      const grp = g1 ? capitalize(groupName(g1)) : "This group";
      return {
        tag: "Forced",
        level,
        message: `${grp} has only ${targetLabel} left open. Pekora must go there.`,
        applyLabel: "Place Pekora",
      };
    }

    if (rule === 1) {
      const fr = Number(act.fromRow);
      const fc = Number(act.fromCol);
      const fromCoord = formatCoordForLang(fr, fc, n, lang);
      const rel = relationLabelEn(regionGrid, fr, fc, r, c);
      return {
        tag: "Around Pekora",
        level,
        message: `${capitalize(targetLabel)} is ${rel} the Pekora at ${fromCoord}, so it cannot have Pekora.`,
        applyLabel: "Mark ×",
      };
    }

    if (rule === 2) {
      const a = g1 ? groupName(g1) : "this group";
      const b = g2 ? groupName(g2) : "that line";
      return {
        tag: "Locked Line",
        level,
        message: `Pekora in ${a} must be inside ${b}, so ${targetLabel} (outside ${a} in ${b}) can be marked ×.`,
        applyLabel: "Mark ×",
      };
    }

    if (rule === 3) {
      const grp = g1 ? groupName(g1) : "a region";
      return {
        tag: "Touching",
        level,
        message: `Placing Pekora at ${targetLabel} would touch every remaining cell in ${grp}, leaving it with zero spots.`,
        applyLabel: "Mark ×",
      };
    }

    const s1 = joinListEn(act.groups1.map(groupName));
    const s2 = joinListEn(act.groups2.map(groupName));
    return {
      tag: "Hall Group",
      level,
      message: `All ${act.groups1.length} Pekoras from ${s1} must fit inside ${s2}, filling them completely so ${targetLabel} must be ×.`,
      applyLabel: "Mark ×",
    };
  }

  if (rule === 0) {
    return {
      tag: "ここで確定",
      level,
      message: `${g1 ? groupName(g1) : "このエリア"}で空いているのは、${targetLabel}だけです。ここにぺこらがいます。`,
      applyLabel: "ぺこらを置く",
    };
  }

  if (rule === 1) {
    const fr = Number(act.fromRow);
    const fc = Number(act.fromCol);
    return {
      tag: "ぺこらの周囲",
      level,
      message: `${formatCoordForLang(fr, fc, n, lang)} のぺこら${relationLabelJa(regionGrid, fr, fc, r, c)}なので、${targetLabel}には置けません。`,
      applyLabel: "× を付ける",
    };
  }

  if (rule === 2) {
    const a = g1 ? groupName(g1) : "";
    const b = g2 ? groupName(g2) : "";
    return {
      tag: "絞り込み",
      level,
      message: `${a}のぺこらは、必ず${b}のどこかに入ります。そのため${b}の他のマスである${targetLabel}には置けません。`,
      applyLabel: "× を付ける",
    };
  }

  if (rule === 3) {
    return {
      tag: "隣り合い",
      level,
      message: `${targetLabel}に置くと、${g1 ? groupName(g1) : "あるエリア"}で置けるマスがなくなります。そのためここには置けません。`,
      applyLabel: "× を付ける",
    };
  }

  const s1 = act.groups1.map(groupName).join("、");
  const s2 = act.groups2.map(groupName).join("、");
  return {
    tag: "組み合わせ",
    level,
    message: `${s1}のぺこら${act.groups1.length}人は、すべて${s2}の中に入ります。それで満員になるため、${targetLabel}には置けません。`,
    applyLabel: "× を付ける",
  };
}
