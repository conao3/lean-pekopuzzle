// Original hand-crafted SVG icons (Pekora motif & carrots)
// Created from scratch in code in compliance with Hololive Derivative Works Guidelines.
// Every gradient id is suffixed with a per-instance counter so icons never collide.

let svgCounter = 0;

const OUTLINE = "#35629a";

const EAR = "M17 27 C10.5 15 11 3.2 17.5 2.6 C24 2 27.2 13 27 25 Z";
const EAR_INNER = "M18.7 22 C15.4 14.5 15.5 8 18.2 7.4 C21.3 6.9 22.9 14 23 21 Z";
const BACK_HAIR = "M11.5 40 C11 50 12.5 55.5 17.5 58 Q32 60.5 46.5 58 C51.5 55.5 53 50 52.5 40 Z";
const BANGS =
  "M11.5 45 C9.5 28 20 19.5 32 19.5 C44 19.5 54.5 28 52.5 45 " +
  "C52.3 50 50.5 54 48.5 56.5 C48.8 49 47.5 42 45.5 36.5 " +
  "Q44 39.8 40 40 Q41 37 39.5 33.5 Q37 39.4 31 40.4 Q32.5 37 31 33 " +
  "Q28 38.8 23 40 Q24.5 37.2 24 34 Q22 37.8 18.5 36.5 " +
  "C16.5 42 15.2 49 15.5 56.5 C13.5 54 11.7 50 11.5 45 Z";
const BOW_WING = "M32 60.4 L25.2 57.2 Q24 60.4 25.2 63.6 Z";
const BRAID_CARROT = "M12 37.2 Q15.8 37.8 15.8 41.4 L4.4 48.2 Q6.2 40.4 12 37.2 Z";
const LEFT_EAR_TF = "rotate(-5 21 26)";
const RIGHT_EAR_TF = "rotate(15 44 26) translate(64 0) scale(-1 1)";
const CARROT_TF = "translate(8.2 44.8) scale(0.7) translate(-12 -40)";
const MIRROR = "translate(64 0) scale(-1 1)";

function braidSilhouette(): string {
  return (
    `<circle cx="8.8" cy="59" r="3.8" />` +
    `<circle cx="8" cy="53" r="5.3" />` +
    `<circle cx="9" cy="45.5" r="6.3" />`
  );
}

function braid(): string {
  return (
    `<g stroke="${OUTLINE}" stroke-width="1.5">` +
    `<circle cx="8.8" cy="59" r="3.8" fill="#a5d5f8" />` +
    `<circle cx="8" cy="53" r="5.3" fill="#e4f3ff" />` +
    `<circle cx="9" cy="45.5" r="6.3" fill="#a5d5f8" />` +
    `</g>` +
    `<path d="M5.6 43.6 Q7.4 41.2 10.4 41" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity="0.85" />`
  );
}

function braidCarrot(): string {
  return (
    `<path d="M14.2 38.6 Q13.4 34.6 16.4 33.6 Q18 36.2 15.8 39.2 Z" fill="#5cc05f" stroke="#2e7d32" stroke-width="0.9" stroke-linejoin="round" />` +
    `<path d="M15.6 39.6 Q18.2 36.6 20.2 38.2 Q19.2 41 16 40.6 Z" fill="#48a84c" stroke="#2e7d32" stroke-width="0.9" stroke-linejoin="round" />` +
    `<path d="${BRAID_CARROT}" fill="#ff8a2b" stroke="#c85a08" stroke-width="1.2" stroke-linejoin="round" />` +
    `<path d="M11.4 40 Q9 41.6 7.6 44" fill="none" stroke="#ffd0a0" stroke-width="1.2" stroke-linecap="round" />`
  );
}

function ear(): string {
  return (
    `<path d="${EAR}" fill="#ffffff" stroke="${OUTLINE}" stroke-width="1.8" stroke-linejoin="round" />` +
    `<path d="${EAR_INNER}" fill="#ffc4d3" />`
  );
}

