// Original vector SVG icons (traced Pekora SVGs + hand-crafted SVG carrots & clear badge)
// Created in compliance with Hololive Derivative Works Guidelines.
// Every gradient id is suffixed with a per-instance counter so SVGs never collide.

let svgCounter = 0;

export function createPekoraSvg(className = "pekora-icon", variant: "normal" | "clear" = "normal") {
  const wrap = document.createElement("span");
  wrap.className = className;
  const img = document.createElement("img");
  img.className = "pekora-img";
  img.src = variant === "clear" ? "/pekora-clear.svg" : "/pekora.svg";
  img.alt = "Pekora";
  img.draggable = false;
  wrap.appendChild(img);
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
      <image href="/pekora-clear.svg" x="20" y="6" width="80" height="80" preserveAspectRatio="xMidYMid meet" />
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
