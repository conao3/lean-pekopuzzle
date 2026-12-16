import { test } from "node:test";
import assert from "node:assert/strict";
import { BACKUP_KEY, PROGRESS_KEY, ProgressStore } from "./src/progress.ts";

const original = {
  totalPoints: 1873,
  clearedCount: 12,
  streak: 3,
  bestStreak: 5,
  levelCounts: [101, 25, 13, 9, 6],
  extra: { badge: "first" },
};
const move = { kind: "move", points: 15, level: 3, count: 1 } as const;

function fixture(raw: string | null) {
  const items = new Map<string, string>();
  if (raw !== null) items.set(PROGRESS_KEY, raw);
  const storage = {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, data: string) => { items.set(key, data); },
  };
  return { items, storage, open: () => new ProgressStore(() => storage) };
}

for (const length of [4, 5, 6]) {
  test(`v1 with ${length} levels preserves counters and the original bytes`, async () => {
    const levelCounts = [...original.levelCounts, 2].slice(0, length);
    const raw = JSON.stringify({ ...original, levelCounts }, null, 2);
    const { open, items } = fixture(raw);
    const scores = open();
    assert.equal(items.size, 1);
    assert.equal(items.get(PROGRESS_KEY), raw);
    scores.record(move);
    await scores.flush();
    scores.record({ kind: "clear", points: 200, count: 3 });
    await scores.flush();
    assert.equal(items.get(BACKUP_KEY), raw);
    assert.deepEqual(open().value, {
      ...original, totalPoints: 2088, clearedCount: 13, streak: 4,
      levelCounts: [104, 25, 14, 9, length === 4 ? 0 : 6, ...levelCounts.slice(5)],
    });
  });
}

test("invalid data is never replaced by defaults", async () => {
  for (const raw of ["", "{", "null", "{}", JSON.stringify({ ...original, streak: -1 }),
    JSON.stringify({ ...original, levelCounts: [0, 1, null, 2] })]) {
    const { open, items } = fixture(raw);
    const scores = open();
    assert.ok(scores.unsaved);
    scores.record(move);
    await scores.flush();
    assert.equal(items.get(PROGRESS_KEY), raw);
    assert.equal(items.size, 1);
    assert.ok(scores.unsaved);
  }
});

test("write failure keeps pending awards for a single retry", async () => {
  const raw = JSON.stringify(original);
  const { storage, open, items } = fixture(raw);
  const scores = open();
  const write = storage.setItem;
  for (const blocked of [BACKUP_KEY, PROGRESS_KEY]) {
    storage.setItem = (key, data) => {
      if (key === blocked) throw new Error("Quota exceeded");
      write(key, data);
    };
    scores.record(move);
    await scores.flush();
    assert.ok(scores.unsaved);
    assert.equal(items.get(PROGRESS_KEY), raw);
  }
  storage.setItem = write;
  await scores.flush();
  await scores.flush();
  assert.equal(open().value.totalPoints, 1903);
  assert.equal(items.get(BACKUP_KEY), raw);
  assert.equal(scores.unsaved, false);
});

test("a transient read error cannot reset a record", async () => {
  const { storage, open } = fixture(JSON.stringify(original));
  const read = storage.getItem;
  storage.getItem = () => { throw new Error("Access denied"); };
  const scores = open();
  scores.record(move);
  await scores.flush();
  assert.ok(scores.unsaved);
  storage.getItem = read;
  await scores.flush();
  assert.equal(open().value.totalPoints, 1888);
});

test("refuse missing, damaged or regressed records after startup", async () => {
  for (const raw of [null, "{", JSON.stringify({ ...original, totalPoints: 20 })]) {
    const { open, items } = fixture(JSON.stringify(original));
    const scores = open();
    if (raw === null) items.delete(PROGRESS_KEY);
    else items.set(PROGRESS_KEY, raw);
    scores.record(move);
    await scores.flush();
    assert.ok(scores.unsaved);
    assert.equal(items.get(PROGRESS_KEY) ?? null, raw);
    assert.equal(scores.value.totalPoints, 1888);
  }
});

test("stale tabs apply only their own changes, including streak resets", async () => {
  const { open } = fixture(null);
  const a = open();
  const b = open();
  const clear = { kind: "clear", points: 100, count: 1 } as const;
  a.record(clear);
  b.record(clear);
  await Promise.all([a.flush(), b.flush()]);
  a.record({ kind: "loss" });
  await a.flush();
  b.record(move);
  b.refresh();
  await b.flush();
  assert.deepEqual(open().value, {
    totalPoints: 215, clearedCount: 2, streak: 0, bestStreak: 2, levelCounts: [2, 0, 1, 0, 0],
  });
});

test("new awards survive a refresh while the previous save still holds its lock", async (t) => {
  const originalLocks = Object.getOwnPropertyDescriptor(navigator, "locks");
  t.after(() => {
    if (originalLocks) Object.defineProperty(navigator, "locks", originalLocks);
    else Reflect.deleteProperty(navigator, "locks");
  });
  let first = true;
  const { promise: committed, resolve: confirmCommit } = Promise.withResolvers<void>();
  const { promise: released, resolve: releaseLock } = Promise.withResolvers<void>();
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: {
      request: async (_name: string, callback: () => void) => {
        callback();
        if (first) {
          first = false;
          confirmCommit();
          await released;
        }
      },
    },
  });

  const { open } = fixture(JSON.stringify(original));
  const scores = open();
  scores.record(move);
  const saving = scores.flush();
  await committed;
  scores.record(move);
  scores.refresh();
  const savingAgain = scores.flush();
  assert.ok(scores.unsaved);
  releaseLock();

  await savingAgain;
  assert.equal(open().value.totalPoints, 1903);
  await saving;
  assert.equal(scores.unsaved, false);
});