function eye(cx: number, irisId: string, outerDir: -1 | 1): string {
  const l = cx - 4.8;
  const r = cx + 4.8;
  const outerX = outerDir < 0 ? l : r;
  return (
    `<ellipse cx="${cx}" cy="46.4" rx="4" ry="5" fill="url(#${irisId})" stroke="#7a1524" stroke-width="0.8" />` +
    `<ellipse cx="${cx}" cy="46.2" rx="1.7" ry="2.4" fill="#6d0f22" />` +
    `<path d="M${l} 44.8 Q${cx} 38.6 ${r} 44.8" fill="none" stroke="#4a1420" stroke-width="2.1" stroke-linecap="round" />` +
    `<path d="M${outerX} 44.6 l${outerDir * 2} -1.7" fill="none" stroke="#4a1420" stroke-width="1.5" stroke-linecap="round" />` +
    `<circle cx="${cx - 1.5}" cy="44.2" r="1.7" fill="#ffffff" />` +
    `<circle cx="${cx + 1.8}" cy="48.9" r="0.9" fill="#ffffff" opacity="0.95" />`
  );
}

/** Inner markup of the Pekora icon, drawn on a 64x64 canvas (needs ~3 units of padding for the sticker outline). */
function pekoraMarkup(): string {
  const uid = ++svgCounter;
  const hairId = `peko-hair-${uid}`;
  const irisId = `peko-iris-${uid}`;
  const skinId = `peko-skin-${uid}`;

  return `
    <defs>
      <linearGradient id="${hairId}" x1="0" y1="19" x2="0" y2="57" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#93ccf6" />
        <stop offset="0.5" stop-color="#bfe2fc" />
        <stop offset="1" stop-color="#f6fbff" />
      </linearGradient>
      <linearGradient id="${irisId}" x1="0" y1="41" x2="0" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#b3122f" />
        <stop offset="0.55" stop-color="#e8354a" />
        <stop offset="1" stop-color="#ff8f73" />
      </linearGradient>
      <linearGradient id="${skinId}" x1="0" y1="31" x2="0" y2="59" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#ffe9dc" />
        <stop offset="0.45" stop-color="#fff5ee" />
        <stop offset="1" stop-color="#fff1e6" />
      </linearGradient>
    </defs>
    <!-- White sticker outline: keeps the silhouette readable on every region colour -->
    <g fill="#ffffff" stroke="#ffffff" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
      ${braidSilhouette()}
      <g transform="${MIRROR}">${braidSilhouette()}</g>
      <path d="${EAR}" transform="${LEFT_EAR_TF}" />
      <path d="${EAR}" transform="${RIGHT_EAR_TF}" />
      <path d="${BACK_HAIR}" />
      <path d="${BANGS}" />
      <ellipse cx="32" cy="45" rx="16" ry="14" />
      <path d="${BRAID_CARROT}" transform="${CARROT_TF}" />
      <g transform="${MIRROR}"><path d="${BRAID_CARROT}" transform="${CARROT_TF}" /></g>
      <path d="${BOW_WING}" />
      <path d="${BOW_WING}" transform="${MIRROR}" />
    </g>
    <!-- Twin braids -->
    ${braid()}
    <g transform="${MIRROR}">${braid()}</g>
    <!-- Bunny ears (the right one tilts playfully) -->
    <g transform="${LEFT_EAR_TF}">${ear()}</g>
    <g transform="${RIGHT_EAR_TF}">${ear()}</g>
    <!-- Back hair + face -->
    <path d="${BACK_HAIR}" fill="#7db9e8" stroke="${OUTLINE}" stroke-width="1.8" stroke-linejoin="round" />
    <ellipse cx="32" cy="45" rx="16" ry="14" fill="url(#${skinId})" stroke="#e0a892" stroke-width="1" />
    <!-- Blush -->
    <ellipse cx="19.6" cy="51.6" rx="3.5" ry="2.1" fill="#ff8fa8" opacity="0.7" />
    <ellipse cx="44.4" cy="51.6" rx="3.5" ry="2.1" fill="#ff8fa8" opacity="0.7" />
    <!-- Eyes -->
    ${eye(24.6, irisId, -1)}
    ${eye(39.4, irisId, 1)}
    <!-- Happy open smile -->
    <path d="M28.4 52.2 Q32 51.2 35.6 52.2 Q35 57.4 32 57.4 Q29 57.4 28.4 52.2 Z" fill="#c22f45" stroke="#7a1e2c" stroke-width="1" stroke-linejoin="round" />
    <ellipse cx="32" cy="56" rx="1.9" ry="1.1" fill="#ff9fae" />
    <!-- Fluffy bangs + side locks -->
    <path d="${BANGS}" fill="url(#${hairId})" stroke="${OUTLINE}" stroke-width="1.8" stroke-linejoin="round" />
    <path d="M17.4 31 Q23 24.6 32.5 24 Q25 27 20.2 33 Z" fill="#ffffff" opacity="0.85" />
    <path d="M37 24.2 Q41.4 25 44 28 Q40.6 26.6 37 26 Z" fill="#ffffff" opacity="0.75" />
    <path d="M14 44 Q13.4 49 14.6 53" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity="0.8" />
    <path d="M50 44 Q50.6 49 49.4 53" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-linecap="round" opacity="0.8" />
    <!-- Tiny carrots tucked into the hair -->
    <g transform="${CARROT_TF}">${braidCarrot()}</g>
    <g transform="${MIRROR}"><g transform="${CARROT_TF}">${braidCarrot()}</g></g>
    <!-- Little blue ribbon -->
    <g fill="#3f8fe0" stroke="#24558f" stroke-width="1.2" stroke-linejoin="round">
      <path d="${BOW_WING}" />
      <path d="${BOW_WING}" transform="${MIRROR}" />
    </g>
    <circle cx="32" cy="60.4" r="2" fill="#2a6dc0" stroke="#24558f" stroke-width="1" />
  `;
}

