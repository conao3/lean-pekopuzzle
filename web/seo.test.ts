import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { UI_STRINGS } from "./src/i18n.ts";

const webDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(webDir, "..");

const SYMBOL_CHECK_FILES = [
  "README.md",
  "AGENTS.md",
  "web/index.html",
  "web/src/i18n.ts",
  "web/public/llms.txt",
  "web/public/robots.txt",
  "web/public/sitemap.xml",
  "web/public/_headers",
] as const;

const FORBIDDEN_SYMBOL_RE = /[\u00b7\u30fb\u2014]/u;

function readRepoFile(relPath: string): string {
  const fullPath = path.join(repoRoot, relPath);
  assert.equal(existsSync(fullPath), true, `Expected file to exist: ${relPath}`);
  const content = readFileSync(fullPath, "utf8");
  assert.ok(content.trim().length > 0, `Expected non-empty file: ${relPath}`);
  return content;
}

test("public HTML, UI strings, SEO assets, and docs contain zero forbidden symbols", () => {
  for (const relPath of SYMBOL_CHECK_FILES) {
    const content = readRepoFile(relPath);
    const lines = content.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const match = FORBIDDEN_SYMBOL_RE.exec(lines[i]);
      if (match) {
        const cp = match[0].codePointAt(0)?.toString(16).toUpperCase().padStart(4, "0");
        assert.fail(`Forbidden symbol U+${cp} found in ${relPath}:${i + 1}`);
      }
    }
  }
});

test("index.html contains a single non-empty h1, canonical URL, OGP, Twitter Card, and valid JSON-LD", () => {
  const html = readRepoFile("web/index.html");

  const h1Matches = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
  assert.equal(h1Matches.length, 1, "Expected exactly one <h1> element in web/index.html");
  const h1Text = h1Matches[0][1].replace(/<[^>]+>/g, "").trim();
  assert.ok(h1Text.length > 0, "Expected non-empty <h1> text");

  const titleMatch = /<title>([\s\S]*?)<\/title>/i.exec(html);
  assert.ok(titleMatch && titleMatch[1].trim().length > 0, "Expected non-empty <title>");

  const descMatch = /<meta\s+name="description"\s+content="([^"]+)"/i.exec(html);
  assert.ok(descMatch && descMatch[1].trim().length > 0, "Expected non-empty meta description");

  const canonicalMatches = [...html.matchAll(/<link\s+rel="canonical"\s+href="([^"]+)"\s*\/?>/gi)];
  assert.equal(canonicalMatches.length, 1, "Expected a single canonical <link>");
  const canonicalUrl = canonicalMatches[0][1];
  assert.equal(canonicalUrl, "https://pekopuzzle.conao3.com/");

  const requiredOgProps = [
    "og:type",
    "og:site_name",
    "og:locale",
    "og:title",
    "og:description",
    "og:url",
    "og:image",
    "og:image:width",
    "og:image:height",
    "og:image:alt",
  ] as const;
  for (const prop of requiredOgProps) {
    const re = new RegExp(`<meta\\s+property="${prop}"\\s+content="([^"]+)"`, "i");
    const m = re.exec(html);
    assert.ok(m && m[1].trim().length > 0, `Missing or empty meta property="${prop}"`);
    if (prop === "og:url") assert.equal(m[1], canonicalUrl);
    if (prop === "og:image") assert.match(m[1], /^https:\/\/pekopuzzle\.conao3\.com\//);
  }

  const requiredTwitterNames = [
    "twitter:card",
    "twitter:site",
    "twitter:creator",
    "twitter:title",
    "twitter:description",
    "twitter:image",
  ] as const;
  for (const name of requiredTwitterNames) {
    const re = new RegExp(`<meta\\s+name="${name}"\\s+content="([^"]+)"`, "i");
    const m = re.exec(html);
    assert.ok(m && m[1].trim().length > 0, `Missing or empty meta name="${name}"`);
  }

  const ldMatches = [
    ...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi),
  ];
  assert.equal(ldMatches.length, 1, "Expected one application/ld+json script block");
  const parsedLd = JSON.parse(ldMatches[0][1]) as {
    "@context"?: string;
    "@graph"?: Array<{ "@type"?: string; name?: string; url?: string }>;
  };
  assert.equal(parsedLd["@context"], "https://schema.org");
  assert.ok(Array.isArray(parsedLd["@graph"]), "Expected JSON-LD @graph array");
  const graphTypes = new Set(parsedLd["@graph"].map((node) => node["@type"]));
  for (const requiredType of ["WebSite", "WebApplication", "Person"]) {
    assert.equal(graphTypes.has(requiredType), true, `Missing JSON-LD @type=${requiredType}`);
  }
  for (const node of parsedLd["@graph"]) {
    assert.ok(typeof node.name === "string" && node.name.length > 0);
    assert.ok(typeof node.url === "string" && node.url.startsWith("https://"));
  }
});

test("all static buttons in web/index.html specify type=\"button\" and tutorial items match i18n", () => {
  const html = readRepoFile("web/index.html");
  const buttonTags = html.match(/<button\b[^>]*>/gi) ?? [];
  assert.ok(buttonTags.length > 0, "Expected <button> elements in web/index.html");
  for (const tag of buttonTags) {
    assert.match(tag, /\btype="button"/i, `Missing type="button" on ${tag}`);
  }

  const tutorialBlock = /<ul\s+id="tutorialList"[^>]*>([\s\S]*?)<\/ul>/i.exec(html);
  assert.ok(tutorialBlock, "Missing #tutorialList in web/index.html");
  const liCount = (tutorialBlock[1].match(/<li>/gi) ?? []).length;
  assert.equal(liCount, UI_STRINGS.en.tutorialItems.length);
  assert.equal(liCount, UI_STRINGS.ja.tutorialItems.length);
});

test("robots.txt, sitemap.xml, and _headers expose expected crawler and security metadata", () => {
  const robots = readRepoFile("web/public/robots.txt");
  assert.match(robots, /^Content-Signal:\s*search=yes,\s*ai-input=yes,\s*ai-train=no$/m);
  assert.match(robots, /^Sitemap:\s*https:\/\/pekopuzzle\.conao3\.com\/sitemap\.xml$/m);

  const sitemap = readRepoFile("web/public/sitemap.xml");
  assert.match(sitemap, /<loc>https:\/\/pekopuzzle\.conao3\.com\/<\/loc>/);

  const headers = readRepoFile("web/public/_headers");
  assert.match(headers, /^\s*X-Content-Type-Options:\s*nosniff$/m);
  assert.match(headers, /^\s*Referrer-Policy:\s*strict-origin-when-cross-origin$/m);
  assert.match(headers, /^\s*X-Frame-Options:\s*DENY$/m);
  assert.match(headers, /^\s*Link:.*sitemap\.xml.*rel="sitemap"/m);
  assert.match(headers, /^\s*Link:.*llms\.txt.*rel="describedby"/m);
});
