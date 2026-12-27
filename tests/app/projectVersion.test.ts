/**
 * The version goes up by itself when a pull request is merged (packaging/raiseVersion.ts,
 * .github/workflows/version.yml).
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { parseJson } from "../../core/formats/json.ts";
import { versionOf, versionToWrite, withVersion } from "../../packaging/projectVersion.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";

const root = join(import.meta.dirname, "..", "..");
const read = (path: string): string => readFileSync(join(root, path), "utf-8");

test("a merge raises the last number, unless the pull request chose the version", () => {
  assert.equal(versionToWrite("0.1.2", "0.1.2", "0.1.2"), "0.1.3");
  assert.equal(versionToWrite("0.1.9", "0.1.9", "0.1.9"), "0.1.10");
  assert.equal(versionToWrite("0.1.2", "0.2.0", "0.2.0"), null);
  // In the meantime, another pull request was merged, and the version went up.
  assert.equal(versionToWrite("0.1.2", "0.1.2", "0.1.3"), "0.1.4");
});

test("only three numbers are a version", () => {
  assert.equal(versionOf('{ "version": "1.20.3" }'), "1.20.3");
  for (const text of ["{}", '{ "version": 1 }', '{ "version": "1.2" }', '{ "version": "1.2.3-beta" }', "[]"]) {
    assert.throws(() => versionOf(text), text);
  }
});

test("the project's own files take a new version, and nothing else in them changes", () => {
  const version = versionOf(read("package.json"));
  for (const [name, places] of [["package.json", 1], ["package-lock.json", 2]] as const) {
    const old = read(name).replaceAll("\r\n", "\n").split("\n");
    const lines = withVersion(read(name), "98.7.6").split("\n");
    const changed = lines.flatMap((line, at) => (line === old[at] ? [] : [[old[at]?.trim(), line.trim()]]));
    assert.equal(lines.length, old.length, name);
    assert.deepEqual(changed, Array(places).fill([`"version": "${version}",`, '"version": "98.7.6",']), name);
  }
});

test("after a merge the script writes both files and says the version; it leaves a version that was chosen", (context) => {
  const folder = temporaryFolder(context);
  const git = (...words: string[]): string => execFileSync(
    "git",
    ["-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...words],
    { cwd: folder, encoding: "utf-8" },
  ).trim();
  const commit = (version: string, note: string): string => {
    writeFileSync(join(folder, "package.json"), withVersion('{ "name": "a", "version": "" }', version));
    writeFileSync(join(folder, "package-lock.json"), withVersion(
      '{ "name": "a", "version": "", "packages": { "": { "version": "" }, "b": { "version": "0.1.2" } } }',
      version,
    ));
    writeFileSync(join(folder, "note.txt"), note);
    git("add", ".");
    git("commit", "--quiet", "--message", note);
    return git("rev-parse", "HEAD");
  };
  const raise = (before: string, after: string): string => execFileSync(
    process.execPath,
    [join(root, "packaging", "raiseVersion.ts"), before, after],
    { cwd: folder, encoding: "utf-8" },
  ).trim();
  git("init", "--quiet");
  const first = commit("0.1.2", "first");
  const merged = commit("0.1.2", "a change");
  assert.equal(raise(first, merged), "0.1.3");
  assert.equal(versionOf(readFileSync(join(folder, "package.json"), "utf-8")), "0.1.3");
  assert.deepEqual(parseJson(readFileSync(join(folder, "package-lock.json"), "utf-8")), {
    name: "a",
    version: "0.1.3",
    packages: { "": { version: "0.1.3" }, b: { version: "0.1.2" } },
  });
  const chosen = commit("0.2.0", "a bigger step");
  assert.equal(raise(merged, chosen), "");
  assert.equal(git("status", "--short"), "");
});

test("GitHub raises the version on the main branch only, and installs nothing where it can write", () => {
  const recipe = read(".github/workflows/version.yml");
  assert.match(recipe, /\non:\n {2}push:\n {4}branches: \[main\]\n/);
  assert.match(recipe, /node packaging\/raiseVersion\.ts "\$BEFORE" "\$AFTER"/);
  assert.doesNotMatch(recipe, /pull_request|npm (?:ci|install)|npx/);
  // The main branch is protected. Only the key of this workflow can write to it.
  assert.match(recipe, /ssh-key: \$\{\{ secrets\.VERSION_KEY \}\}/);
  assert.doesNotMatch(recipe, /contents: write/);
});
