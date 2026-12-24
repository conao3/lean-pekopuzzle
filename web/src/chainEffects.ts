// Auto Pekora relay visuals: reason cues, the comet spark between Pekoras, and landing bursts.
import {
  ASSIST_TIMING,
  groupCellsOf,
  relayControlPoint,
  type AssistCoord,
  type AutoPlaceStep,
} from "./autoAssist.ts";
import { boardEl, chainLayerEl } from "./dom.ts";
import { state } from "./state.ts";

let chainRelay: {
  group: SVGGElement;
  spark: SVGGElement;
  ribbonGlow: SVGPathElement;
  ribbonCore: SVGPathElement;
  motes: SVGCircleElement[];
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  x1: number;
  y1: number;
  start: number;
  durationMs: number;
} | null = null;

const CHAIN_CELL_CLASSES = [
  "chain-reason-flash-a",
  "chain-reason-flash-b",
  "chain-target-cue",
  "chain-place-flash",
];

// Shared radial gradients for the relay and landing glows; kept across clearChainVisuals.
const chainDefsEl = (() => {
  const defs = svgEl("defs", {});
  const gradient = (id: string, stops: [string, string][]) => {
    const g = svgEl("radialGradient", { id });
    for (const [offset, color] of stops) g.append(svgEl("stop", { offset, "stop-color": color }));
    defs.append(g);
  };
  gradient("chainGlowWarm", [
    ["0%", "rgba(255, 246, 214, 0.95)"],
    ["38%", "rgba(255, 206, 102, 0.6)"],
    ["100%", "rgba(255, 166, 48, 0)"],
  ]);
  gradient("chainGlowSoft", [
    ["0%", "rgba(255, 226, 140, 0.55)"],
    ["55%", "rgba(255, 184, 72, 0.22)"],
    ["100%", "rgba(255, 160, 40, 0)"],
  ]);
  return defs;
})();

const RELAY_EASE = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const RELAY_TAIL = 0.36;

const RELAY_MOTES = [
  { lag: 0.08, r: 0.075, opacity: 0.85 },
  { lag: 0.16, r: 0.058, opacity: 0.6 },
  { lag: 0.24, r: 0.042, opacity: 0.38 },
];

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>): SVGElementTagNameMap[K] {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
}

// Reason cue: a warm glow converges along the forcing row, column, or region into the forced
// cell, a soft bloom gathers there, and when chaining, the previous Pekora hops as it sends a
// comet spark along an arc. The overlay uses grid coordinates (viewBox 0 0 9 9), so nothing on
// the board is measured.
export function cueAutoPlaceStep(
  step: AutoPlaceStep,
  index: number,
  prev: AssistCoord | null,
  now: number,
  leadMs: number,
): void {
  if (!state.puzzle) return;
  const parity = index % 2 === 0 ? "a" : "b";
  boardEl.style.setProperty("--chain-lead", `${leadMs}ms`);
  const groupCells = groupCellsOf(state.puzzle.regionGrid, step.group);
  const distOf = ({ r, c }: AssistCoord) => Math.hypot(r - step.r, c - step.c);
  const farthest = Math.max(1, ...groupCells.map(distOf));
  for (const coord of groupCells) {
    const cell = state.cellEls[coord.r][coord.c];
    // Farthest cells glow first and the wave gathers inward to the forced cell.
    const stagger = Math.round((1 - distOf(coord) / farthest) * 95);
    cell.style.setProperty("--chain-stagger", `${stagger}ms`);
    cell.classList.remove("chain-reason-flash-a", "chain-reason-flash-b");
    cell.classList.add(`chain-reason-flash-${parity}`);
  }
  state.cellEls[step.r][step.c].classList.add("chain-target-cue");
  removeChainSpark(false);
  if (!prev) return;

  const x0 = prev.c + 0.5;
  const y0 = prev.r + 0.5;
  const x1 = step.c + 0.5;
  const y1 = step.r + 0.5;
  const { x: cx, y: cy } = relayControlPoint(prev, step, index);

  const sender = state.cellEls[prev.r][prev.c].querySelector(".pekora-icon");
  if (sender) {
    const dist = Math.hypot(x1 - x0, y1 - y0) || 1;
    // Lean toward the start of the arc, a few percent of the icon size (kept small so the
    // hop stays inside the cell, which clips its content).
    const lean = Math.hypot(cx - x0, cy - y0) || 1;
    const lx = (cx - x0) / lean;
    const ly = (cy - y0) / lean;
    sender.classList.remove("chain-pop", "pop", "chain-send-bounce");
    (sender as HTMLElement).style.setProperty("--send-x", `${(lx * Math.min(3, 1.5 + 0.3 * dist)).toFixed(2)}%`);
    (sender as HTMLElement).style.setProperty("--send-y", `${(ly * Math.min(3, 1.5 + 0.3 * dist)).toFixed(2)}%`);
    sender.classList.add("chain-send-bounce");
  }

  const group = svgEl("g", { class: `chain-relay${index >= 2 ? " chain-relay-deep" : ""}` });
  const ribbonGlow = svgEl("path", { class: "chain-ribbon-glow", d: "" });
  const ribbonCore = svgEl("path", { class: "chain-ribbon-core", d: "" });
  const motes = RELAY_MOTES.map(m =>
    svgEl("circle", { class: "chain-relay-mote", r: String(m.r), cx: String(x0), cy: String(y0), opacity: "0" }),
  );
  const spark = svgEl("g", { class: "chain-spark", transform: `translate(${x0} ${y0})` });
  spark.append(
    svgEl("ellipse", { class: "chain-spark-halo", rx: "0.36", ry: "0.3", fill: "url(#chainGlowWarm)" }),
    svgEl("path", { class: "chain-spark-core", d: "M0.17 0C0.17 0.09 0.09 0.12 -0.02 0.1Q-0.2 0.06 -0.3 0Q-0.2 -0.06 -0.02 -0.1C0.09 -0.12 0.17 -0.09 0.17 0Z" }),
  );
  group.append(ribbonGlow, ribbonCore, ...motes, spark);
  chainLayerEl.append(group);
  chainRelay = { group, spark, ribbonGlow, ribbonCore, motes, x0, y0, cx, cy, x1, y1, start: now, durationMs: leadMs };
  updateChainSpark(now);
}