export function createPekoraSvg(className = "pekora-icon") {
  const wrap = document.createElement("span");
  wrap.className = className;
  wrap.setAttribute("role", "img");
  wrap.setAttribute("aria-label", "ぺこら");
  wrap.innerHTML = `
    <svg viewBox="-3 -3 70 70" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      ${pekoraMarkup()}
    </svg>
  `;
  return wrap;
}

export function createCarrotSvg(className = "carrot-icon") {
  const bodyId = `carrot-body-${++svgCounter}`;
  const wrap = document.createElement("span");
  wrap.className = className;
  wrap.setAttribute("aria-hidden", "true");
  wrap.innerHTML = `
    <svg viewBox="0 0 32 32" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="${bodyId}" x1="9" y1="10" x2="23" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0" stop-color="#ffb055" />
          <stop offset="1" stop-color="#ff741a" />
        </linearGradient>
      </defs>
      <g transform="rotate(12 16 16)">
        <!-- Leafy top -->
        <path d="M15.6 11.4 C11.4 10.8 8 7.6 8.4 5.2 C11.2 4.4 14.8 7.4 15.6 11.4 Z" fill="#48a84c" stroke="#2e7d32" stroke-width="1.1" stroke-linejoin="round" />
        <path d="M16.4 11.4 C20.6 10.8 24 7.6 23.6 5.2 C20.8 4.4 17.2 7.4 16.4 11.4 Z" fill="#48a84c" stroke="#2e7d32" stroke-width="1.1" stroke-linejoin="round" />
        <path d="M16 11.6 C13.6 7.4 14.4 2.8 16 2 C17.6 2.8 18.4 7.4 16 11.6 Z" fill="#6bcb6e" stroke="#2e7d32" stroke-width="1.1" stroke-linejoin="round" />
        <!-- Chubby body -->
        <path d="M9.4 12.8 C9.4 9.4 22.6 9.4 22.6 12.8 C22.6 18.6 19 27.6 16 30 C13 27.6 9.4 18.6 9.4 12.8 Z" fill="url(#${bodyId})" stroke="#c85a08" stroke-width="1.6" stroke-linejoin="round" />
        <!-- Shine + ridges -->
        <path d="M12.2 13.6 Q11.8 17.4 13.4 21" fill="none" stroke="#fff2df" stroke-width="1.7" stroke-linecap="round" opacity="0.85" />
        <path d="M16.6 16.4 H20" stroke="#d2610c" stroke-width="1.4" stroke-linecap="round" />
        <path d="M15.2 21.6 H18" stroke="#d2610c" stroke-width="1.4" stroke-linecap="round" />
      </g>
    </svg>
  `;
  return wrap;
}

