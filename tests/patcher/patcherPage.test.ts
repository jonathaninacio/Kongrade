/** The page of the patcher runs only its own files, and follows the design charter (docs/DESIGN.md). */

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { text } from "../../patcher/renderer/strings.ts";

const page = readFileSync(new URL("../../patcher/renderer/index.html", import.meta.url), "utf-8");
const STYLES = new URL("../../patcher/renderer/styles/", import.meta.url);

test("the patcher's page runs only its own files", () => {
  assert.match(page, /script-src 'self';/);
  assert.ok(!page.includes("'unsafe-inline'") && !page.includes("'unsafe-eval'"));
  assert.ok(!/<script(?![^>]*\ssrc=)[^>]*>/.test(page), "no inline script");
});

test("the shared style sheets come before the ones of the patcher", () => {
  const sheets = [...page.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(([, address]) => address ?? "");
  assert.deepEqual(sheets.slice(0, 2), ["../../ui/tokens.css", "../../ui/components.css"]);
  assert.ok(sheets.slice(2).every((sheet) => sheet.startsWith("styles/")));
});

test("the patcher's own style sheets write no colour by hand", () => {
  for (const name of readdirSync(STYLES)) {
    const rules = readFileSync(new URL(name, STYLES), "utf-8").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.deepEqual(rules.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? [], [], name);
  }
});

test("the patcher's page has the Disclaimer between the top bar and the chains", () => {
  assert.match(page, /<\/header>\s*<section id="install-notice"><\/section>\s*<main id="chains">/);
});

test("the time of an install is said in words, and the last message names no folder", () => {
  assert.deepEqual([0, 41.4, 60, 161, 3600, 3785].map(text.duration), ["0 s", "41 s", "1 min 0 s", "2 min 41 s", "1 h 0 min", "1 h 3 min"]);
  assert.equal(text.installedReport(["RaceLevelExit", "Red_Xmas"], 1134), "RaceLevelExit, Red_Xmas: 1,134 game files written into your mod folder.");
  assert.equal(text.proposal.contents(358, 345, 1, 0), "358 pieces of land, 345 objects, 1 banana");
  assert.match(text.proposal.otherVersion("3.2.0", null), /^Different version: you have game 3\.2\.0\./);
});
