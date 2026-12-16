export const PROGRESS_KEY = "pekopuzzle_progress_v1";
export const BACKUP_KEY = "pekopuzzle_progress_v1.original";

interface PlayerProgress {
  totalPoints: number;
  clearedCount: number;
  streak: number;
  bestStreak: number;
  levelCounts: number[];
}

type ProgressChange =
  | { kind: "move"; points: number; level: number; count: number }
  | { kind: "clear"; points: number; count: number }
  | { kind: "loss" };

function emptyProgress(): PlayerProgress {
  return { totalPoints: 0, clearedCount: 0, streak: 0, bestStreak: 0, levelCounts: [0, 0, 0, 0, 0] };
}

function validCount(value: unknown): boolean {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function decode(raw: string): PlayerProgress {
  const data = JSON.parse(raw);
  if (
    !data ||
    ![data.totalPoints, data.clearedCount, data.streak, data.bestStreak].every(validCount) ||
    !Array.isArray(data.levelCounts) ||
    data.levelCounts.length < 4 ||
    !data.levelCounts.every(validCount)
  ) {
    throw new Error("Unrecognized progress data");
  }
  if (data.levelCounts.length === 4) data.levelCounts.push(0);
  return data;
}

function applyChange(progress: PlayerProgress, change: ProgressChange): void {
  if (change.kind === "loss") {
    progress.streak = 0;
    return;
  }
  progress.totalPoints += change.points;
  progress.levelCounts[change.kind === "move" ? change.level - 1 : 0] += change.count;
  if (change.kind === "clear") {
    progress.clearedCount++;
    progress.streak++;
    progress.bestStreak = Math.max(progress.bestStreak, progress.streak);
  }
}

export class ProgressStore {
  value = emptyProgress();
  unsaved = false;
  private saved = emptyProgress();
  private hasRecord = false;
  private pending: ProgressChange[] = [];
  private saving: Promise<void> | null = null;
  private storage: () => Pick<Storage, "getItem" | "setItem">;

  constructor(storage: () => Pick<Storage, "getItem" | "setItem">) {
    this.storage = storage;
    this.refresh();
  }

  private read(raw: string | null): PlayerProgress {
    if (raw === null) {
      if (this.hasRecord || this.storage().getItem(BACKUP_KEY) !== null) {
        throw new Error("Missing progress record");
      }
      return emptyProgress();
    }
    this.hasRecord = true;
    const next = decode(raw);
    if (
      next.totalPoints < this.saved.totalPoints ||
      next.clearedCount < this.saved.clearedCount ||
      next.bestStreak < this.saved.bestStreak ||
      this.saved.levelCounts.some((count, i) => (next.levelCounts[i] ?? -1) < count)
    ) {
      throw new Error("Progress counters decreased");
    }
    return next;
  }

  refresh(): void {
    try {
      this.saved = this.read(this.storage().getItem(PROGRESS_KEY));
      this.value = { ...this.saved, levelCounts: this.saved.levelCounts.slice() };
      for (const change of this.pending) applyChange(this.value, change);
      this.unsaved = this.pending.length > 0;
    } catch {
      this.unsaved = true;
    }
  }

  record(change: ProgressChange): void {
    applyChange(this.value, change);
    this.pending.push(change);
  }

  private commit(): void {
    const storage = this.storage();
    const raw = storage.getItem(PROGRESS_KEY);
    const next = this.read(raw);
    for (const change of this.pending) applyChange(next, change);
    const encoded = JSON.stringify(next);
    decode(encoded);
    if (raw !== null && storage.getItem(BACKUP_KEY) === null) {
      storage.setItem(BACKUP_KEY, raw);
    }
    if (storage.getItem(PROGRESS_KEY) !== raw) throw new Error("Concurrent progress update");
    storage.setItem(PROGRESS_KEY, encoded);
    this.hasRecord = true;
    this.saved = next;
    this.value = { ...next, levelCounts: next.levelCounts.slice() };
    this.pending = [];
    this.unsaved = false;
  }

  flush(): Promise<void> {
    if (!this.saving && this.pending.length) {
      this.saving = Promise.resolve().then(async () => {
        try {
          // Refresh can raise the unsaved warning while a lock is ending.
          // Keep draining local changes until the queue is empty or a write fails.
          while (this.pending.length) {
            if (globalThis.navigator?.locks) {
              await navigator.locks.request(PROGRESS_KEY, async () => this.commit());
            } else {
              this.commit();
            }
          }
        } catch {
          this.unsaved = true;
        } finally {
          this.saving = null;
        }
      });
    }
    return this.saving ?? Promise.resolve();
  }
}
