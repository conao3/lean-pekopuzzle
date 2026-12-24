// Auto assist: Auto x waves and basic-rule Auto Pekora chains.
// The forced Pekora comes from the Lean-verified `findBasicAutoPlaceFlat`; this module only
// sequences the steps in time. It has no DOM access, so tests can drive it with a fake clock.

import { Pekopuzzle, type Pekopuzzle_ApiGroupKind } from "./_lean/Pekopuzzle/Api.ts";
import { SIZE, UNKNOWN } from "./generator.ts";

export interface AssistCoord {
  r: number;
  c: number;
}

export interface AssistGroup {
  kind: Exclude<Pekopuzzle_ApiGroupKind, "box2">;
  idx: number;
}

export interface AutoPlaceStep extends AssistCoord {
  group: AssistGroup;
}

export interface AutoExcludeWave {
  delayMs: number;
  cells: AssistCoord[];
}

/**
 * Ask Lean for the next Pekora forced by the basic rules alone. Returns null unless the
 * target cell is still unknown and is the true solution cell, so a player's mistaken x can
 * never make Auto Pekora place a wrong Pekora.
 */
export function findBasicAutoPlaceStep(
  flatRegions: readonly number[],
  stateGrid: readonly (readonly number[])[],
  solutionCols: readonly number[],
): AutoPlaceStep | null {
  const act = Pekopuzzle.findBasicAutoPlaceFlat(SIZE, flatRegions, stateGrid.flat());
  if (!act || act.rule !== "placeSingle") return null;
  const r = Number(act.targetRow);
  const c = Number(act.targetCol);
  if (stateGrid[r]?.[c] !== UNKNOWN || solutionCols[r] !== c) return null;
  const g = act.groups1[0];
  if (!g || g.kind === "box2") return null;
  return { r, c, group: { kind: g.kind, idx: Number(g.idx) } };
}

/** Cells of a row, column, or region group. */
export function groupCellsOf(regionGrid: readonly (readonly number[])[], group: AssistGroup): AssistCoord[] {
  const cells: AssistCoord[] = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const inGroup =
        group.kind === "row" ? r === group.idx : group.kind === "col" ? c === group.idx : regionGrid[r][c] === group.idx;
      if (inGroup) cells.push({ r, c });
    }
  }
  return cells;
}

export const ASSIST_TIMING = {
  /** Manual or hint Pekora pop animation (pekoPop). */
  manualPopMs: 340,
  /** Pause after a manual x before the first Auto Pekora. */
  crossLeadMs: 110,
  /** Reason cue before an Auto Pekora lands when there is no previous Pekora to relay from. */
  cueMs: 200,
  /** Relay travel between neighboring cells; it grows smoothly with distance. */
  relayMinMs: 185,
  /** Relay travel across the whole board (corner to corner). */
  relayMaxMs: 285,
  /** Auto Pekora landing animation (pekoChainPop, the `--chain-place` CSS duration). */
  placeMs: 420,
  /**
   * From the last wave ring firing to the end of its x pop (240ms) plus a short settle, so the
   * next reason glow rises while the wave flash is still fading out.
   */
  waveTailMs: 240 + 50,
};

export type AssistTiming = typeof ASSIST_TIMING;

const MAX_RELAY_DIST = Math.hypot(SIZE - 1, SIZE - 1);

/**
 * Relay travel time from `prev` to `step`: `relayMinMs` for a neighboring cell, easing up to
 * `relayMaxMs` for the farthest corner, so short hops stay brisk and long hops can breathe.
 */
export function relayDurationMs(prev: AssistCoord, step: AssistCoord, timing: AssistTiming = ASSIST_TIMING): number {
  const dist = Math.hypot(step.r - prev.r, step.c - prev.c);
  const f = Math.min(1, Math.max(0, (dist - 1) / (MAX_RELAY_DIST - 1)));
  // Ease-out so the first few cells of distance add the most time.
  const k = 1 - (1 - f) * (1 - f);
  return Math.round(timing.relayMinMs + (timing.relayMaxMs - timing.relayMinMs) * k);
}

/**
 * Quadratic Bezier control point (grid units, cell centers at +0.5) for the relay arc from
 * `prev` to `step`. The bow grows with distance, leans upward on mostly horizontal hops and
 * outward from the board center on vertical ones, and alternates its depth by chain index so
 * consecutive hops never trace the same shape.
 */
