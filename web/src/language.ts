// Language switching and the localized page text.
import { updateAutoAssistSummary } from "./assistController.ts";
import { clearShareBtnEl, clearShareBtnLabelEl, countDisplayEl } from "./dom.ts";
import { DIFFICULTY_CONFIG, SIZE, type Difficulty } from "./generator.ts";
import { LANG_STORAGE_NAME, getCoordHeaders, type Lang } from "./i18n.ts";
import { openProofModal } from "./modals.ts";
import { openStatsModal, renderImportStatus, updateSaveWarning } from "./progressUi.ts";
import { render } from "./render.ts";
import { saveSetting } from "./settings.ts";
import { difficultyLabel, state, themeLabel, ui } from "./state.ts";
import { STATIC_ATTRIBUTES, STATIC_HTML, STATIC_TEXT } from "./staticText.ts";

export function applyLanguageUI(): void {
  const s = ui();
  document.documentElement.lang = state.currentLang;
  document.title = s.pageTitle;

  for (const [id, text] of Object.entries(STATIC_TEXT)) {
    document.getElementById(id)!.textContent = text(s);
  }
  for (const [id, html] of Object.entries(STATIC_HTML)) {
    document.getElementById(id)!.innerHTML = html(s);
  }
  for (const [id, attribute, text] of STATIC_ATTRIBUTES) {
    document.getElementById(id)!.setAttribute(attribute, text(s));
  }
  document.querySelectorAll<HTMLButtonElement>(".diff-tab").forEach((btn) => {
    const d = btn.dataset.diff as Difficulty | undefined;
    if (d && DIFFICULTY_CONFIG[d]) btn.textContent = difficultyLabel(d);
  });

  // Update board coordinates (Shogi files/ranks for ja; A..I / 1..9 for en)
  const coords = getCoordHeaders(state.currentLang);
  const colSpans = document.querySelectorAll(".coord-cols span");
  colSpans.forEach((sp, i) => {
    if (coords.cols[i] !== undefined) sp.textContent = coords.cols[i];
  });
  const rowSpans = document.querySelectorAll(".coord-rows span");
  rowSpans.forEach((sp, i) => {
    if (coords.rows[i] !== undefined) sp.textContent = coords.rows[i];
  });

  if (clearShareBtnEl.classList.contains("copied")) {
    clearShareBtnLabelEl.textContent = s.clearShareCopiedBtn;
  }
  document.getElementById("menuThemeBtn")!.textContent = s.menuThemeLabel(themeLabel(state.colorTheme));
  document.getElementById("menuPatternBtn")!.textContent = s.menuPatternLabel(state.patternMode);
  updateAutoAssistSummary();
  updateSaveWarning();
  renderImportStatus();
  s.guideSections.forEach((sec, idx) => {
    const el = document.getElementById(`guideLv${idx + 1}`);
    if (!el) return;
    const badge = el.querySelector(".guide-badge");
    const pts = el.querySelector(".guide-pts");
    const desc = el.querySelector(".guide-desc");
    if (badge) badge.textContent = sec.badge;
    if (pts) pts.textContent = sec.pts;
    if (desc) desc.innerHTML = sec.descHtml;
  });
  if (state.logicGuideReturnTarget === "tutorial") {
    document.getElementById("logicGuideBackBtn")!.textContent = s.guideBackTutorialBtn;
  }

  if (document.getElementById("statsModal")?.classList.contains("open")) {
    openStatsModal();
  }
  if (document.getElementById("proofModal")?.classList.contains("open")) {
    openProofModal();
  }
  if (state.puzzle) {
    render();
  } else {
    countDisplayEl.textContent = s.remainingCount(SIZE);
  }
}

export function setLanguage(lang: Lang): void {
  state.currentLang = lang;
  saveSetting(LANG_STORAGE_NAME, lang);
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has("lang")) {
      url.searchParams.set("lang", lang);
      window.history.replaceState(null, "", url.toString());
    }
  } catch {
    // Ignore history API restrictions
  }
  applyLanguageUI();
}
