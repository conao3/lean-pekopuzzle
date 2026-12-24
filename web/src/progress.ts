export const PROGRESS_KEY = "pekopuzzle_progress_v1";
export const BACKUP_KEY = "pekopuzzle_progress_v1.original";

const MAX_LEVEL_COUNTS_LENGTH = 16;
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export interface PlayerProgress {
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

function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeValue);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (!UNSAFE_KEYS.has(key)) {
        Object.defineProperty(out, key, {
          value: sanitizeValue(val),
          writable: true,
          enumerable: true,
          configurable: true,
        });
      }
    }
    return out;
  }
  return value;
}

function decode(raw: string): PlayerProgress {
  const data = JSON.parse(raw) as unknown;
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Unrecognized progress data");
  }
  const rec = data as Record<string, unknown>;
  if (
    ![rec.totalPoints, rec.clearedCount, rec.streak, rec.bestStreak].every(validCount) ||
    Number(rec.streak) > Number(rec.bestStreak) ||
    Number(rec.bestStreak) > Number(rec.clearedCount) ||
    !Array.isArray(rec.levelCounts) ||
    rec.levelCounts.length < 4 ||
    rec.levelCounts.length > MAX_LEVEL_COUNTS_LENGTH ||
    !rec.levelCounts.every(validCount)
  ) {
    throw new Error("Unrecognized progress data");
  }
  const clean = sanitizeValue(rec) as unknown as PlayerProgress;
  clean.levelCounts = (rec.levelCounts as number[]).slice();
  if (clean.levelCounts.length === 4) clean.levelCounts.push(0);
  return clean;
}

// Validate an untrusted progress value with the same rules as a stored record.
export function parseProgress(value: unknown): PlayerProgress {
  return decode(JSON.stringify(value) ?? "null");
}

// True when replacing `from` with `to` would lose a score the player can see.
export function lowersProgress(from: PlayerProgress, to: PlayerProgress): boolean {
  return (
    to.totalPoints < from.totalPoints ||
    to.clearedCount < from.clearedCount ||
    to.streak < from.streak ||
    to.bestStreak < from.bestStreak ||
    from.levelCounts.some((count, i) => (to.levelCounts[i] ?? 0) < count)
  );
}

function isValidChange(change: ProgressChange): boolean {
  if (change.kind === "loss") return true;
  if (!validCount(change.points) || !validCount(change.count)) return false;
  if (change.kind === "move") {
    return Number.isInteger(change.level) && change.level >= 1 && change.level <= 5;
  }
  return change.kind === "clear";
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
    if (!isValidChange(change)) return;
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

  // Replace the whole record, lower counters included, on an explicit restore. The backup of the
  // first record is created if it is missing and is never overwritten. Changes recorded before the
  // call are replaced with it. Resolves to false, leaving the current record in place, if storage
  // fails.
  async replace(progress: PlayerProgress): Promise<boolean> {
    const next = parseProgress(progress);
    const replaced = new Set(this.pending);
    const commit = () => {
      const storage = this.storage();
      const raw = storage.getItem(PROGRESS_KEY);
      if (raw !== null && storage.getItem(BACKUP_KEY) === null) storage.setItem(BACKUP_KEY, raw);
      storage.setItem(PROGRESS_KEY, JSON.stringify(next));
      this.hasRecord = true;
      this.saved = next;
      this.pending = this.pending.filter((change) => !replaced.has(change));
      this.value = { ...next, levelCounts: next.levelCounts.slice() };
      for (const change of this.pending) applyChange(this.value, change);
      this.unsaved = this.pending.length > 0;
    };
    await this.saving;
    try {
      if (globalThis.navigator?.locks) {
        await navigator.locks.request(PROGRESS_KEY, async () => commit());
      } else {
        commit();
      }
      return true;
    } catch {
      return false;
    }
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
