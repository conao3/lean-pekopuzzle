// Share links, clipboard copy, and the toast.
import { formatSolveTime } from "./boardStatus.ts";
import { clearShareBtnEl, clearShareBtnLabelEl, clearShareIconEl, toastEl } from "./dom.ts";
import type { VerifiedPuzzle } from "./generator.ts";
import { encodeBoardCode } from "./shareCode.ts";
import { difficultyLabel, state, ui } from "./state.ts";

let shareToastTimer: ReturnType<typeof setTimeout> | null = null;
let clearShareResetTimer: ReturnType<typeof setTimeout> | null = null;

const SHARE_ICON_MARKUP =
  '<circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><line x1="8.6" y1="13.5" x2="15.4" y2="17.5" /><line x1="15.4" y1="6.5" x2="8.6" y2="10.5" />';

const CHECK_ICON_MARKUP = '<polyline points="20 6 9 17 4 12" />';

export function getBoardShareUrl(p: VerifiedPuzzle): string {
  const url = new URL(window.location.origin + window.location.pathname);
  url.searchParams.set("b", encodeBoardCode(p.flatRegions));
  return url.toString();
}

export function clearBoardUrlParam(): void {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("b")) return;
    url.searchParams.delete("b");
    window.history.replaceState(null, "", url.toString());
  } catch {
    // Ignore history API restrictions
  }
}

export function showToast(msg: string): void {
  if (shareToastTimer !== null) {
    clearTimeout(shareToastTimer);
  }
  toastEl.textContent = msg;
  toastEl.classList.add("active");
  shareToastTimer = setTimeout(() => {
    shareToastTimer = null;
    toastEl.classList.remove("active");
    toastEl.textContent = "";
  }, 2200);
}

export function resetClearShareButton(): void {
  if (clearShareResetTimer !== null) {
    clearTimeout(clearShareResetTimer);
    clearShareResetTimer = null;
  }
  clearShareBtnEl.classList.remove("copied");
  clearShareIconEl.innerHTML = SHARE_ICON_MARKUP;
  clearShareBtnLabelEl.textContent = ui().clearShareBtn;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy execCommand copy
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function shareCurrentPuzzle(fromClearOverlay = false): Promise<void> {
  if (!state.puzzle) return;
  const s = ui();
  const url = getBoardShareUrl(state.puzzle);

  const isCoarsePointer = Boolean(window.matchMedia?.("(pointer: coarse)").matches);
  if (isCoarsePointer && typeof navigator.share === "function") {
    try {
      const text =
        state.isCleared && state.lastClearSummary
          ? s.shareClearedText(
              difficultyLabel(state.puzzle.difficulty),
              state.puzzle.maxLevelUsed,
              formatSolveTime(state.lastClearSummary.elapsedMs),
              state.lastClearSummary.clearStyle,
            )
          : s.shareText(difficultyLabel(state.puzzle.difficulty), state.puzzle.maxLevelUsed);
      await navigator.share({
        title: s.headerTitle,
        text,
        url,
      });
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      // Fall through to clipboard copy if Web Share fails
    }
  }

  const copied = await copyTextToClipboard(url);
  if (copied) {
    showToast(s.shareCopiedToast);
    if (fromClearOverlay) {
      resetClearShareButton();
      clearShareBtnEl.classList.add("copied");
      clearShareIconEl.innerHTML = CHECK_ICON_MARKUP;
      clearShareBtnLabelEl.textContent = s.clearShareCopiedBtn;
      clearShareResetTimer = setTimeout(() => {
        resetClearShareButton();
      }, 2200);
    }
  } else {
    showToast(s.shareCopyFailedToast);
  }
}
