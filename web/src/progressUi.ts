// Score pill, floating points, statistics dialog, and score backup import and export.
import {
  BACKUP_FILE_NAME,
  MAX_BACKUP_BYTES,
  encodeBackup,
  parseBackup,
  type Backup,
} from "./backup.ts";
import { floatLayerEl, hintLimitEl, scoreDisplayEl, scorePillBtnEl, statsModal } from "./dom.ts";
import { SIZE, getRankInfo } from "./generator.ts";
import { LANG_STORAGE_NAME } from "./i18n.ts";
import { setLanguage } from "./language.ts";
import { openConfirm } from "./modals.ts";
import {
  AUTO_EXCLUDE_KEY,
  AUTO_PLACE_KEY,
  COLOR_THEME_KEY,
  HINT_LIMIT_KEY,
  PATTERN_MODE_KEY,
} from "./preferences.ts";
import { BACKUP_KEY, PROGRESS_KEY, lowersProgress } from "./progress.ts";
import {
  saveSetting,
  setAutoExclude,
  setAutoPlace,
  setColorTheme,
  setPatternMode,
} from "./settings.ts";
import { scores, state, ui } from "./state.ts";

let importStatus: "importDone" | "importInvalid" | "importFailed" | null = null;
const STORED_KEYS = [
  PROGRESS_KEY,
  BACKUP_KEY,
  LANG_STORAGE_NAME,
  COLOR_THEME_KEY,
  PATTERN_MODE_KEY,
  AUTO_EXCLUDE_KEY,
  AUTO_PLACE_KEY,
  HINT_LIMIT_KEY,
];
const importFileEl = document.getElementById("importFile") as HTMLInputElement;

export function updateSaveWarning(): void {
  const warning = document.getElementById("saveWarning")!;
  warning.hidden = !scores.unsaved && !state.settingError;
  warning.textContent = warning.hidden ? "" : ui().saveWarning;
}

function refreshScoreUI(): void {
  updateSaveWarning();
  if (!state.isSweepingClear) updateScorePill();
  if (statsModal.classList.contains("open")) openStatsModal();
}

export function saveProgress(): void {
  void scores.flush().then(refreshScoreUI);
}

export function renderImportStatus(): void {
  const el = document.getElementById("importStatus")!;
  el.hidden = importStatus === null;
  el.textContent = importStatus === null ? "" : ui()[importStatus];
}

function setImportStatus(status: typeof importStatus): void {
  importStatus = status;
  renderImportStatus();
}

async function restoreBackup({ progress, settings }: Backup): Promise<void> {
  if (!(await scores.replace(progress))) {
    openStatsModal();
    setImportStatus("importFailed");
    return;
  }
  setLanguage(settings.currentLang);
  setColorTheme(settings.colorTheme);
  setPatternMode(settings.patternMode);
  setAutoExclude(settings.autoExcludeOnPlace);
  // Restoring a setting must not play moves on the current board.
  setAutoPlace(settings.autoPlaceOnBasic, false);
  state.hintLimit = settings.hintLimit;
  hintLimitEl.value = String(state.hintLimit);
  saveSetting(HINT_LIMIT_KEY, hintLimitEl.value);
  refreshScoreUI();
  openStatsModal();
  setImportStatus("importDone");
}

async function importBackupFile(file: File): Promise<void> {
  let backup: Backup;
  try {
    if (file.size > MAX_BACKUP_BYTES) throw new Error("Backup file is too large");
    backup = parseBackup(await file.text(), STORED_KEYS);
  } catch {
    setImportStatus("importInvalid");
    return;
  }
  setImportStatus(null);
  if (!lowersProgress(scores.value, backup.progress)) {
    await restoreBackup(backup);
    return;
  }
  const s = ui();
  statsModal.classList.remove("open");
  openConfirm({
    title: s.confirmImportTitle,
    text: s.confirmImportText(scores.value.totalPoints, backup.progress.totalPoints),
    ok: s.confirmImportOk,
    cancel: s.confirmImportCancel,
    action: () => void restoreBackup(backup),
  });
}

export function updateScorePill(bump = false, overridePoints?: number): void {
  const shown = overridePoints ?? scores.value.totalPoints;
  const text = `${shown}pt`;
  if (scoreDisplayEl.textContent !== text) scoreDisplayEl.textContent = text;
  if (bump) scorePillBtnEl.classList.add("bump");
}

