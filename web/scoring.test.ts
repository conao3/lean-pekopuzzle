import assert from "node:assert/strict";
import { test } from "node:test";
import {
  EXCLUDED,
  PLACED,
  SPECIAL_CLEAR_BONUS_POINTS,
  UNMARKED_CLEAR_CELL_POINTS,
  awardFromLevel,
  computeClearBonus,
  difficultyFromMaxLevel,
  getRankInfo,
  type Difficulty,
} from "./src/generator.ts";
import { UI_STRINGS } from "./src/i18n.ts";

test("getRankInfo resolves exact rank boundaries in English and Japanese", () => {
  const cases: readonly [number, number, number | null][] = [
    [-10, 0, 50],
    [0, 0, 50],
    [49, 0, 50],
    [50, 1, 150],
    [149, 1, 150],
    [150, 2, 400],
    [399, 2, 400],
    [400, 3, 800],
    [799, 3, 800],
    [800, 4, 1500],
    [1499, 4, 1500],
    [1500, 5, null],
    [99999, 5, null],
  ];

  for (const [pts, expectedIdx, expectedNext] of cases) {
    assert.deepEqual(getRankInfo(pts, "en"), {
      title: UI_STRINGS.en.rankTitles[expectedIdx],
      nextPoints: expectedNext,
    });
    assert.deepEqual(getRankInfo(pts, "ja"), {
      title: UI_STRINGS.ja.rankTitles[expectedIdx],
      nextPoints: expectedNext,
    });
  }
});

test("awardFromLevel returns expected points and labels across levels 1..5 and rejects out-of-range levels", () => {
  const excludeExpected: readonly [number, number, string, string][] = [
    [1, 1, "", ""],
    [2, 5, UI_STRINGS.en.moveLabels.exclude[2], UI_STRINGS.ja.moveLabels.exclude[2]],
    [3, 15, UI_STRINGS.en.moveLabels.exclude[3], UI_STRINGS.ja.moveLabels.exclude[3]],
    [4, 40, UI_STRINGS.en.moveLabels.exclude[4], UI_STRINGS.ja.moveLabels.exclude[4]],
    [5, 70, UI_STRINGS.en.moveLabels.exclude[5], UI_STRINGS.ja.moveLabels.exclude[5]],
  ];
  for (const [lv, pts, enLabel, jaLabel] of excludeExpected) {
    assert.deepEqual(awardFromLevel(lv, EXCLUDED, "en"), { level: lv, points: pts, label: enLabel });
    assert.deepEqual(awardFromLevel(lv, EXCLUDED, "ja"), { level: lv, points: pts, label: jaLabel });
  }

  const placeExpected: readonly [number, number, string, string][] = [
    [1, 5, UI_STRINGS.en.moveLabels.place[1], UI_STRINGS.ja.moveLabels.place[1]],
    [2, 15, UI_STRINGS.en.moveLabels.place[2], UI_STRINGS.ja.moveLabels.place[2]],
    [3, 30, UI_STRINGS.en.moveLabels.place[3], UI_STRINGS.ja.moveLabels.place[3]],
    [4, 60, UI_STRINGS.en.moveLabels.place[4], UI_STRINGS.ja.moveLabels.place[4]],
    [5, 100, UI_STRINGS.en.moveLabels.place[5], UI_STRINGS.ja.moveLabels.place[5]],
  ];
  for (const [lv, pts, enLabel, jaLabel] of placeExpected) {
    assert.deepEqual(awardFromLevel(lv, PLACED, "en"), { level: lv, points: pts, label: enLabel });
    assert.deepEqual(awardFromLevel(lv, PLACED, "ja"), { level: lv, points: pts, label: jaLabel });
  }

  for (const badLv of [0, -1, 6, 99, Number.NaN]) {
    assert.deepEqual(awardFromLevel(badLv, EXCLUDED, "en"), { level: 0, points: 0, label: "" });
    assert.deepEqual(awardFromLevel(badLv, PLACED, "ja"), { level: 0, points: 0, label: "" });
  }
});

test("computeClearBonus combines difficulty base, no-miss, no-hint, and special clear styles", () => {
  assert.equal(UNMARKED_CLEAR_CELL_POINTS, 10);
  assert.equal(SPECIAL_CLEAR_BONUS_POINTS, 200);

  const baseByDiff: readonly [Difficulty, number][] = [
    ["peko", 5],
    ["easy", 10],
    ["normal", 25],
    ["hard", 50],
    ["pekora", 100],
  ];

  for (const [diff, base] of baseByDiff) {
    // Misses + hints used + normal clear style: base points only
    const minimal = computeClearBonus(diff, 2, 1, "en", "normal");
    assert.equal(minimal.total, base);
    assert.deepEqual(minimal.parts, [`Clear +${base}`]);

    // Perfect normal clear (3 lives, 0 hints): +15 + +15
    const perfect = computeClearBonus(diff, 3, 0, "en", "normal");
    assert.equal(perfect.total, base + 30);
    assert.deepEqual(perfect.parts, [`Clear +${base}`, "No miss +15", "No hint +15"]);
  }

  const pekoraOnlyEn = computeClearBonus("pekora", 3, 0, "en", "pekora-only");
  assert.equal(pekoraOnlyEn.total, 100 + 15 + 15 + 200);
  assert.deepEqual(pekoraOnlyEn.parts, [
    "Clear +100",
    "No miss +15",
    "No hint +15",
    "Pekora Only +200",
  ]);

  const xOnlyJa = computeClearBonus("hard", 1, 0, "ja", "x-only");
  assert.equal(xOnlyJa.total, 50 + 15 + 200);
  assert.deepEqual(xOnlyJa.parts, ["クリア +50", "ノーヒント +15", "×のみ +200"]);

  assert.equal(difficultyFromMaxLevel(0), "peko");
  assert.equal(difficultyFromMaxLevel(1), "peko");
  assert.equal(difficultyFromMaxLevel(2), "easy");
  assert.equal(difficultyFromMaxLevel(3), "normal");
  assert.equal(difficultyFromMaxLevel(4), "hard");
  assert.equal(difficultyFromMaxLevel(5), "pekora");
  assert.equal(difficultyFromMaxLevel(9), "pekora");
});
