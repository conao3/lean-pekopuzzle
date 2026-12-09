// Original hand-crafted SVG icons (Pekora motif & carrots)
// Created from scratch in code in compliance with Hololive Derivative Works Guidelines.
// Every gradient id is suffixed with a per-instance counter so icons never collide.

let svgCounter = 0;

const OUTLINE = "#556a8a";
const FACE_OUTLINE = "#8a5a5d";
const LASH_COLOR = "#5f303c";

function eye(cx: number, irisId: string, dir: -1 | 1): string {
  return (
    `<ellipse cx="${cx}" cy="40.8" rx="4.3" ry="4.4" fill="#ffffff" />` +
    `<ellipse cx="${cx + dir * 0.1}" cy="41.1" rx="3.7" ry="4.0" fill="url(#${irisId})" />` +
    `<ellipse cx="${cx + dir * 0.1}" cy="40.7" rx="1.6" ry="1.9" fill="#6b1834" opacity="0.72" />` +
    `<ellipse cx="${cx + dir * 0.1}" cy="43.6" rx="2.5" ry="1.2" fill="#ffd4e0" opacity="0.82" />` +
    `<circle cx="${cx - 1.45}" cy="39.3" r="1.45" fill="#ffffff" />` +
    `<circle cx="${cx + 1.6}" cy="42.8" r="0.68" fill="#ffffff" opacity="0.95" />` +
    `<path d="M${cx - 4.7} 39.6 Q${cx} 35.1 ${cx + 4.7} 39.6" fill="none" stroke="${LASH_COLOR}" stroke-width="1.95" stroke-linecap="round" />` +
    `<path d="M${cx + dir * 4.5} 39.3 L${cx + dir * 5.6} 38.2" stroke="${LASH_COLOR}" stroke-width="1.25" stroke-linecap="round" />`
  );
}