export function relayControlPoint(prev: AssistCoord, step: AssistCoord, index: number): { x: number; y: number } {
  const x0 = prev.c + 0.5;
  const y0 = prev.r + 0.5;
  const x1 = step.c + 0.5;
  const y1 = step.r + 0.5;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy) || 1;
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  let nx = -dy / dist;
  let ny = dx / dist;
  const ox = mx - SIZE / 2;
  const oy = my - SIZE / 2;
  const olen = Math.hypot(ox, oy) || 1;
  const score = -ny + 0.6 * ((nx * ox + ny * oy) / olen);
  if (score < 0) {
    nx = -nx;
    ny = -ny;
  }
  const depth = index % 2 === 0 ? 0.86 : 1;
  const bend = Math.min(1.2, 0.12 + 0.2 * dist) * depth;
  const clamp = (v: number) => Math.min(SIZE - 0.15, Math.max(0.15, v));
  return { x: clamp(mx + nx * bend), y: clamp(my + ny * bend) };
}

export interface AutoAssistHost {
  autoExclude(): boolean;
  autoPlace(): boolean;
  /** False once the puzzle is cleared, lost, or being replaced. */
  canContinue(): boolean;
  findStep(): AutoPlaceStep | null;
  collectWaves(r: number, c: number): AutoExcludeWave[];
  /** Fire every wave whose delay has elapsed, removing it from `waves`. */
  applyWaves(waves: AutoExcludeWave[], elapsedMs: number, animate: boolean): void;
  /** Show why the step is forced (reason flash and relay) before it lands. */
  cueStep(step: AutoPlaceStep, index: number, prev: AssistCoord | null, now: number, leadMs: number): void;
  /** Per-frame visual progress of the current cue (relay spark). */
  updateCue(now: number): void;
  /** Place the Pekora; returns false when the cell can no longer take it. */
  landStep(step: AutoPlaceStep, index: number, animate: boolean): boolean;
  isCleared(): boolean;
  /** Called once when a run ends; the run is already detached, so starting or flushing is safe. */
  finish(result: { placed: number; cleared: boolean; animated: boolean }): void;
}

interface AssistRun {
  waves: AutoExcludeWave[];
  waveStart: number;
  waveEnd: number;
  holdUntil: number;
  chain: boolean;
  chainIndex: number;
  prev: AssistCoord | null;
  landing: { step: AutoPlaceStep; at: number } | null;
  clearPending: boolean;
  placed: number;
}

export interface AutoAssistStart {
  /** Start an Auto x wave from this Pekora right away (only when Auto x is on). */
  waveFrom?: AssistCoord | null;
  /** Look for basic-rule forced Pekoras (only when Auto Pekora is on). */
  chain: boolean;
  /** Earliest delay before the first Auto Pekora cue. */
  holdMs: number;
  /** Pekora the first relay starts from. */
  prev?: AssistCoord | null;
}

/**
 * One run at a time: waves, then cue, landing, landing animation, and the wave of each
 * Auto Pekora, strictly in sequence. Every phase is timed from the frame in which it
 * actually starts, so a long frame can delay a phase but never merges two landings.
 */
export class AutoAssistSequencer {
  private readonly host: AutoAssistHost;
  private readonly timing: AssistTiming;
  private run: AssistRun | null = null;
  private flushing = false;

  constructor(host: AutoAssistHost, timing: AssistTiming = ASSIST_TIMING) {
    this.host = host;
    this.timing = timing;
  }

  get active(): boolean {
    return this.run !== null;
  }

  /** True while an Auto Pekora chain is in progress (not plain Auto x alone). */
  get isAutoPlacing(): boolean {
    return this.run !== null && (this.run.chain || this.run.placed > 0 || this.run.landing !== null);
  }

