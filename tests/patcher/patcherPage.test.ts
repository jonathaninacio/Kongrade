/**
 * Kongrade Patcher's page (patcher/renderer/index.html): it runs only its own files, and it draws with the shared design
 * charter first, then its own sheet; its own sheet uses tokens only (docs/DESIGN.md).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { text } from "../../patcher/renderer/strings.ts";

const page = readFileSync(new URL("../../patcher/renderer/index.html", import.meta.url), "utf-8");
const sheet = readFileSync(new URL("../../patcher/renderer/style.css", import.meta.url), "utf-8");

test("the patcher's page runs only its own files", () => {
  assert.match(page, /script-src 'self';/);
  assert.ok(!page.includes("'unsafe-inline'") && !page.includes("'unsafe-eval'"));
  assert.ok(!/<script(?![^>]*\ssrc=)[^>]*>/.test(page), "no inline script");
});

test("the patcher's page links the shared charter (tokens, then components) before its own sheet", () => {
  const sheets = [...page.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(sheets, ["../../ui/tokens.css", "../../ui/components.css", "style.css"]);
});

test("the patcher's own sheet writes no colour by hand", () => {
  const rules = sheet.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.deepEqual(rules.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? [], []);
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