export function showFloatingPoints(
  r: number,
  c: number,
  points: number,
  label: string,
  level: number,
  mini = false,
): void {
  const el = document.createElement("div");
  el.className = "float-pts";
  if (mini) el.classList.add("sweep-mini");
  if (level === 3) el.classList.add("lv3");
  if (level === 4) el.classList.add("lv4");
  if (level >= 5) el.classList.add("lv5");
  el.textContent = label ? `+${points}pt ${label}` : `+${points}pt`;
  const rawLeft = ((c + 0.5) / SIZE) * 100;
  const rawTop = ((r + 0.5) / SIZE) * 100;
  el.style.left = `${Math.min(mini ? 92 : 80, Math.max(mini ? 8 : 20, rawLeft))}%`;
  el.style.top = `${Math.max(10, rawTop)}%`;
  floatLayerEl.appendChild(el);
  setTimeout(() => el.remove(), mini ? 600 : 1100);
}

export function openStatsModal(): void {
  const progress = scores.value;
  const s = ui();
  const rank = getRankInfo(progress.totalPoints, state.currentLang);
  document.getElementById("statsRankTitle")!.textContent = rank.title;
  document.getElementById("statsTotalPoints")!.textContent = `${progress.totalPoints}pt`;
  const nextEl = document.getElementById("statsNextRank")!;
  const barEl = document.getElementById("statsProgressBar") as HTMLDivElement;
  if (rank.nextPoints !== null) {
    const remain = Math.max(0, rank.nextPoints - progress.totalPoints);
    nextEl.textContent = s.statsNextRank(remain);
    const pct = Math.min(100, Math.round((progress.totalPoints / rank.nextPoints) * 100));
    barEl.style.width = `${pct}%`;
  } else {
    nextEl.textContent = s.statsMaxRank;
    barEl.style.width = "100%";
  }
  document.getElementById("statsCleared")!.textContent = String(progress.clearedCount);
  document.getElementById("statsStreak")!.textContent = String(progress.streak);
  document.getElementById("statsBestStreak")!.textContent = String(progress.bestStreak);
  document.getElementById("statsLv1")!.textContent = s.statsLvCount(progress.levelCounts[0]);
  document.getElementById("statsLv2")!.textContent = s.statsLvCount(progress.levelCounts[1]);
  document.getElementById("statsLv3")!.textContent = s.statsLvCount(progress.levelCounts[2]);
  document.getElementById("statsLv4")!.textContent = s.statsLvCount(progress.levelCounts[3]);
  document.getElementById("statsLv5")!.textContent = s.statsLvCount(progress.levelCounts[4]);
  document.getElementById("statsModal")!.classList.add("open");
}

export function initProgressUi(): void {
  window.addEventListener("storage", (event) => {
    if (event.key !== PROGRESS_KEY && event.key !== null) return;
    scores.refresh();
    refreshScoreUI();
  });

  document.getElementById("exportBtn")!.onclick = () => {
    let stored: Record<string, string | null> | null = null;
    try {
      stored = Object.fromEntries(STORED_KEYS.map((key) => [key, localStorage.getItem(key)]));
    } catch {
      state.settingError = true;
      updateSaveWarning();
    }
    const { currentLang, colorTheme, patternMode, autoExcludeOnPlace, autoPlaceOnBasic, hintLimit } = state;
    const currentSettings = { currentLang, colorTheme, patternMode, autoExcludeOnPlace, autoPlaceOnBasic, hintLimit };
    const data = encodeBackup(stored, scores.value, currentSettings);
    const link = document.createElement("a");
    link.download = BACKUP_FILE_NAME;
    link.href = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  document.getElementById("importBtn")!.onclick = () => importFileEl.click();

  importFileEl.onchange = () => {
    const file = importFileEl.files?.[0];
    importFileEl.value = "";
    if (file) void importBackupFile(file);
  };

  scorePillBtnEl.addEventListener("animationend", (e) => {
    if (e.animationName === "scoreBump") scorePillBtnEl.classList.remove("bump");
  });

  scorePillBtnEl.onclick = () => {
    setImportStatus(null);
    openStatsModal();
  };

  document.getElementById("statsCloseBtn")!.onclick = () => statsModal.classList.remove("open");
}
