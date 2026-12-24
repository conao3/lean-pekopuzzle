// Dialogs: tutorial, menu, about, logic guide, proof log, and confirmation.
import { hasUnsavedProgress } from "./boardStatus.ts";
import {
  aboutModal,
  confirmModal,
  logicGuideModal,
  menuModal,
  proofModal,
  statsModal,
  tutorialModal,
} from "./dom.ts";
import { retryCurrentPuzzle, startNewPuzzle } from "./game.ts";
import type { Difficulty } from "./generator.ts";
import { describeAction } from "./hints.ts";
import { setLanguage } from "./language.ts";
import { openStatsModal } from "./progressUi.ts";
import { setColorTheme, setPatternMode } from "./settings.ts";
import { shareCurrentPuzzle } from "./share.ts";
import { difficultyLabel, state, ui } from "./state.ts";

export function openConfirm(dialog: {
  title: string;
  text: string;
  ok: string;
  cancel: string;
  action: () => void;
}): void {
  document.getElementById("confirmTitle")!.textContent = dialog.title;
  document.getElementById("confirmText")!.textContent = dialog.text;
  document.getElementById("confirmOkBtn")!.textContent = dialog.ok;
  document.getElementById("confirmCancelBtn")!.textContent = dialog.cancel;
  state.pendingConfirmAction = dialog.action;
  confirmModal.classList.add("open");
}

export function requestNewPuzzleWithConfirm(diff: Difficulty = state.currentDifficulty): void {
  if (state.isLoadingPuzzle) return;
  if (!hasUnsavedProgress()) {
    void startNewPuzzle(diff);
    return;
  }
  const s = ui();
  const isSwitch = diff !== state.currentDifficulty;
  openConfirm({
    title: isSwitch ? s.confirmSwitchTitle(difficultyLabel(diff)) : s.confirmNewTitle,
    text: s.confirmDefaultText,
    ok: isSwitch ? s.confirmSwitchOk : s.confirmNewOk,
    cancel: s.confirmCancelBtn,
    action: () => void startNewPuzzle(diff),
  });
}

export function requestRetryWithConfirm(): void {
  if (state.isLoadingPuzzle || !state.puzzle) return;
  if (!hasUnsavedProgress()) {
    retryCurrentPuzzle();
    return;
  }
  const s = ui();
  openConfirm({
    title: s.confirmRetryTitle,
    text: s.confirmRetryText,
    ok: s.confirmRetryOk,
    cancel: s.confirmCancelBtn,
    action: retryCurrentPuzzle,
  });
}

export function openProofModal(): void {
  if (!state.puzzle) return;
  const summaryEl = document.getElementById("proofSummary") as HTMLDivElement;
  const listEl = document.getElementById("proofList") as HTMLOListElement;
  const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const act of state.puzzle.trace) {
    const lv = Number(act.level);
    counts[lv] = (counts[lv] || 0) + 1;
  }
  summaryEl.innerHTML = "";
  const summaryText = document.createElement("div");
  summaryText.textContent = ui().proofSummary(difficultyLabel(state.puzzle.difficulty), state.puzzle.trace.length);
  summaryEl.appendChild(summaryText);

  const chipRow = document.createElement("div");
  chipRow.className = "proof-summary-chips";
  for (const lv of [1, 2, 3, 4, 5]) {
    if (!counts[lv]) continue;
    const chip = document.createElement("span");
    chip.className = `proof-level lv${lv}`;
    chip.textContent = `Lv${lv} × ${counts[lv]}`;
    chipRow.appendChild(chip);
  }
  summaryEl.appendChild(chipRow);

  listEl.innerHTML = "";
  for (const act of state.puzzle.trace) {
    const li = document.createElement("li");
    const view = describeAction(act, state.puzzle.regionGrid, undefined, state.currentLang, 1, state.colorTheme);
    const lv = document.createElement("span");
    lv.className = `proof-level lv${view.level ?? 1}`;
    lv.textContent = `Lv${view.level}`;
    li.appendChild(lv);
    li.appendChild(document.createTextNode(view.message));
    listEl.appendChild(li);
  }
  listEl.scrollTop = 0;
  document.getElementById("proofModal")!.classList.add("open");
}

