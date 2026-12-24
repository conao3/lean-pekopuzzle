import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeBackup, parseBackup, type BackupSettings } from "./src/backup.ts";
import { BACKUP_KEY, PROGRESS_KEY, ProgressStore, lowersProgress } from "./src/progress.ts";

const keys = [PROGRESS_KEY, BACKUP_KEY];
const progress = { totalPoints: 120, clearedCount: 4, streak: 1, bestStreak: 3, levelCounts: [5, 4, 3, 2, 1] };
const settings: BackupSettings = {
  currentLang: "en",
  colorTheme: "cud",
  patternMode: true,
  autoExcludeOnPlace: true,
  autoPlaceOnBasic: false,
  hintLimit: 3,
};
const stored = { [PROGRESS_KEY]: JSON.stringify(progress), [BACKUP_KEY]: null };
const valid = { stored, currentProgress: progress, currentSettings: settings };

function fixture(raw: string | null, backup: string | null = null) {
  const items = new Map<string, string>();
  if (raw !== null) items.set(PROGRESS_KEY, raw);
  if (backup !== null) items.set(BACKUP_KEY, backup);
  const storage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, data: string) => { items.set(key, data); },
  };
  return { items, storage, scores: new ProgressStore(() => storage) };
}

test("an exported backup parses back to the same progress and settings", () => {
  assert.deepEqual(parseBackup(encodeBackup(stored, progress, settings), keys), { progress, settings });
  assert.deepEqual(parseBackup(encodeBackup(null, progress, settings), keys), { progress, settings });
});

test("a backup with any unknown, missing or mistyped field is rejected", () => {
  const invalid: unknown[] = [
    null, [], "x", {}, progress,
    { ...valid, extra: 1 },
    { currentProgress: progress, currentSettings: settings },
    { ...valid, stored: [] },
    { ...valid, stored: { [PROGRESS_KEY]: null } },
    { ...valid, stored: { ...stored, other: null } },
    { ...valid, stored: { ...stored, [BACKUP_KEY]: 1 } },
    { ...valid, currentProgress: null },
    { ...valid, currentProgress: { ...progress, totalPoints: -1 } },
    { ...valid, currentProgress: { ...progress, totalPoints: 1.5 } },
    { ...valid, currentProgress: { ...progress, totalPoints: "120" } },
    { ...valid, currentProgress: { ...progress, bestStreak: 5 } },
    { ...valid, currentProgress: { ...progress, levelCounts: [1, 2, 3] } },
    { ...valid, currentSettings: { ...settings, currentLang: "fr" } },
    { ...valid, currentSettings: { ...settings, colorTheme: "dark" } },
    { ...valid, currentSettings: { ...settings, patternMode: 1 } },
    { ...valid, currentSettings: { ...settings, autoExcludeOnPlace: "true" } },
    { ...valid, currentSettings: { ...settings, autoPlaceOnBasic: null } },
    { ...valid, currentSettings: { ...settings, hintLimit: 0 } },
    { ...valid, currentSettings: { ...settings, hintLimit: 6 } },
    { ...valid, currentSettings: { ...settings, hintLimit: 2.5 } },
    { ...valid, currentSettings: { ...settings, extra: true } },
  ];
  for (const value of invalid) {
    assert.throws(() => parseBackup(JSON.stringify(value), keys), undefined, JSON.stringify(value));
  }
  for (const text of ["", "{", "undefined"]) assert.throws(() => parseBackup(text, keys));
});

test("lowersProgress reports a drop in any visible counter", () => {
  assert.equal(lowersProgress(progress, progress), false);
  assert.equal(lowersProgress(progress, { ...progress, totalPoints: 121, levelCounts: [5, 4, 3, 2, 1, 9] }), false);
  for (const lower of [
    { totalPoints: 119 }, { clearedCount: 3 }, { streak: 0 }, { bestStreak: 2 },
    { levelCounts: [5, 4, 3, 2, 0] }, { levelCounts: [9, 9, 9, 9] },
  ]) {
    assert.equal(lowersProgress(progress, { ...progress, ...lower }), true, JSON.stringify(lower));
  }
});

test("restoring replaces higher counters and later awards build on the restored record", async () => {
  const higher = JSON.stringify({ ...progress, totalPoints: 900, clearedCount: 9 });
  const { items, scores } = fixture(higher);
  assert.equal(await scores.replace(progress), true);
  assert.equal(items.get(BACKUP_KEY), higher);
  assert.deepEqual(JSON.parse(items.get(PROGRESS_KEY)!), progress);
  scores.refresh();
  assert.equal(scores.unsaved, false);
  scores.record({ kind: "move", points: 15, level: 3, count: 1 });
  await scores.flush();
  assert.equal(scores.unsaved, false);
  assert.equal(JSON.parse(items.get(PROGRESS_KEY)!).totalPoints, 135);
});

test("restoring never overwrites the existing original backup", async () => {
  const { items, scores } = fixture(JSON.stringify(progress), "first record");
  assert.equal(await scores.replace({ ...progress, totalPoints: 1 }), true);
  assert.equal(await scores.replace({ ...progress, totalPoints: 2 }), true);
  assert.equal(items.get(BACKUP_KEY), "first record");
});

test("restoring recovers from a damaged or missing record", async () => {
  const damaged = fixture("{");
  assert.equal(damaged.scores.unsaved, true);
  assert.equal(await damaged.scores.replace(progress), true);
  assert.equal(damaged.scores.unsaved, false);
  assert.equal(damaged.items.get(BACKUP_KEY), "{");

  const missing = fixture(null, "first record");
  assert.equal(missing.scores.unsaved, true);
  assert.equal(await missing.scores.replace(progress), true);
  assert.equal(missing.scores.unsaved, false);
  assert.equal(missing.items.get(BACKUP_KEY), "first record");
});

test("restoring drops awards recorded before it and keeps those recorded during it", async () => {
  const { items, scores } = fixture(JSON.stringify(progress));
  scores.record({ kind: "move", points: 70, level: 5, count: 1 });
  const restoring = scores.replace({ ...progress, totalPoints: 10 });
  scores.record({ kind: "move", points: 5, level: 1, count: 1 });
  assert.equal(await restoring, true);
  assert.equal(scores.value.totalPoints, 15);
  await scores.flush();
  assert.equal(JSON.parse(items.get(PROGRESS_KEY)!).totalPoints, 15);
});

test("a failed restore leaves the record and pending awards unchanged", async () => {
  const raw = JSON.stringify(progress);
  const { items, storage, scores } = fixture(raw);
  scores.record({ kind: "move", points: 70, level: 5, count: 1 });
  const { setItem } = storage;
  storage.setItem = (key, data) => {
    if (key === PROGRESS_KEY) throw new Error("quota");
    setItem(key, data);
  };
  assert.equal(await scores.replace({ ...progress, totalPoints: 10 }), false);
  assert.equal(items.get(PROGRESS_KEY), raw);
  assert.equal(scores.value.totalPoints, 190);
  storage.setItem = setItem;
  await scores.flush();
  assert.equal(JSON.parse(items.get(PROGRESS_KEY)!).totalPoints, 190);
  await assert.rejects(scores.replace({ ...progress, totalPoints: -1 }));
});