  /** Begin a run, completing any earlier one first. Returns true when frames are needed. */
  start(opts: AutoAssistStart, now: number): boolean {
    this.flush();
    if (!this.host.canContinue()) return false;
    const waves = opts.waveFrom && this.host.autoExclude() ? this.host.collectWaves(opts.waveFrom.r, opts.waveFrom.c) : [];
    // Auto x only adds marks that Lean's virtual conflict closure already treats as x,
    // so a chain that has no step now cannot gain one from the pending waves.
    const chain = opts.chain && this.host.autoPlace() && this.host.findStep() !== null;
    if (!waves.length && !chain) return false;
    this.run = {
      waves,
      waveStart: now,
      waveEnd: this.waveEnd(waves, now),
      holdUntil: now + opts.holdMs,
      chain,
      chainIndex: 0,
      prev: opts.prev ?? null,
      landing: null,
      clearPending: false,
      placed: 0,
    };
    return true;
  }

  /** Advance one animation frame. Returns true while more frames are needed. */
  tick(now: number): boolean {
    const run = this.run;
    if (!run) return false;
    if (run.waves.length && now >= run.waveStart) {
      this.host.applyWaves(run.waves, now - run.waveStart, true);
    }
    if (run.landing) {
      this.host.updateCue(now);
      if (now >= run.landing.at) this.land(run, now, true);
      return this.run === run;
    }
    if (run.waves.length || now < run.waveEnd || now < run.holdUntil) return true;
    if (!run.clearPending && run.chain && this.host.autoPlace() && this.host.canContinue()) {
      const step = this.host.findStep();
      if (step) {
        run.chainIndex += 1;
        const leadMs = run.prev ? relayDurationMs(run.prev, step, this.timing) : this.timing.cueMs;
        this.host.cueStep(step, run.chainIndex, run.prev, now, leadMs);
        run.landing = { step, at: now + leadMs };
        return true;
      }
    }
    this.finishRun(run, true);
    return false;
  }

  /** Complete every pending wave and chain step synchronously, without animation. */
  flush(): void {
    const run = this.run;
    if (!run || this.flushing) return;
    this.flushing = true;
    try {
      if (run.landing) this.land(run, 0, false);
      if (run.waves.length) this.host.applyWaves(run.waves, Infinity, false);
      while (!run.clearPending && run.chain && this.host.autoPlace() && this.host.canContinue()) {
        const step = this.host.findStep();
        if (!step) break;
        run.chainIndex += 1;
        run.landing = { step, at: 0 };
        this.land(run, 0, false);
        if (run.waves.length) this.host.applyWaves(run.waves, Infinity, false);
      }
    } finally {
      this.flushing = false;
    }
    this.finishRun(run, false);
  }

  /**
   * Interrupt the chain after finishing only the step already in flight: land a queued
   * step and apply any pending Auto x waves for the current step, without starting any
   * further chain steps.
   */
  interrupt(): void {
    const run = this.run;
    if (!run || this.flushing) return;
    this.flushing = true;
    try {
      run.chain = false;
      if (run.landing) this.land(run, 0, false);
      if (run.waves.length) this.host.applyWaves(run.waves, Infinity, false);
    } finally {
      this.flushing = false;
    }
    this.finishRun(run, false);
  }

  /** Drop the run without touching the board (undo, retry, new puzzle). */
  cancel(): void {
    this.run = null;
  }

  private land(run: AssistRun, now: number, animate: boolean): void {
    const landing = run.landing;
    run.landing = null;
    if (!landing) return;
    const { step } = landing;
    if (!this.host.landStep(step, run.chainIndex, animate)) {
      run.chain = false;
      return;
    }
    run.placed += 1;
    run.prev = { r: step.r, c: step.c };
    run.holdUntil = now + this.timing.placeMs;
    if (this.host.isCleared()) {
      // The 9th Pekora skips Auto x so the clear sweep still finds its unmarked cells.
      run.clearPending = true;
      run.chain = false;
      run.waves = [];
      run.waveEnd = 0;
      return;
    }
    if (this.host.autoExclude()) {
      run.waves = this.host.collectWaves(step.r, step.c);
      run.waveStart = run.holdUntil;
      run.waveEnd = this.waveEnd(run.waves, run.waveStart);
    }
  }

  private waveEnd(waves: AutoExcludeWave[], start: number): number {
    if (!waves.length) return 0;
    return start + waves[waves.length - 1].delayMs + this.timing.waveTailMs;
  }

  private finishRun(run: AssistRun, animated: boolean): void {
    if (this.run !== run) return;
    this.run = null;
    this.host.finish({ placed: run.placed, cleared: run.clearPending || this.host.isCleared(), animated });
  }
}
