// Player-facing hint wording. The deduction itself comes from the Lean-verified
// engine (see generator.ts); this module only turns it into friendly Japanese.

import { getRegionMeta, formatShogiCoord, rowToDan, colToSuji, type HumanHint } from "./generator.ts";
import type { Pekopuzzle_ApiAction, Pekopuzzle_ApiGroup } from "./_lean/Pekopuzzle/Api.ts";

export interface HintView {
  /** Short technique name shown in the pill, e.g. "しぼりこみ" */
  tag: string;
  /** Deduction level (1-4), or null for a non-deduction nudge */
  level: number | null;
  message: string;
  applyLabel: string;
}

// Coordinates follow the shogi-style notation defined in generator.ts (筋 = column, 段 = row).
function groupLabel(g: Pekopuzzle_ApiGroup, n: number): string {
  const kind = Number(g.kind);
  const idx = Number(g.idx);
  if (kind === 0) return `${rowToDan(idx)}段`;
  if (kind === 1) return `${colToSuji(idx, n)}筋`;
  const meta = getRegionMeta(idx);
  return meta ? `${meta.name}エリア` : `エリア${idx + 1}`;
}

function relationLabel(regionGrid: number[][], fr: number, fc: number, r: number, c: number): string {
  if (Math.abs(fr - r) <= 1 && Math.abs(fc - c) <= 1) {
    return fr !== r && fc !== c ? "のナナメとなり" : "のすぐとなり";
  }
  if (fr === r) return "と同じ段";
  if (fc === c) return "と同じ筋";
  const meta = getRegionMeta(regionGrid[r][c]);
  return meta ? `と同じ${meta.name}エリア` : "と同じエリア";
}

export function describeHint(hint: HumanHint, regionGrid: number[][]): HintView {
  const [r, c] = hint.target;
  const here = `光っているマス（${formatShogiCoord(r, c, regionGrid.length)}）`;

  if (hint.kind === "mistakeX" || !hint.action) {
    return {
      tag: "みなおし",
      level: null,
      message: `${here}の × を外してみましょう。ここにはぺこらがいます。`,
      applyLabel: "× を外す",
    };
  }

  return describeAction(hint.action, regionGrid, here);
}

/** Friendly wording for one deduction step. `here` is how the target cell is referred to. */
export function describeAction(
  act: Pekopuzzle_ApiAction,
  regionGrid: number[][],
  here = formatShogiCoord(Number(act.targetRow), Number(act.targetCol), regionGrid.length),
): HintView {
  const n = regionGrid.length;
  const groupName = (g: Pekopuzzle_ApiGroup) => groupLabel(g, n);
  const r = Number(act.targetRow);
  const c = Number(act.targetCol);
  const rule = Number(act.rule);
  const level = Number(act.level);
  const g1 = act.groups1[0];
  const g2 = act.groups2[0];

  if (rule === 0) {
    return {
      tag: "ここで決まり",
      level,
      message: `${g1 ? groupName(g1) : "このエリア"}で空いているのは、${here}だけ。ここにぺこらがいます！`,
      applyLabel: "ぺこらを置く",
    };
  }

  if (rule === 1) {
    const fr = Number(act.fromRow);
    const fc = Number(act.fromCol);
    return {
      tag: "ぺこらのまわり",
      level,
      message: `${formatShogiCoord(fr, fc, n)} のぺこら${relationLabel(regionGrid, fr, fc, r, c)}なので、${here}には置けません。`,
      applyLabel: "× をつける",
    };
  }

  if (rule === 2) {
    const a = g1 ? groupName(g1) : "";
    const b = g2 ? groupName(g2) : "";
    return {
      tag: "しぼりこみ",
      level,
      message: `${a}のぺこらは、必ず${b}のどこかに入ります。だから${b}のほかのマス、${here}には置けません。`,
      applyLabel: "× をつける",
    };
  }

  if (rule === 3) {
    return {
      tag: "となり合い",
      level,
      message: `${here}に置くと、${g1 ? groupName(g1) : "あるエリア"}で置けるマスがなくなってしまいます。だからここには置けません。`,
      applyLabel: "× をつける",
    };
  }

  const s1 = act.groups1.map(groupName).join("・");
  const s2 = act.groups2.map(groupName).join("・");
  return {
    tag: "組み合わせ",
    level,
    message: `${s1}のぺこら${act.groups1.length}人は、みんな${s2}の中に入ります。それで満員になるので、${here}には置けません。`,
    applyLabel: "× をつける",
  };
}