function openLogicGuide(focusLv?: number, from: "stats" | "tutorial" = "stats"): void {
  state.logicGuideReturnTarget = from;
  statsModal.classList.remove("open");
  tutorialModal.classList.remove("open");
  document.getElementById("logicGuideBackBtn")!.textContent =
    from === "tutorial" ? ui().guideBackTutorialBtn : ui().guideBackBtn;
  logicGuideModal.classList.add("open");
  const card = logicGuideModal.querySelector<HTMLElement>(".modal-card");
  if (card) card.scrollTop = 0;
  if (focusLv) {
    const sec = document.getElementById(`guideLv${focusLv}`);
    sec?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

export function initModals(): void {
  const diffTabEls = Array.from(document.querySelectorAll<HTMLButtonElement>(".diff-tab"));

  diffTabEls.forEach((btn, idx) => {
    btn.onclick = () => {
      const nextDiff = (btn.dataset.diff as Difficulty) || "normal";
      if (nextDiff === state.currentDifficulty) return;
      requestNewPuzzleWithConfirm(nextDiff);
    };
    btn.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      let nextIdx = idx;
      if (e.key === "ArrowRight") nextIdx = (idx + 1) % diffTabEls.length;
      else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + diffTabEls.length) % diffTabEls.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = diffTabEls.length - 1;
      else return;
      e.preventDefault();
      diffTabEls.forEach((tab, i) => {
        tab.tabIndex = i === nextIdx ? 0 : -1;
      });
      diffTabEls[nextIdx]?.focus();
    });
  });

  document.getElementById("openLogicGuideBtn")!.onclick = () => openLogicGuide(undefined, "stats");

  document.getElementById("tutorialLogicGuideBtn")!.onclick = () =>
    openLogicGuide(undefined, "tutorial");

  document.getElementById("logicGuideBackBtn")!.onclick = () => {
    logicGuideModal.classList.remove("open");
    if (state.logicGuideReturnTarget === "tutorial") {
      tutorialModal.classList.add("open");
    } else {
      openStatsModal();
    }
  };

  document.getElementById("logicGuideCloseBtn")!.onclick = () =>
    logicGuideModal.classList.remove("open");

  document.querySelectorAll<HTMLButtonElement>(".stats-lv-chip[data-guide-lv]").forEach((btn) => {
    btn.onclick = () => openLogicGuide(Number(btn.dataset.guideLv));
  });

  document.getElementById("confirmOkBtn")!.onclick = () => {
    confirmModal.classList.remove("open");
    const action = state.pendingConfirmAction;
    state.pendingConfirmAction = null;
    if (action) action();
  };

  document.getElementById("confirmCancelBtn")!.onclick = () => {
    state.pendingConfirmAction = null;
    confirmModal.classList.remove("open");
  };

  document.getElementById("menuThemeBtn")!.onclick = () => {
    setColorTheme(state.colorTheme === "pastel" ? "cud" : "pastel");
  };

  document.getElementById("menuPatternBtn")!.onclick = () => {
    setPatternMode(!state.patternMode);
  };

  document.getElementById("helpBtn")!.onclick = () => tutorialModal.classList.add("open");
  document.getElementById("menuBtn")!.onclick = () => menuModal.classList.add("open");
  document.getElementById("menuCloseBtn")!.onclick = () => menuModal.classList.remove("open");

  document.getElementById("menuShareBtn")!.onclick = () => {
    menuModal.classList.remove("open");
    void shareCurrentPuzzle(false);
  };

  document.getElementById("menuProofBtn")!.onclick = () => {
    menuModal.classList.remove("open");
    openProofModal();
  };

  document.getElementById("menuAboutBtn")!.onclick = () => {
    menuModal.classList.remove("open");
    aboutModal.classList.add("open");
  };

  document.getElementById("aboutBtn")!.onclick = () => aboutModal.classList.add("open");

  document.getElementById("langToggleBtn")!.onclick = () => {
    setLanguage(state.currentLang === "ja" ? "en" : "ja");
  };

  document.getElementById("menuLangBtn")!.onclick = () => {
    setLanguage(state.currentLang === "ja" ? "en" : "ja");
  };

  document.getElementById("aboutCloseBtn")!.onclick = () => aboutModal.classList.remove("open");
  document.getElementById("closeTutorialBtn")!.onclick = () => tutorialModal.classList.remove("open");
  document.getElementById("proofCloseBtn")!.onclick = () => proofModal.classList.remove("open");
  const shell = document.querySelector<HTMLElement>(".app-shell")!;
  let returnFocus: HTMLElement | null = null;

  const dialogObserver = new MutationObserver(() => {
    const open = document.querySelector<HTMLElement>(".modal-backdrop.open");
    if (open) {
      if (open.contains(document.activeElement)) return;
      if (!shell.inert) returnFocus = document.activeElement as HTMLElement | null;
      shell.inert = true;
      open.tabIndex = -1;
      open.focus({ preventScroll: true });
    } else {
      shell.inert = false;
      returnFocus?.focus({ preventScroll: true });
      returnFocus = null;
    }
  });

  for (const modal of [
    tutorialModal,
    menuModal,
    proofModal,
    aboutModal,
    statsModal,
    confirmModal,
    logicGuideModal,
  ]) {
    dialogObserver.observe(modal, { attributes: true, attributeFilter: ["class"] });
    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        modal.classList.remove("open");
        if (modal === confirmModal) state.pendingConfirmAction = null;
      }
    });
  }
}