function sparkle(cx: number, cy: number, s: number, fill: string): string {
  const k = s * 0.26;
  return `<path d="M${cx} ${cy - s} Q${cx + k} ${cy - k} ${cx + s} ${cy} Q${cx + k} ${cy + k} ${cx} ${cy + s} Q${cx - k} ${cy + k} ${cx - s} ${cy} Q${cx - k} ${cy - k} ${cx} ${cy - s} Z" fill="${fill}" stroke="#ffffff" stroke-width="1.4" stroke-linejoin="round" />`;
}

export function createClearStampSvg() {
  const uid = ++svgCounter;
  const ringId = `stamp-ring-${uid}`;
  const ribbonId = `stamp-ribbon-${uid}`;
  const scallops = Array.from({ length: 18 }, (_, i) => {
    const a = (i / 18) * Math.PI * 2;
    return `<circle cx="${(60 + Math.cos(a) * 49).toFixed(2)}" cy="${(58 + Math.sin(a) * 49).toFixed(2)}" r="8.6" />`;
  }).join("");

  return `
    <svg viewBox="0 0 120 120" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${ringId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ffb65c" />
          <stop offset="1" stop-color="#ff7d1f" />
        </linearGradient>
        <linearGradient id="${ribbonId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ff9a3d" />
          <stop offset="1" stop-color="#f2670d" />
        </linearGradient>
      </defs>
      <!-- Scalloped badge -->
      <g fill="#ffffff" stroke="#ffffff" stroke-width="5">${scallops}<circle cx="60" cy="58" r="49" /></g>
      <g fill="url(#${ringId})">${scallops}<circle cx="60" cy="58" r="49" /></g>
      <circle cx="60" cy="58" r="44" fill="#fffaf1" />
      <circle cx="60" cy="58" r="44" fill="none" stroke="#ffcf9a" stroke-width="2" stroke-dasharray="1 6" stroke-linecap="round" />
      <!-- Cheering Pekora -->
      <svg x="24" y="6" width="72" height="72" viewBox="-3 -3 70 70">${pekoraMarkup()}</svg>
      <!-- Sparkles -->
      ${sparkle(24, 40, 6, "#ffd84d")}
      ${sparkle(98, 34, 7.5, "#ffd84d")}
      ${sparkle(101, 62, 4.5, "#ffe98a")}
      <!-- Ribbon banner -->
      <path d="M4 84 L20 82 L20 102 L4 106 L10 95 Z" fill="#d9560a" />
      <path d="M116 84 L100 82 L100 102 L116 106 L110 95 Z" fill="#d9560a" />
      <path d="M12 80 Q60 70 108 80 L108 100 Q60 90 12 100 Z" fill="url(#${ribbonId})" stroke="#ffffff" stroke-width="2.4" stroke-linejoin="round" />
      <text x="60" y="94.5" text-anchor="middle" font-size="17" font-weight="900" letter-spacing="2" fill="#ffffff" stroke="#c84b10" stroke-width="3" paint-order="stroke" stroke-linejoin="round" font-family="'Hiragino Maru Gothic ProN', 'Arial Rounded MT Bold', 'Nunito', system-ui, sans-serif">CLEAR!</text>
    </svg>
  `;
}
