import { SIZE, type ColorTheme } from "./generator.ts";
import { formatCoordForLang, UI_STRINGS, type Lang } from "./i18n.ts";
import { createPekoraSvg } from "./icons.ts";

export function createRegionBordersSvg(regionGrid: number[][], colorTheme: ColorTheme): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "region-borders-svg");
  svg.setAttribute("viewBox", `0 0 ${SIZE} ${SIZE}`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");

  // Layer 1: crisp uniform interior cell grid lines
  const gridParts: string[] = [];
  for (let i = 1; i < SIZE; i++) {
    gridParts.push(`M${i},0V${SIZE}`);
    gridParts.push(`M0,${i}H${SIZE}`);
  }
  const gridPath = document.createElementNS(ns, "path");
  gridPath.setAttribute("d", gridParts.join(""));
  gridPath.setAttribute("fill", "none");
  gridPath.setAttribute("stroke", "rgba(91, 111, 134, 0.14)");
  gridPath.setAttribute("stroke-width", "1");
  gridPath.setAttribute("vector-effect", "non-scaling-stroke");
  svg.appendChild(gridPath);

  // Layer 2: thick region boundary segments with clean rounded joints at every vertex
  const borderParts: string[] = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const reg = regionGrid[r][c];
      if (r > 0 && regionGrid[r - 1][c] !== reg) {
        borderParts.push(`M${c},${r}h1`);
      }
      if (c > 0 && regionGrid[r][c - 1] !== reg) {
        borderParts.push(`M${c},${r}v1`);
      }
    }
  }
  const borderPath = document.createElementNS(ns, "path");
  borderPath.setAttribute("d", borderParts.join(""));
  borderPath.setAttribute("fill", "none");
  borderPath.setAttribute("stroke", colorTheme === "cud" ? "#3c4f66" : "#5b6f86");
  borderPath.setAttribute("stroke-width", "2.1");
  borderPath.setAttribute("stroke-linecap", "round");
  borderPath.setAttribute("stroke-linejoin", "round");
  borderPath.setAttribute("vector-effect", "non-scaling-stroke");
  svg.appendChild(borderPath);

  return svg;
}

const xTemplate = createXTemplate();

function createXTemplate(): HTMLSpanElement {
  const layer = document.createElement("span");
  layer.className = "x-layer";
  layer.innerHTML = `
    <svg class="x-svg" viewBox="0 0 24 24" aria-hidden="true">
      <line x1="4.8" y1="4.8" x2="19.2" y2="19.2" stroke="#5b6f86" stroke-width="6.0" stroke-opacity="0.48" stroke-linecap="round" />
      <line x1="19.2" y1="4.8" x2="4.8" y2="19.2" stroke="#5b6f86" stroke-width="6.0" stroke-opacity="0.48" stroke-linecap="round" />
      <line x1="4.8" y1="4.8" x2="19.2" y2="19.2" stroke="#ffffff" stroke-width="3.6" stroke-linecap="round" />
      <line x1="19.2" y1="4.8" x2="4.8" y2="19.2" stroke="#ffffff" stroke-width="3.6" stroke-linecap="round" />
    </svg>
  `;
  return layer;
}

type CellMark = "empty" | "placed" | "x" | "revealed";

const flashes = {
  wave: "sweep-flash-wave",
  sweep: "sweep-flash",
  gold: "sweep-flash-gold",
  reveal: "sweep-flash-xonly",
};
const flashClasses = Object.values(flashes);

export function renderCellMark(
  cell: HTMLElement,
  mark: CellMark,
  lang: Lang,
  effect?: "pop" | "chain" | keyof typeof flashes,
): void {
  const { r, c, reg } = cell.dataset;
  const coord = formatCoordForLang(Number(r), Number(c), SIZE, lang);
  const label = UI_STRINGS[lang].cellLabel(coord, Number(reg) + 1, mark);
  if (cell.getAttribute("aria-label") !== label) cell.setAttribute("aria-label", label);
  if (cell.dataset.mark === mark) return;

  cell.dataset.mark = mark;
  cell.classList.remove(...flashClasses);
  if (effect && effect !== "pop" && effect !== "chain") cell.classList.add(flashes[effect]);

  if (mark === "x") {
    const overlay = xTemplate.cloneNode(true) as HTMLSpanElement;
    if (effect === "wave") overlay.classList.add("wave-pop");
    else if (effect === "gold" || effect === "sweep") overlay.classList.add("sweep-pop");
    cell.replaceChildren(overlay);
  } else if (mark === "empty") {
    cell.replaceChildren();
  } else {
    const icon = createPekoraSvg("pekora-icon", effect === "reveal" || effect === "sweep" ? "clear" : "normal");
    if (effect === "reveal") icon.classList.add("pekora-reveal-pop");
    else if (effect === "pop" || effect === "sweep") icon.classList.add("pop");
    else if (effect === "chain") icon.classList.add("chain-pop");
    cell.replaceChildren(icon);
  }
}
