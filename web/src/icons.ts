// Original hand-crafted SVG icons (Pekora motif & carrots)
// Created from scratch in code in compliance with Hololive Derivative Works Guidelines.

let svgCounter = 0;

export function createPekoraSvg(className = "pekora-icon") {
  const clipId = `peko-clip-${++svgCounter}`;
  const wrap = document.createElement("span");
  wrap.className = className;
  wrap.setAttribute("role", "img");
  wrap.setAttribute("aria-label", "ぺこら");
  wrap.innerHTML = `
    <svg viewBox="0 0 64 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <clipPath id="${clipId}">
          <circle cx="32" cy="32" r="30" />
        </clipPath>
      </defs>
      <!-- Soft circular badge -->
      <circle cx="32" cy="32" r="30" fill="#eef7ff" stroke="#5b9bd5" stroke-width="2.5" />
      <g clip-path="url(#${clipId})">
        <!-- Back light-blue twin braids -->
        <ellipse cx="13" cy="48" rx="9" ry="13" fill="#a8d5f7" stroke="#4d7ea8" stroke-width="1.8" />
        <ellipse cx="51" cy="48" rx="9" ry="13" fill="#a8d5f7" stroke="#4d7ea8" stroke-width="1.8" />
        <!-- Tiny braid carrot ornaments -->
        <path d="M10 42 L15 47 L11 49 Z" fill="#ff8426" stroke="#c85a08" stroke-width="1.1" stroke-linejoin="round" />
        <path d="M54 42 L49 47 L53 49 Z" fill="#ff8426" stroke="#c85a08" stroke-width="1.1" stroke-linejoin="round" />
        <circle cx="10.5" cy="41.5" r="1.6" fill="#4caf50" />
        <circle cx="53.5" cy="41.5" r="1.6" fill="#4caf50" />
      </g>
      <!-- Long white bunny ears -->
      <path d="M22 25 C17 11, 18 3, 23 3 C28 3, 29 12, 28 24 Z" fill="#ffffff" stroke="#4d7ea8" stroke-width="2" stroke-linejoin="round" />
      <path d="M23 22 C20 12, 21 7, 23.5 7 C26 7, 26.5 13, 26 21 Z" fill="#ffd2dc" />
      <path d="M42 25 C47 11, 46 3, 41 3 C36 3, 35 12, 36 24 Z" fill="#ffffff" stroke="#4d7ea8" stroke-width="2" stroke-linejoin="round" />
      <path d="M41 22 C44 12, 43 7, 40.5 7 C38 7, 37.5 13, 38 21 Z" fill="#ffd2dc" />
      <!-- Blue ribbon accent at ear base -->
      <path d="M25 22 L32 25 L39 22 L36 18 L32 21 L28 18 Z" fill="#4a90d9" stroke="#2d5f94" stroke-width="1.3" stroke-linejoin="round" />
      <!-- Hair crown -->
      <ellipse cx="32" cy="36" rx="18" ry="17" fill="#c7e4fb" stroke="#4d7ea8" stroke-width="2" />
      <!-- Face -->
      <ellipse cx="32" cy="40" rx="14.5" ry="13.5" fill="#fff5ee" stroke="#c99c87" stroke-width="1.4" />
      <!-- Bangs (light blue / white split) -->
      <path d="M17 36 C19 25, 27 22, 32 24 C37 22, 45 25, 47 36 C43 32, 40 30, 38 35 C35 30, 32 29, 32 35 C29 29, 26 30, 24 35 C22 31, 19 32, 17 36 Z" fill="#d8eeff" stroke="#4d7ea8" stroke-width="1.6" stroke-linejoin="round" />
      <!-- Red cheerful eyes -->
      <ellipse cx="26.2" cy="40.5" rx="2.7" ry="3.3" fill="#d9384a" />
      <ellipse cx="37.8" cy="40.5" rx="2.7" ry="3.3" fill="#d9384a" />
      <circle cx="25.4" cy="39.3" r="1.1" fill="#ffffff" />
      <circle cx="37.0" cy="39.3" r="1.1" fill="#ffffff" />
      <!-- Rosy cheeks -->
      <ellipse cx="21.5" cy="44" rx="2.4" ry="1.4" fill="#ffb3c1" opacity="0.8" />
      <ellipse cx="42.5" cy="44" rx="2.4" ry="1.4" fill="#ffb3c1" opacity="0.8" />
      <!-- Playful smile -->
      <path d="M28.5 46 Q32 50 35.5 46" fill="none" stroke="#9e5b4e" stroke-width="1.8" stroke-linecap="round" />
    </svg>
  `;
  return wrap;
}

export function createCarrotSvg(className = "carrot-icon") {
  const wrap = document.createElement("span");
  wrap.className = className;
  wrap.setAttribute("aria-hidden", "true");
  wrap.innerHTML = `
    <svg viewBox="0 0 32 32" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <!-- Green leafy top -->
      <path d="M16 9 C14 4, 10 3, 11 7 C11.5 8.5, 13.5 9.5, 16 10 Z" fill="#4caf50" stroke="#2e7d32" stroke-width="1.2" stroke-linejoin="round" />
      <path d="M16 9 C16 3, 17.5 2, 18.5 5.5 C19 7.5, 17.5 9, 16 10 Z" fill="#66bb6a" stroke="#2e7d32" stroke-width="1.2" stroke-linejoin="round" />
      <path d="M16 10 C19 5, 23 5, 21.5 8.5 C20.5 10, 18 10.5, 16 10 Z" fill="#43a047" stroke="#2e7d32" stroke-width="1.2" stroke-linejoin="round" />
      <!-- Carrot body -->
      <path d="M10.5 11.5 C10.5 9.5, 21.5 9.5, 21.5 11.5 C21.5 16.5, 18.5 27.5, 16 29.5 C13.5 27.5, 10.5 16.5, 10.5 11.5 Z" fill="#ff8a2b" stroke="#c85a08" stroke-width="1.6" stroke-linejoin="round" />
      <!-- Carrot ridges -->
      <path d="M12.5 15.5 H16.5" stroke="#d96b10" stroke-width="1.4" stroke-linecap="round" />
      <path d="M15.5 20 H19" stroke="#d96b10" stroke-width="1.4" stroke-linecap="round" />
      <path d="M13.5 24 H16.5" stroke="#d96b10" stroke-width="1.4" stroke-linecap="round" />
    </svg>
  `;
  return wrap;
}

export function createClearStampSvg() {
  return `
    <svg viewBox="0 0 110 110" width="84" height="84" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="55" cy="55" r="50" fill="#fffaf4" stroke="#e86a24" stroke-width="4" stroke-dasharray="6 4" />
      <circle cx="55" cy="55" r="42" fill="#fff1e3" stroke="#e86a24" stroke-width="2.5" />
      <!-- Mini bunny ears + carrot emblem -->
      <path d="M46 41 C42 29, 43 22, 47 22 C51 22, 51 30, 50 40 Z" fill="#ffffff" stroke="#4d7ea8" stroke-width="2" />
      <path d="M64 41 C68 29, 67 22, 63 22 C59 22, 59 30, 60 40 Z" fill="#ffffff" stroke="#4d7ea8" stroke-width="2" />
      <path d="M44 45 C44 42, 66 42, 66 45 C66 53, 59 69, 55 72 C51 69, 44 53, 44 45 Z" fill="#ff8a2b" stroke="#c85a08" stroke-width="2" />
      <text x="55" y="88" text-anchor="middle" font-size="14" font-weight="900" fill="#c84b10" font-family="sans-serif">CLEAR!</text>
    </svg>
  `;
}
