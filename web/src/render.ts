// Draws the board, status, clear overlay, and help card from the shared state.
import { autoAssist, interruptAutoAssist } from "./assistController.ts";
import { countPlaced, formatSolveTime } from "./boardStatus.ts";
import { createRegionBordersSvg, renderCellMark } from "./boardView.ts";
import {
  boardCardEl,
  boardEl,
  clearOverlayEl,
  clearStampBadgeEl,
  clearStyleChipEl,
  clearTimeValueEl,
  countDisplayEl,
  explainLastBtnEl,
  hintApplyBtnEl,
  hintBtnEl,
  hintCardEl,
  hintChainListEl,
  hintLegendEl,
  hintPillEl,
  hintTextEl,
  livesListEl,
  redoBtnEl,
  sharedChipEl,
  statusEl,
  undoBtnEl,
} from "./dom.ts";
import { retryCurrentPuzzle, startNewPuzzle, toggleExcludeAt, togglePekoraAt } from "./game.ts";
import {
  EXCLUDED,
  PLACED,
  SIZE,
  UNKNOWN,
  computeClearBonus,
  getRegionMeta,
  type ClearStyle,
  type ColorTheme,
  type VerifiedPuzzle,
} from "./generator.ts";
import { describeHint, describeMoveExplanation } from "./hints.ts";
import {
  PEKORA_ICON_URLS,
  createCarrotSvg,
  createClearStampSvg,
  createPekoraSvg,
} from "./icons.ts";
import {
  clearPendingTap,
  commitPendingTap,
  onCellKey,
  reserveDoubleTap,
  resetPointer,
} from "./pointer.ts";
import { MAX_LIVES, difficultyLabel, moveHistory, state, ui } from "./state.ts";

let renderedPuzzleRef: VerifiedPuzzle | null = null;
let renderedThemeRef: ColorTheme | null = null;
let borderSvgEl: SVGSVGElement | null = null;
let renderedStampStyle: ClearStyle = "normal";

export function initStaticIcons(): void {
  // Preload SVG icons so first placement and clear stamp render without decode delay
  for (const src of PEKORA_ICON_URLS) {
    const img = new Image();
    img.src = src;
  }

  const pillIcon = document.getElementById("pillPekoraIcon") as HTMLSpanElement;
  pillIcon.innerHTML = "";
  pillIcon.appendChild(createPekoraSvg("pekora-icon"));
  for (const id of ["tutorialIcon", "aboutIcon"]) {
    document.getElementById(id)?.appendChild(createPekoraSvg("pekora-icon", "normal"));
  }
  document.getElementById("statsIcon")?.appendChild(createPekoraSvg("pekora-icon", "clear"));

  livesListEl.innerHTML = "";
  for (let i = 0; i < MAX_LIVES; i++) {
    const icon = createCarrotSvg("carrot-icon");
    icon.dataset.life = String(i);
    livesListEl.appendChild(icon);
  }

  clearStampBadgeEl.innerHTML = createClearStampSvg();
}

function rebuildBoardDom(p: VerifiedPuzzle): void {
  boardEl.innerHTML = "";
  state.cellEls = [];
  for (let r = 0; r < SIZE; r++) {
    const rowEls: HTMLDivElement[] = [];
    for (let c = 0; c < SIZE; c++) {
      const cell = document.createElement("div");
      const reg = p.regionGrid[r][c];
      cell.className = "cell";
      cell.setAttribute("role", "button");
      cell.tabIndex = r === 0 && c === 0 ? 0 : -1;
      cell.addEventListener("focus", () => {
        const previous = boardEl.querySelector<HTMLElement>('[tabindex="0"]');
        if (previous) previous.tabIndex = -1;
        cell.tabIndex = 0;
      });
      cell.addEventListener("keydown", (e) => onCellKey(e, r, c));
      cell.addEventListener("click", (e) => {
        if (e.detail === 0) {
          if (autoAssist.isAutoPlacing) {
            clearPendingTap();
            interruptAutoAssist();
            return;
          }
          toggleExcludeAt(r, c);
        }
      });
      cell.dataset.r = String(r);
      cell.dataset.c = String(c);
      cell.dataset.reg = String(reg);
      cell.dataset.mark = "empty";
      cell.style.backgroundColor = getRegionMeta(reg)?.color || "#e0e0e0";

      cell.addEventListener("pointerdown", (e) => {
        if (state.gameOver || state.isCleared || state.isLoadingPuzzle || !e.isPrimary) return;
        resetPointer();
        if (autoAssist.isAutoPlacing) {
          e.preventDefault();
          clearPendingTap();
          interruptAutoAssist();
          return;
        }
        if (e.pointerType === "mouse" && e.button === 2) {
          e.preventDefault();
          if (state.pendingTap?.r === r && state.pendingTap.c === c) clearPendingTap();
          else commitPendingTap();
          togglePekoraAt(r, c);
          return;
        }
        if (e.button !== 0) return;
        e.preventDefault();
        const doubleTap = reserveDoubleTap(r, c, e.timeStamp);
        if (state.isCleared || state.gameOver) return;
        state.activePointer = { id: e.pointerId, x: e.clientX, y: e.clientY, r, c, moved: false, doubleTap };
        try {
          cell.setPointerCapture(e.pointerId);
        } catch {
          return;
        }
      });

      boardEl.appendChild(cell);
      rowEls.push(cell);
    }
    state.cellEls.push(rowEls);
  }
  borderSvgEl = createRegionBordersSvg(p.regionGrid, state.colorTheme);
  boardEl.appendChild(borderSvgEl);
  renderedPuzzleRef = p;
  renderedThemeRef = state.colorTheme;
}

