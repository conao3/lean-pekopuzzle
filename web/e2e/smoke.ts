// Browser smoke check of the production build in `web/dist`. Run through `make e2e`.
// Environment:
//   CHROMIUM_PATH  browser executable (default: the installed Google Chrome)
//   E2E_DIST       directory to serve (default: web/dist)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "playwright-core";
import { UI_STRINGS } from "../src/i18n.ts";
import { serveDist } from "./server.ts";

const web = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dist = path.resolve(process.env.E2E_DIST ?? path.join(web, "dist"));
const only = process.argv[2];
const PROGRESS_KEY = "pekopuzzle_progress_v1";
const BACKUP_KEY = `${PROGRESS_KEY}.original`;
const SHARED_CODE = "ARW8AagiAYZz2FSqRwIpUo3zboQj-7Yh6iV6dc5IH6Q0";

const server = await serveDist(dist);
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: "chrome" },
);

interface Options {
  query?: string;
  storage?: Record<string, string>;
  locale?: string;
}

const ready = (page: Page) =>
  page.waitForFunction(() => {
    const api = window.__pekopuzzle;
    return Boolean(api?.getPuzzle()) && !api.getState().isLoading;
  });
const state = (page: Page) => page.evaluate(() => window.__pekopuzzle.getState());
const marks = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".cell")].map((el) => el.dataset.mark));
const solution = (page: Page) => page.evaluate(() => window.__pekopuzzle.getPuzzle()!.solutionCols);
const cell = (page: Page, r: number, c: number) => page.locator(`.cell[data-r="${r}"][data-c="${c}"]`);
const progress = (totalPoints: number) =>
  JSON.stringify({ totalPoints, clearedCount: 4, streak: 1, bestStreak: 3, levelCounts: Array(5).fill(totalPoints) });