/** Inner markup of the Pekora icon, drawn on a 64x64 canvas (with padding for the white sticker outline). */
function pekoraMarkup(): string {
  const uid = ++svgCounter;
  const hairId = `peko-hair-${uid}`;
  const irisId = `peko-iris-${uid}`;
  const skinId = `peko-skin-${uid}`;

  return `
    <defs>
      <linearGradient id="${hairId}" x1="0" y1="12" x2="0" y2="58" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#cfe8ff" />
        <stop offset="0.45" stop-color="#a5d0fa" />
        <stop offset="1" stop-color="#8bbcef" />
      </linearGradient>
      <linearGradient id="${irisId}" x1="0" y1="35" x2="0" y2="46" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#7c1f3d" />
        <stop offset="0.52" stop-color="#ce3e64" />
        <stop offset="1" stop-color="#ffa1b8" />
      </linearGradient>
      <linearGradient id="${skinId}" x1="0" y1="24" x2="0" y2="55" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#ffede2" />
        <stop offset="0.5" stop-color="#fff7f2" />
        <stop offset="1" stop-color="#fff2ea" />
      </linearGradient>
    </defs>
    <!-- White sticker outline -->
    <g fill="#ffffff" stroke="#ffffff" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
      <path d="M24 17 C20 5 12 3.5 7.5 13 C6 16.5 9.5 19.5 14.5 17 C17.5 15.5 19.5 17.5 21 20 Z" />
      <path d="M40 17 C44 5 52 3.5 56.5 13 C58 16.5 54.5 19.5 49.5 17 C46.5 15.5 44.5 17.5 43 20 Z" />
      <path d="M12.5 34 C6.5 40 5.5 51 8.5 59.5 C12 60 14.5 56 15.5 51 Z" />
      <path d="M51.5 34 C57.5 40 58.5 51 55.5 59.5 C52 60 49.5 56 48.5 51 Z" />
      <ellipse cx="32" cy="35.5" rx="22.5" ry="20" />
      <path d="M24 55.5 L32 54 L40 55.5 L38 62 L32 59.2 L26 62 Z" />
    </g>
    <!-- Twin braids -->
    <g fill="#a3cefa" stroke="${OUTLINE}" stroke-width="1.35" stroke-linejoin="round">
      <path d="M13 35.5 C8.5 38 6.5 43 8.8 46.8 C11.2 48.2 14.2 46 14.8 42 Z" />
      <path d="M8.8 45 C6.2 47.8 6.4 52 9.4 53.8 C12 54.5 14.4 51.8 13.8 48.2 Z" />
      <path d="M9.6 53.5 C7.5 56.8 7.8 60.2 11.4 60.5 C13.2 59.4 13.6 56.8 12.6 54 Z" />
      <path d="M11.6 41.2 L8.8 44.2 M12.2 48.2 L9.2 51.4" stroke="${OUTLINE}" stroke-width="1" stroke-linecap="round" />
      <path d="M51 35.5 C55.5 38 57.5 43 55.2 46.8 C52.8 48.2 49.8 46 49.2 42 Z" />
      <path d="M55.2 45 C57.8 47.8 57.6 52 54.6 53.8 C52 54.5 49.6 51.8 50.2 48.2 Z" />
      <path d="M54.4 53.5 C56.5 56.8 56.2 60.2 52.6 60.5 C50.8 59.4 50.4 56.8 51.4 54 Z" />
      <path d="M52.4 41.2 L55.2 44.2 M51.8 48.2 L54.8 51.4" stroke="${OUTLINE}" stroke-width="1" stroke-linecap="round" />
    </g>
    <rect x="8.8" y="52.6" width="4.4" height="1.8" rx="0.9" fill="#89b1eb" stroke="${OUTLINE}" stroke-width="0.9" />
    <rect x="50.8" y="52.6" width="4.4" height="1.8" rx="0.9" fill="#89b1eb" stroke="${OUTLINE}" stroke-width="0.9" />
    <!-- Drooping fluffy bunny ears -->
    <g stroke="${OUTLINE}" stroke-width="1.5" stroke-linejoin="round">
      <path d="M24.2 17.5 C21 5.2 12.5 3.6 8.2 12.2 C6.6 15.6 9.2 18.8 14.2 16.5 C16.6 15.4 18.5 17.2 20 20.2 Z" fill="#ffffff" />
      <path d="M21.4 17.2 C19.2 9.4 15.2 8.8 13.6 14 C15.2 14.8 17.6 16.2 19.6 18.8 Z" fill="#ffc8d7" stroke="none" />
      <path d="M18.6 17.8 Q19.2 14.8 20.4 15.8 Q21 14 21.8 16.8" fill="#ffffff" stroke="${OUTLINE}" stroke-width="0.9" stroke-linecap="round" />
      <path d="M39.8 17.5 C43 5.2 51.5 3.6 55.8 12.2 C57.4 15.6 54.8 18.8 49.8 16.5 C47.4 15.4 45.5 17.2 44 20.2 Z" fill="#ffffff" />
      <path d="M42.6 17.2 C44.8 9.4 48.8 8.8 50.4 14 C48.8 14.8 46.4 16.2 44.4 18.8 Z" fill="#ffc8d7" stroke="none" />
      <path d="M45.4 17.8 Q44.8 14.8 43.6 15.8 Q43 14 42.2 16.8" fill="#ffffff" stroke="${OUTLINE}" stroke-width="0.9" stroke-linecap="round" />
    </g>
    <!-- Back hair dome + big round face -->
    <path d="M11 38 C10.5 20.5 20.5 14.5 32 14.5 C43.5 14.5 53.5 20.5 53 38 C52.4 45 48.5 50 43.5 52 Q32 53 20.5 52 C15.5 50 11.6 45 11 38 Z" fill="url(#${hairId})" stroke="${OUTLINE}" stroke-width="1.5" />
    <path d="M15.8 36.2 C15.8 48.8 22.2 54.8 32 54.8 C41.8 54.8 48.2 48.8 48.2 36.2 C48.2 25.5 41.2 21 32 21 C22.8 21 15.8 25.5 15.8 36.2 Z" fill="url(#${skinId})" stroke="${FACE_OUTLINE}" stroke-width="1.35" />
    <!-- Warm blush -->
    <ellipse cx="20.2" cy="45.8" rx="4.0" ry="2.1" fill="#ff9fb4" opacity="0.48" />
    <ellipse cx="43.8" cy="45.8" rx="4.0" ry="2.1" fill="#ff9fb4" opacity="0.48" />
    <path d="M18.6 46.2 L19.6 44.8 M20.6 46.2 L21.6 44.8 M42.4 46.2 L43.4 44.8 M44.4 46.2 L45.4 44.8" stroke="#f0829a" stroke-width="0.7" stroke-linecap="round" opacity="0.65" />
    <!-- Luminous anime eyes -->
    ${eye(23.2, irisId, -1)}
    ${eye(40.8, irisId, 1)}
    <!-- Soft sky-blue eyebrows -->
    <path d="M20.2 34.0 Q23.2 32.5 26.6 33.6" fill="none" stroke="#6f95c2" stroke-width="1.25" stroke-linecap="round" />
    <path d="M43.8 34.0 Q40.8 32.5 37.4 33.6" fill="none" stroke="#6f95c2" stroke-width="1.25" stroke-linecap="round" />
    <!-- Cheerful coral smile -->
    <path d="M28.4 47.7 Q32 47.2 35.6 47.7 C35.3 51.3 33.8 52.3 32 52.3 C30.2 52.3 28.7 51.3 28.4 47.7 Z" fill="#e87a8d" stroke="#8a4452" stroke-width="1.05" stroke-linejoin="round" />
    <ellipse cx="32" cy="51.0" rx="2.3" ry="1.05" fill="#ffb8c5" />
    <!-- Layered bangs + cheek-framing locks -->
    <path d="M11 37.5 C10.6 20.5 20.5 14.5 32 14.5 C43.5 14.5 53.4 20.5 53 37.5 C52.8 45.2 50.2 51.6 46 54.6 C48.2 48.2 48.8 41.2 47.2 33.8 C46.0 37.2 44.0 38.6 42.2 37.0 C42.8 34.0 42.4 30.8 41.0 28.6 C40.0 33.4 38.0 36.8 35.2 36.4 C34.4 33.6 33.6 30.4 32.8 28.2 C31.6 33.0 29.8 36.6 27.0 36.4 C25.8 33.6 25.0 30.8 24.4 28.6 C23.0 32.8 20.8 37.4 16.8 33.8 C15.2 41.2 15.8 48.2 18 54.6 C13.8 51.6 11.2 45.2 11 37.5 Z" fill="url(#${hairId})" stroke="${OUTLINE}" stroke-width="1.45" stroke-linejoin="round" />
    <path d="M18 24 Q24 19 32 19 Q25 22 21 26.8 Z" fill="#ffffff" opacity="0.72" />
    <path d="M36 19.2 Q42 20.5 45 24.8 Q41 22.4 36 21.2 Z" fill="#ffffff" opacity="0.65" />
    <path d="M14.2 39 Q13.8 45 15.2 49.5" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.6" />
    <path d="M49.8 39 Q50.2 45 48.8 49.5" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.6" />
    <!-- Tiny carrots on braids -->
    <g transform="translate(8.4 50.8) rotate(-74)">
      <path d="M-1.8 -3.4 Q-0.8 -6 0 -3.4 Q0.8 -6 1.8 -3.4 Z" fill="#52b855" stroke="#2d7a31" stroke-width="0.7" stroke-linejoin="round" />
      <path d="M-2.3 -3.2 Q0 -4.2 2.3 -3.2 L0 5 Z" fill="#ff8d30" stroke="#b8540b" stroke-width="0.95" stroke-linejoin="round" />
    </g>
    <g transform="translate(55.4 40.5) rotate(32)">
      <path d="M-1.8 -3.4 Q-0.8 -6 0 -3.4 Q0.8 -6 1.8 -3.4 Z" fill="#52b855" stroke="#2d7a31" stroke-width="0.7" stroke-linejoin="round" />
      <path d="M-2.3 -3.2 Q0 -4.2 2.3 -3.2 L0 5 Z" fill="#ff8d30" stroke="#b8540b" stroke-width="0.95" stroke-linejoin="round" />
    </g>
    <!-- Soft periwinkle blue ribbon -->
    <g fill="#8ab0ee" stroke="#4c6aa0" stroke-width="1.15" stroke-linejoin="round">
      <path d="M32 56.5 L25.2 54.0 Q24.2 57.0 25.8 59.4 L32 57.4 Z" />
      <path d="M32 56.5 L38.8 54.0 Q39.8 57.0 38.2 59.4 L32 57.4 Z" />
      <path d="M30.5 57.8 L27.2 62.2 L30.2 61.2 L31.6 58.2 Z" />
      <path d="M33.5 57.8 L36.8 62.2 L33.8 61.2 L32.4 58.2 Z" />
      <circle cx="32" cy="57.0" r="1.75" fill="#6f97df" />
    </g>
  `;
}

export function createPekoraSvg(className = "pekora-icon") {
  const wrap = document.createElement("span");
  wrap.className = className;
  wrap.setAttribute("role", "img");
  wrap.setAttribute("aria-label", "ぺこら");
  wrap.innerHTML = `
    <svg viewBox="-2 -2 68 68" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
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
      <svg x="23" y="8" width="74" height="74" viewBox="-2 -2 68 68">${pekoraMarkup()}</svg>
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