export function render(): void {
  if (!state.puzzle) return;
  const hintPanel = state.helpPanel?.kind === "hint" ? state.helpPanel : null;
  const explainPanel = state.helpPanel?.kind === "explain" ? state.helpPanel : null;
  const activeHint = hintPanel?.hint;
  const activeExplanation = explainPanel?.explanation ?? null;
  const hintPremiseSet = new Set<string>();
  const hintScopeSet = new Set<string>();
  const hintTargetSet = new Set<string>();
  let hintTargetKind: "exclude" | "place" | "mistake" | null = null;
  if (activeHint) {
    for (const [hr, hc] of activeHint.premiseCells) {
      hintPremiseSet.add(`${hr},${hc}`);
    }
    for (const [hr, hc] of activeHint.scopeCells) {
      hintScopeSet.add(`${hr},${hc}`);
    }
    for (const [tr, tc] of activeHint.targets) {
      hintTargetSet.add(`${tr},${tc}`);
    }
    if (activeHint.kind === "mistakeX") {
      hintTargetKind = "mistake";
    } else if (activeHint.action.rule === "placeSingle") {
      hintTargetKind = "place";
    } else {
      hintTargetKind = "exclude";
    }
  } else if (activeExplanation) {
    const step = activeExplanation.steps[state.activeExplainStepIdx];
    if (step) {
      for (const [hr, hc] of step.premiseCells) {
        hintPremiseSet.add(`${hr},${hc}`);
      }
      for (const [hr, hc] of step.scopeCells) {
        hintScopeSet.add(`${hr},${hc}`);
      }
      hintTargetSet.add(`${step.target[0]},${step.target[1]}`);
      hintTargetKind = step.action.rule === "placeSingle" ? "place" : "exclude";
    } else {
      hintTargetSet.add(`${activeExplanation.move.r},${activeExplanation.move.c}`);
      hintTargetKind =
        activeExplanation.kind === "mistakeX"
          ? "mistake"
          : activeExplanation.move.mark === PLACED
            ? "place"
            : "exclude";
    }
  }

  if (renderedPuzzleRef !== state.puzzle) {
    rebuildBoardDom(state.puzzle);
  } else if (renderedThemeRef !== state.colorTheme) {
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const reg = state.puzzle.regionGrid[r][c];
        state.cellEls[r][c].style.backgroundColor = getRegionMeta(reg)?.color || "#e0e0e0";
      }
    }
    const nextBorderSvg = createRegionBordersSvg(state.puzzle.regionGrid, state.colorTheme);
    if (borderSvgEl) {
      borderSvgEl.replaceWith(nextBorderSvg);
    } else {
      boardEl.appendChild(nextBorderSvg);
    }
    borderSvgEl = nextBorderSvg;
    renderedThemeRef = state.colorTheme;
  }

  const canTapNext = state.isCleared && !state.isSweepingClear;
  boardEl.classList.toggle("cleared-board", canTapNext);
  boardCardEl.classList.toggle("cleared-board", canTapNext);
  const endedOrLoading = state.isLoadingPuzzle || state.gameOver || state.isCleared;
  hintBtnEl.disabled = endedOrLoading;
  hintBtnEl.setAttribute("aria-expanded", String(Boolean(hintPanel)));
  explainLastBtnEl.setAttribute("aria-expanded", String(state.helpPanel?.kind === "explain"));
  undoBtnEl.disabled = !moveHistory.canUndo || endedOrLoading;
  redoBtnEl.disabled = !moveHistory.canRedo || endedOrLoading;
  explainLastBtnEl.disabled = !state.lastMove || endedOrLoading;
  boardEl.classList.toggle("theme-cud", state.colorTheme === "cud");
  boardEl.classList.toggle("pattern-mode", state.patternMode);

  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const cell = state.cellEls[r][c];
      const key = `${r},${c}`;
      const val = state.stateGrid[r][c];
      const isRevealed = state.gameOver && state.puzzle.solutionCols[r] === c && val !== PLACED;

      cell.classList.toggle("ended-cell", state.gameOver || state.isCleared);
      cell.classList.toggle("wrong-flash", state.wrongFlashGrid[r][c]);
      cell.classList.toggle(
        "last-mistake",
        Boolean(state.gameOver && state.lastMistakeCell && state.lastMistakeCell.r === r && state.lastMistakeCell.c === c),
      );
      const isHintTarget = hintTargetSet.has(key);
      cell.classList.toggle("hint-premise", hintPremiseSet.has(key));
      cell.classList.toggle("hint-scope", hintScopeSet.has(key));
      cell.classList.toggle("hint-target", isHintTarget);
      cell.classList.toggle(
        "hint-target-exclude",
        isHintTarget && hintTargetKind === "exclude" && val === UNKNOWN,
      );
      cell.classList.toggle("hint-target-place", isHintTarget && hintTargetKind === "place");
      cell.classList.toggle("revealed-pekora", isRevealed);

      const desiredMark =
        val === PLACED ? "placed" : isRevealed ? "revealed" : val === EXCLUDED ? "x" : "empty";

      renderCellMark(cell, desiredMark, state.currentLang, state.popCellKey === key ? "pop" : undefined);
      if (cell.getAttribute("aria-disabled") !== String(endedOrLoading)) {
        cell.setAttribute("aria-disabled", String(endedOrLoading));
      }
    }
  }

  state.popCellKey = null;

  const s = ui();
  const remaining = Math.max(0, SIZE - countPlaced());
  countDisplayEl.textContent = s.remainingCount(remaining);

  livesListEl.querySelectorAll(".carrot-icon").forEach((el, idx) => {
    el.classList.toggle("lost", idx >= state.lives);
  });

  const clearOverlayVisible = state.isCleared && !state.isSweepingClear;
  clearOverlayEl.classList.toggle("active", clearOverlayVisible);
  clearOverlayEl.setAttribute("aria-hidden", String(!clearOverlayVisible));
  const shownClearStyle: ClearStyle =
    state.isCleared && state.lastClearSummary ? state.lastClearSummary.clearStyle : "normal";
  if (state.isCleared && renderedStampStyle !== shownClearStyle) {
    clearStampBadgeEl.innerHTML = createClearStampSvg(shownClearStyle);
    renderedStampStyle = shownClearStyle;
  }
  clearOverlayEl.classList.toggle("style-pekora-only", shownClearStyle === "pekora-only");
  clearOverlayEl.classList.toggle("style-x-only", shownClearStyle === "x-only");
  clearStyleChipEl.hidden = shownClearStyle === "normal";
  clearStyleChipEl.textContent =
    shownClearStyle === "pekora-only"
      ? s.clearStyleChip.pekoraOnly
      : shownClearStyle === "x-only"
        ? s.clearStyleChip.xOnly
        : "";
  if (state.lastClearSummary) {
    clearTimeValueEl.textContent = formatSolveTime(state.lastClearSummary.elapsedMs);
  }

  const sharedChipVisible = state.isSharedArrival && !state.isCleared && !state.gameOver && !state.isLoadingPuzzle;
  sharedChipEl.classList.toggle("active", sharedChipVisible);
  sharedChipEl.setAttribute("aria-hidden", String(!sharedChipVisible));
  if (sharedChipVisible) {
    sharedChipEl.textContent = s.statusSharedPuzzle(
      difficultyLabel(state.puzzle.difficulty),
      state.puzzle.maxLevelUsed,
    );
  }

  if (hintPanel) {
    const view = activeHint ? describeHint(activeHint, state.puzzle.regionGrid, state.currentLang, state.colorTheme) : {
      message: hintPanel.pending ? s.hintSearching : s.hintUnavailable(state.hintLimit),
      tag: s.hintBtn,
      level: null,
      legend: "",
      applyLabel: "",
    };
    hintCardEl.classList.remove("explain-mode");
    hintTextEl.textContent = view.message;
    hintChainListEl.innerHTML = "";
    hintPillEl.className = view.level !== null ? `hint-pill lv${view.level}` : "hint-pill";
    hintPillEl.textContent = view.tag;
    if (view.level !== null) {
      const lv = document.createElement("span");
      lv.className = "hint-level";
      lv.textContent = `Lv${view.level}`;
      hintPillEl.appendChild(lv);
    }
    hintLegendEl.textContent = view.legend;
    hintApplyBtnEl.hidden = !activeHint;
    hintApplyBtnEl.textContent = view.applyLabel;
    hintCardEl.classList.add("open");
  } else if (explainPanel) {
    const view = activeExplanation
      ? describeMoveExplanation(activeExplanation, state.puzzle.regionGrid, state.currentLang, state.colorTheme)
      : {
          tag: s.explainLastBtn,
          level: null,
          legend: "",
          message: s.explainSearching,
          steps: [],
          canRemoveMistake: false,
          removeLabel: "",
        };
    hintCardEl.classList.add("explain-mode");
    hintTextEl.textContent = view.message;
    hintPillEl.className = view.level !== null ? `hint-pill lv${view.level}` : "hint-pill";
    hintPillEl.textContent = view.tag;
    if (view.level !== null) {
      const lv = document.createElement("span");
      lv.className = "hint-level";
      lv.textContent = `Lv${view.level}`;
      hintPillEl.appendChild(lv);
    }
    hintLegendEl.textContent = view.legend;
    hintChainListEl.innerHTML = "";
    view.steps.forEach((stepItem, idx) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = idx === state.activeExplainStepIdx ? "hint-chain-btn active" : "hint-chain-btn";
      const num = document.createElement("span");
      num.className = "hint-chain-num";
      num.textContent = `${idx + 1}.`;
      const lv = document.createElement("span");
      lv.className = `proof-level lv${stepItem.level}`;
      lv.textContent = `Lv${stepItem.level}`;
      const msg = document.createElement("span");
      msg.textContent = stepItem.message;
      btn.appendChild(num);
      btn.appendChild(lv);
      btn.appendChild(msg);
      btn.onclick = () => {
        state.activeExplainStepIdx = idx;
        render();
      };
      li.appendChild(btn);
      hintChainListEl.appendChild(li);
    });
    hintApplyBtnEl.hidden = !view.canRemoveMistake;
    hintApplyBtnEl.textContent = view.removeLabel;
    hintCardEl.classList.add("open");
  } else {
    hintCardEl.classList.remove("open", "explain-mode");
    hintChainListEl.innerHTML = "";
  }

  statusEl.className = "message-banner";
  statusEl.innerHTML = "";
  if (state.isCleared && state.isSweepingClear) {
    statusEl.classList.add("clear");
    const msg = document.createElement("span");
    msg.textContent = s.statusSweeping;
    statusEl.appendChild(msg);
  } else if (state.isCleared) {
    statusEl.classList.add("clear");
    const msgWrap = document.createElement("div");
    const msg = document.createElement("span");
    const style = state.lastClearSummary ? state.lastClearSummary.clearStyle : "normal";
    msg.textContent =
      style === "pekora-only"
        ? s.statusClearedPekoraOnly
        : style === "x-only"
          ? s.statusClearedXOnly
          : s.statusCleared;
    msgWrap.appendChild(msg);
    if (state.lastClearSummary) {
      const bonus = computeClearBonus(
        state.lastClearSummary.difficulty,
        state.lastClearSummary.lives,
        state.lastClearSummary.hintsUsed,
        state.currentLang,
        state.lastClearSummary.clearStyle,
      );
      const parts =
        state.lastClearSummary.sweepPoints > 0
          ? [s.remainingCellsPart(state.lastClearSummary.sweepPoints), ...bonus.parts]
          : bonus.parts;
      const sub = document.createElement("span");
      sub.className = "clear-bonus-line";
      sub.textContent = s.clearBonusLine(state.lastClearSummary.total, parts);
      msgWrap.appendChild(sub);
    }
    statusEl.appendChild(msgWrap);
  } else if (state.gameOver) {
    statusEl.classList.add("gameover");
    const msg = document.createElement("span");
    msg.textContent = s.statusGameOver;
    const actions = document.createElement("span");
    actions.className = "banner-actions";
    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.className = "banner-sub-btn";
    retryBtn.textContent = s.retryBtn;
    retryBtn.onclick = () => retryCurrentPuzzle();
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "next-stage-btn";
    btn.textContent = s.newPuzzleBtn;
    btn.onclick = () => startNewPuzzle(state.currentDifficulty);
    actions.appendChild(retryBtn);
    actions.appendChild(btn);
    statusEl.appendChild(msg);
    statusEl.appendChild(actions);
  } else {
    statusEl.classList.add("playing");
    statusEl.textContent = s.statusPlaying;
  }
}