let failed = 0;
async function check(
  name: string,
  options: Options,
  run: (page: Page) => Promise<void>,
  expectedProblems: RegExp[] = [],
): Promise<void> {
  if (only && !name.includes(only)) return;
  const context = await browser.newContext({
    locale: options.locale ?? "ja-JP",
    viewport: { width: 480, height: 960 },
    acceptDownloads: true,
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const problems: string[] = [];
  await context.addInitScript((storage) => {
    if (sessionStorage.getItem("e2e-seeded")) return;
    sessionStorage.setItem("e2e-seeded", "1");
    for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, value);
  }, options.storage ?? {});
  context.setDefaultTimeout(15_000);
  const page = await context.newPage();
  page.on("pageerror", (err) => problems.push(`page error: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error" || /Content Security Policy|Permissions-Policy/i.test(msg.text())) {
      problems.push(`console: ${msg.text()}`);
    }
  });
  page.on("requestfailed", (req) => problems.push(`request failed: ${req.url()}`));
  try {
    await page.goto(`${server.origin}/${options.query ?? ""}`);
    await ready(page);
    await run(page);
    assert.deepEqual(problems.filter((p) => !expectedProblems.some((re) => re.test(p))), []);
    console.log(`ok   ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL ${name}\n${err instanceof Error ? err.stack : String(err)}\n${problems.join("\n")}`);
  } finally {
    await context.close();
  }
}

async function solve(page: Page): Promise<void> {
  const cols = await solution(page);
  for (const [r, c] of cols.entries()) {
    await page.evaluate(([row, col]) => window.__pekopuzzle.togglePekoraAt(row, col), [r, c] as const);
  }
  await page.waitForFunction(() => {
    const s = window.__pekopuzzle.getState();
    return s.isCleared && !s.isSweepingClear;
  });
}

await check("tap, double tap, undo, redo, drag and keyboard", {}, async (page) => {
  const [c0] = await solution(page);
  const x = c0 === 0 ? 1 : 0;
  await cell(page, 0, x).click();
  await page.waitForSelector(`.cell[data-r="0"][data-c="${x}"][data-mark="x"]`);
  await page.keyboard.press("z");
  assert.ok((await marks(page)).every((m) => m === "empty"));
  await page.keyboard.press("y");
  assert.equal((await marks(page))[x], "x");
  await cell(page, 0, c0).dblclick();
  await page.waitForFunction(() => window.__pekopuzzle.getState().placedCount === 1);
  await cell(page, 4, 4).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Space");
  assert.equal((await marks(page))[4 * 9 + 5], "x");
  const from = (await cell(page, 7, 0).boundingBox())!;
  const to = (await cell(page, 7, 8).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  assert.ok((await marks(page)).slice(63, 72).every((m) => m === "x"));
});

await check("hint, apply, hint limit and explanation", {}, async (page) => {
  await page.click("#hintBtn");
  await page.waitForFunction(() => window.__pekopuzzle.getState().hasHint);
  const before = await marks(page);
  await page.click("#hintApplyBtn");
  await page.waitForFunction((old) => {
    const now = [...document.querySelectorAll<HTMLElement>(".cell")].map((el) => el.dataset.mark);
    return now.some((m, i) => m !== old[i]);
  }, before);
  await page.click("#hintBtn");
  await page.selectOption("#hintLimit", "4");
  assert.equal(await page.evaluate(() => localStorage.getItem("pekopuzzle.hintLimit.v1")), "4");
  const cols = await solution(page);
  const r = cols.findIndex((c, row) => c > 0 && row > 0);
  await page.evaluate(([row, col]) => window.__pekopuzzle.toggleExcludeAt(row, col), [r, cols[r] - 1] as const);
  if ((await marks(page))[r * 9 + cols[r] - 1] !== "x") {
    await page.evaluate(([row, col]) => window.__pekopuzzle.toggleExcludeAt(row, col), [r, cols[r] - 1] as const);
  }
  await page.keyboard.press("e");
  await page.waitForFunction(() => window.__pekopuzzle.getState().hasExplanation);
  assert.ok((await page.textContent("#hintText"))!.length > 10);
});

await check("clear, score, share, next puzzle", {}, async (page) => {
  await solve(page);
  assert.equal((await state(page)).clearStyle, "pekora-only");
  await page.waitForTimeout(500);
  await page.click("#clearShareBtn");
  await page.waitForFunction(() => document.getElementById("toast")!.classList.contains("active"));
  const url = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(url, /\?b=[\w-]{44}$/);
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), PROGRESS_KEY);
  assert.equal(saved.clearedCount, 1);
  await page.click("#clearNextBtn");
  await page.waitForFunction(() => !window.__pekopuzzle.getState().isCleared && !window.__pekopuzzle.getState().isLoading);
});

await check("mistakes end the game and retry restarts it", {}, async (page) => {
  const [c0] = await solution(page);
  for (let i = 0; i < 3; i++) {
    await page.evaluate((c) => window.__pekopuzzle.togglePekoraAt(0, c), (c0 + 1) % 9);
  }
  assert.equal((await state(page)).gameOver, true);
  assert.ok((await marks(page)).includes("revealed"));
  await page.click(".banner-sub-btn");
  assert.deepEqual([(await state(page)).gameOver, (await state(page)).lives], [false, 3]);
});

await check("difficulty tabs and confirmation", {}, async (page) => {
  await page.evaluate(() => window.__pekopuzzle.toggleExcludeAt(0, 0));
  await page.click('.diff-tab[data-diff="easy"]');
  await page.waitForSelector("#confirmModal.open");
  await page.click("#confirmCancelBtn");
  assert.equal((await state(page)).difficulty, "normal");
  await page.click('.diff-tab[data-diff="easy"]');
  await page.click("#confirmOkBtn");
  await page.waitForFunction(() => {
    const s = window.__pekopuzzle.getState();
    return s.difficulty === "easy" && !s.isLoading;
  });
});

await check("auto assist relay chain", { query: `?b=${SHARED_CODE}` }, async (page) => {
  await page.click("#autoAssistBtn");
  await page.locator('label[for="autoExcludeToggle"]').click();
  await page.locator('label[for="autoPlaceToggle"]').click();
  await page.keyboard.press("Escape");
  const cols = await solution(page);
  for (const [r, c] of cols.entries()) {
    if ((await state(page)).isCleared) break;
    if ((await marks(page))[r * 9 + c] === "placed") continue;
    await page.evaluate(([row, col]) => window.__pekopuzzle.togglePekoraAt(row, col), [r, c] as const);
    await page.waitForFunction(() => !window.__pekopuzzle.getState().isAutoAssisting);
  }
  assert.equal((await state(page)).isCleared, true);
});

await check("modals, theme, pattern and language", {}, async (page) => {
  await page.click("#helpBtn");
  await page.waitForSelector("#tutorialModal.open");
  await page.click("#tutorialLogicGuideBtn");
  await page.waitForSelector("#logicGuideModal.open");
  await page.click("#logicGuideBackBtn");
  await page.waitForSelector("#tutorialModal.open");
  await page.keyboard.press("Escape");
  await page.click("#menuBtn");
  await page.click("#menuThemeBtn");
  await page.click("#menuPatternBtn");
  const pattern = await page.evaluate(() =>
    [...document.querySelectorAll(".cell")].map((el) =>
      [getComputedStyle(el).backgroundImage, getComputedStyle(el, "::before").backgroundImage].join(),
    ),
  );
  assert.ok(pattern.some((value) => value.includes("url(\"data:image/svg+xml") || value.includes("gradient")));
  await page.click("#menuLangBtn");
  assert.equal(await page.textContent("#headerTitle"), UI_STRINGS.en.headerTitle);
  await page.click("#menuProofBtn");
  await page.waitForSelector("#proofModal.open");
  assert.ok((await page.locator("#proofList li").count()) > 9);
  await page.click("#proofCloseBtn");
  await page.click("#aboutBtn");
  await page.click("#aboutCloseBtn");
  await page.click("#scorePillBtn");
  await page.click('.stats-lv-chip[data-guide-lv="4"]');
  await page.click("#logicGuideCloseBtn");
  await page.reload();
  await ready(page);
  const s = await state(page);
  assert.deepEqual([s.colorTheme, s.patternMode, s.language], ["cud", true, "en"]);
});

await check("shared and invalid links", { query: `?b=${SHARED_CODE}` }, async (page) => {
  assert.ok((await page.evaluate(() => window.__pekopuzzle.getShareUrl()))!.endsWith(SHARED_CODE));
  await page.waitForSelector("#sharedChip.active");
  await page.goto(`${server.origin}/?b=broken&lang=en`);
  await ready(page);
  await page.waitForFunction(
    (text) => document.getElementById("toast")!.textContent === text,
    UI_STRINGS.en.shareInvalidToast,
  );
  assert.ok(!page.url().includes("b=broken"));
  assert.equal((await state(page)).language, "en");
});

await check("export", { storage: { [PROGRESS_KEY]: progress(120) } }, async (page) => {
  await page.click("#scorePillBtn");
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("#exportBtn")]);
  assert.equal(download.suggestedFilename(), "pekopuzzle-backup.json");
  const data = JSON.parse(readFileSync((await download.path())!, "utf8"));
  assert.equal(data.currentProgress.totalPoints, 120);
  assert.equal(data.stored[BACKUP_KEY], null);
});

const backupFile = (totalPoints: number, settings: object = {}) => {
  const currentProgress = JSON.parse(progress(totalPoints));
  const storedKeys = [
    PROGRESS_KEY, BACKUP_KEY,
    "lean-pekopuzzle-lang-v1", "lean-pekopuzzle-theme-v1", "lean-pekopuzzle-pattern-v1",
    "pekopuzzle.autoExclude.v1", "pekopuzzle.autoPlace.v1", "pekopuzzle.hintLimit.v1",
  ];
  const data = {
    stored: Object.fromEntries(storedKeys.map((key) => [key, null])),
    currentProgress,
    currentSettings: {
      currentLang: "en", colorTheme: "cud", patternMode: true, autoExcludeOnPlace: true, autoPlaceOnBasic: true,
      hintLimit: 3, ...settings,
    },
  };
  return { name: "pekopuzzle-backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(data)) };
};

await check("import restores, confirms lower scores and rejects invalid files", {
  storage: { [PROGRESS_KEY]: progress(120), [BACKUP_KEY]: "first record" },
}, async (page) => {
  const points = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).totalPoints, PROGRESS_KEY);
  const status = (text: string) =>
    page.waitForFunction((t) => document.getElementById("importStatus")!.textContent === t, text);
  // Excluding a solution cell skips asynchronous scoring during the import.
  const [col] = await solution(page);
  await page.evaluate((c) => window.__pekopuzzle.toggleExcludeAt(0, c), col);
  assert.equal(await cell(page, 0, col).getAttribute("data-mark"), "x");
  assert.equal((await state(page)).isAutoAssisting, false);
  const before = await marks(page);
  await page.click("#scorePillBtn");
  await page.setInputFiles("#importFile", { ...backupFile(500), buffer: Buffer.from("{}") });
  await status(UI_STRINGS.ja.importInvalid);
  await page.setInputFiles("#importFile", backupFile(500));
  await status(UI_STRINGS.en.importDone);
  assert.equal(await points(), 500);
  assert.equal(await page.textContent("#statsTotalPoints"), "500pt");
  const s = await state(page);
  assert.deepEqual([s.language, s.colorTheme, s.patternMode, s.autoExclude, s.autoPlace], ["en", "cud", true, true, true]);
  assert.equal(await page.inputValue("#hintLimit"), "3");
  assert.deepEqual(await marks(page), before);

  await page.setInputFiles("#importFile", backupFile(7));
  await page.waitForSelector("#confirmModal.open");
  await page.click("#confirmCancelBtn");
  assert.equal(await points(), 500);
  await page.click("#scorePillBtn");
  await page.setInputFiles("#importFile", backupFile(7));
  await page.click("#confirmOkBtn");
  await status(UI_STRINGS.en.importDone);
  assert.equal(await points(), 7);
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), BACKUP_KEY), "first record");

  // An exported file can be imported again.
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("#exportBtn")]);
  await page.setInputFiles("#importFile", (await download.path())!);
  await status(UI_STRINGS.en.importDone);
  assert.equal(await points(), 7);
});

await check("security headers are active", {}, async (page) => {
  const response = (await page.goto(server.origin))!;
  assert.match(response.headers()["content-security-policy"] ?? "", /default-src 'none'/);
  assert.equal(response.headers()["cross-origin-opener-policy"], "same-origin");
  // The browser must enforce the policy, not only receive it.
  const directive = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        document.addEventListener("securitypolicyviolation", (e) => {
          e.stopImmediatePropagation();
          resolve(e.effectiveDirective);
        }, { once: true, capture: true });
        const el = document.createElement("div");
        el.setAttribute("style", "color: red");
        document.body.append(el);
      }),
  );
  assert.match(directive, /style-src/);
}, [/style-src|inline style/i]);

await browser.close();
server.close();
if (failed) {
  console.error(`${failed} browser check(s) failed`);
  process.exit(1);
}