function relayPoint(relay: NonNullable<typeof chainRelay>, e: number): [number, number] {
  const u = 1 - e;
  return [
    u * u * relay.x0 + 2 * u * e * relay.cx + e * e * relay.x1,
    u * u * relay.y0 + 2 * u * e * relay.cy + e * e * relay.y1,
  ];
}

function relayTangent(relay: NonNullable<typeof chainRelay>, e: number): [number, number] {
  return [
    2 * (1 - e) * (relay.cx - relay.x0) + 2 * e * (relay.x1 - relay.cx),
    2 * (1 - e) * (relay.cy - relay.y0) + 2 * e * (relay.y1 - relay.cy),
  ];
}

// Tapered comet ribbon from progress e0 (tail, zero width) to e1 (head, full width).
function relayRibbonPath(relay: NonNullable<typeof chainRelay>, e0: number, e1: number, width: number): string {
  if (e1 - e0 < 0.002) return "";
  const n = 12;
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const e = e0 + (e1 - e0) * k;
    const [x, y] = relayPoint(relay, e);
    const [tx, ty] = relayTangent(relay, e);
    const len = Math.hypot(tx, ty) || 1;
    const half = (width / 2) * Math.pow(k, 0.85);
    const nx = (-ty / len) * half;
    const ny = (tx / len) * half;
    left.push(`${(x + nx).toFixed(3)} ${(y + ny).toFixed(3)}`);
    right.push(`${(x - nx).toFixed(3)} ${(y - ny).toFixed(3)}`);
  }
  return `M${left.join("L")}L${right.reverse().join("L")}Z`;
}

// Per frame: move the spark along the arc, stretched along its velocity, and redraw the comet
// ribbon and trailing motes. Only SVG attributes change; nothing is measured.
export function updateChainSpark(now: number): void {
  const relay = chainRelay;
  if (!relay) return;
  const t = Math.min(1, Math.max(0, (now - relay.start) / relay.durationMs));
  const e = RELAY_EASE(t);
  const [x, y] = relayPoint(relay, e);
  const [tx, ty] = relayTangent(relay, e);
  // Speed in cells per second: derivative of the cubic in-out ease times the arc tangent.
  const de = t < 0.5 ? 12 * t * t : 3 * Math.pow(2 - 2 * t, 2);
  const speed = (de * Math.hypot(tx, ty)) / (relay.durationMs / 1000);
  const stretch = 1 + Math.min(0.75, speed * 0.018);
  const angle = (Math.atan2(ty, tx) * 180) / Math.PI;
  relay.spark.setAttribute(
    "transform",
    `translate(${x.toFixed(3)} ${y.toFixed(3)}) rotate(${angle.toFixed(1)}) scale(${stretch.toFixed(3)} ${(1 / Math.sqrt(stretch)).toFixed(3)})`,
  );
  const tail = RELAY_EASE(Math.max(0, t - RELAY_TAIL));
  relay.ribbonGlow.setAttribute("d", relayRibbonPath(relay, tail, e, 0.3));
  relay.ribbonCore.setAttribute("d", relayRibbonPath(relay, tail, e, 0.1));
  RELAY_MOTES.forEach((m, i) => {
    const mt = t - m.lag;
    const mote = relay.motes[i];
    if (mt <= 0) {
      mote.setAttribute("opacity", "0");
      return;
    }
    const [mx, my] = relayPoint(relay, RELAY_EASE(mt));
    // Fade in as the mote leaves the sender and soften as the spark arrives.
    const fade = Math.min(1, mt / 0.08) * (1 - 0.6 * Math.max(0, (t - 0.85) / 0.15));
    mote.setAttribute("cx", mx.toFixed(3));
    mote.setAttribute("cy", my.toFixed(3));
    mote.setAttribute("opacity", (m.opacity * fade).toFixed(3));
  });
}

