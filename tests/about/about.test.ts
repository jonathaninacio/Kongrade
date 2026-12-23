/** About's lines, shared by the editor and the patcher (core/about/about.ts). */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aboutRows, PROJECT_PAGE } from "../../core/about/about.ts";
import { readSuiteVersion } from "../../core/about/suiteVersion.ts";
import { readmeTitles, titlePath, titlePicture } from "../../tools/makeReadmeTitles.ts";

test("About shows both apps' version, the recomp's and the game's, Unknown when not known", () => {
  assert.deepEqual(aboutRows({ appVersion: "0.1.0", recompVersion: "0.5.1", gameVersion: null }), [
    { label: "Kongrade Editor", value: "0.1.0" },
    { label: "Kongrade Patcher", value: "0.1.0" },
    { label: "Recomp (in use now)", value: "0.5.1" },
    { label: "Game", value: "Unknown" },
  ]);
});

test("the apps' version is the project's package.json's, ? when it cannot be read", () => {
  assert.match(readSuiteVersion("."), /^\d+\.\d+\.\d+/);
  assert.equal(readSuiteVersion("no such folder"), "?");
});

test("the project's page is the only address the apps open, and the window never gives one", () => {
  assert.match(PROJECT_PAGE, /^https:\/\/github\.com\/[\w-]+\/[\w-]+$/);
  for (const [app, channel] of [["editor", "viewer"], ["patcher", "patcher"]] as const) {
    const opened = readFileSync(`${app}/main.ts`, "utf-8").split("\n").filter((line) => line.includes("openExternal"));
    assert.deepEqual(opened, [`onRequest("${channel}:openProjectPage", () => shell.openExternal(PROJECT_PAGE));`]);
  }
  for (const page of ["README.md", "docs/index.html"]) {
    const text = readFileSync(page, "utf-8");
    assert.ok(text.includes(PROJECT_PAGE) && !text.includes("OWNER/REPO"), page);
  }
});

test("each title of the README has its picture, with its words", () => {
  const titles = readmeTitles(readFileSync("README.md", "utf-8"));
  assert.ok(titles.length > 0);
  for (const { words, path } of titles) {
    assert.equal(path, titlePath(words));
    assert.equal(readFileSync(path, "utf-8"), titlePicture(words), `${path}: run node tools/makeReadmeTitles.ts`);
  }
});