// Detach the current relay. With `fade`, it melts into the landing and removes itself on
// animationend; otherwise it is removed at once.
export function removeChainSpark(fade = false): void {
  const relay = chainRelay;
  chainRelay = null;
  if (!relay) return;
  if (fade) relay.group.classList.add("chain-relay-out");
  else relay.group.remove();
}

// Soft landing burst: a warm bloom plus golden and carrot motes drifting outward on curls.
export function appendChainBurst(r: number, c: number, index: number): void {
  const deep = index >= 2;
  const burst = svgEl("g", { class: `chain-burst${deep ? " chain-burst-deep" : ""}`, transform: `translate(${c + 0.5} ${r + 0.5})` });
  burst.append(
    svgEl("circle", { class: "chain-burst-bloom", r: "0.62", fill: "url(#chainGlowSoft)" }),
    svgEl("circle", { class: "chain-burst-halo", r: "0.5", fill: "url(#chainGlowWarm)" }),
  );
  const count = deep ? 7 : 5;
  const spin = (index * 37) % 360;
  for (let i = 0; i < count; i++) {
    const wobble = ((i * 53 + index * 29) % 17) - 8;
    const angle = spin + (i * 360) / count + wobble;
    const dir = i % 2 === 0 ? 1 : -1;
    const wrap = svgEl("g", { transform: `rotate(${angle.toFixed(1)})` });
    const mote = svgEl("circle", {
      class: `chain-burst-mote ${i % 3 === 1 ? "carrot" : "gold"}`,
      r: (0.068 + ((i * 7 + index) % 4) * 0.013).toFixed(3),
    });
    mote.style.setProperty("--mote-dist", `${(0.62 + ((i * 11 + index * 5) % 5) * 0.06).toFixed(2)}px`);
    mote.style.setProperty("--mote-curl", `${dir * (18 + ((i * 13) % 4) * 6)}deg`);
    mote.style.setProperty("--mote-delay", `${(i % 3) * 22}ms`);
    // Delay plus duration stays under the bloom (540ms), which removes the burst, and under the
    // fastest next landing (placeMs + relayMinMs).
    mote.style.setProperty("--mote-dur", `${400 + ((i * 41) % 4) * 30}ms`);
    wrap.append(mote);
    burst.append(wrap);
  }
  chainLayerEl.append(burst);
}

export function clearChainVisuals(): void {
  removeChainSpark();
  chainLayerEl.replaceChildren(chainDefsEl);
  for (const row of state.cellEls) {
    for (const cell of row) {
      cell.classList.remove(...CHAIN_CELL_CLASSES);
      cell.style.removeProperty("--chain-stagger");
    }
  }
  for (const icon of boardEl.querySelectorAll(".chain-send-bounce")) icon.classList.remove("chain-send-bounce");
}

export function prefersReducedMotion(): boolean {
  return Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

export function initChainEffects(): void {
  boardEl.style.setProperty("--chain-place", `${ASSIST_TIMING.placeMs}ms`);

  boardEl.addEventListener("animationend", (e) => {
    const target = e.target as Element;
    if (e.animationName === "cellWaveFlash") target.classList.remove("sweep-flash-wave");
    if (e.animationName === "xWavePop") target.classList.remove("wave-pop");
    if (e.animationName === "xWaveEcho") target.classList.remove("wave-echo");
    if (e.animationName === "chainReasonFlashA") target.classList.remove("chain-reason-flash-a");
    if (e.animationName === "chainReasonFlashB") target.classList.remove("chain-reason-flash-b");
    if (e.animationName === "chainPlaceFlash") target.classList.remove("chain-place-flash");
    if (e.animationName === "pekoChainPop") target.classList.remove("chain-pop");
    if (e.animationName === "chainSendBounce") target.classList.remove("chain-send-bounce");
  });

  // Overlay nodes remove themselves when their longest animation ends, so nothing leaks.
  chainLayerEl.addEventListener("animationend", (e) => {
    const target = e.target as Element;
    if (e.animationName === "chainRelayOut" && target.classList.contains("chain-relay")) target.remove();
    if (e.animationName === "chainBurstBloom" && target.classList.contains("chain-burst-bloom")) {
      (target.parentNode as Element | null)?.remove();
    }
  });

  chainLayerEl.append(chainDefsEl);
}
