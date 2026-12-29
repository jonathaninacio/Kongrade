/**
 * The notes of a release have the description of each pull request (packaging/releaseChanges.ts,
 * .github/workflows/package.yml).
 */

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { descriptionOf, textsOfPullRequests, withDescriptions } from "../../packaging/releaseChanges.ts";
import { temporaryFolder } from "../support/temporaryFolder.ts";

const root = join(import.meta.dirname, "..", "..");
const PULLS = "https://github.com/someone/Kongrade/pull";
/** The list as GitHub makes it. */
const CHANGES = [
  "## What's Changed",
  `* [fix] a door by @someone in ${PULLS}/7`,
  `* [feature] a card by @robot[bot] in ${PULLS}/12`,
  "",
  "## New Contributors",
  `* @someone made their first contribution in ${PULLS}/7`,
  "",
  "**Full Changelog**: https://github.com/someone/Kongrade/compare/v0.2.4...v0.2.8",
].join("\n");

test("the description is the first paragraph of a pull request, before any heading", () => {
  assert.equal(descriptionOf("The door opens again.\n\n## What changes\n\nMore."), "The door opens again.");
  // GitHub ends the lines of its form like Windows.
  assert.equal(descriptionOf("The door\r\nopens again.\r\n\r\nMore."), "The door opens again.");
  assert.equal(descriptionOf("The door opens again.\n## What changes"), "The door opens again.");
  assert.equal(descriptionOf("<!-- Thank you\nfor your help! -->\n\nThe door opens again."), "The door opens again.");
});

test("a pull request without a description gives an empty one", () => {
  for (const text of ["", "## What changes\n\nThe door opens again.", readFileSync(join(root, ".github", "pull_request_template.md"), "utf-8")]) {
    assert.equal(descriptionOf(text), "", text);
  }
});

test("each pull request of the list gets its description, and nothing else changes", () => {
  const described = withDescriptions(CHANGES, new Map([[7, "The door opens again."], [12, "A new card."]]));
  assert.equal(described, CHANGES
    .replace("/pull/7\n* [feature]", "/pull/7\n\n  The door opens again.\n\n* [feature]")
    .replace("/pull/12\n", "/pull/12\n\n  A new card.\n\n"));
  assert.equal(withDescriptions(CHANGES, new Map([[7, "## What changes"]])), CHANGES);
});

test("the texts are read from the answer of GitHub", () => {
  assert.deepEqual(textsOfPullRequests([{ number: 7, body: "A door." }, { number: 8, body: null }]), new Map([[7, "A door."], [8, ""]]));
  assert.throws(() => textsOfPullRequests({ message: "Not Found" }), /must be a list/);
});

test("the script prints the list with its descriptions", (context) => {
  const folder = temporaryFolder(context);
  const file = (name: string, text: string): string => {
    writeFileSync(join(folder, name), text);
    return join(folder, name);
  };
  const files = [file("changes.md", CHANGES), file("pulls.json", JSON.stringify([{ number: 12, body: "A new card.\r\n\r\n## Why" }]))];
  const printed = execFileSync(process.execPath, [join(root, "packaging", "describeChanges.ts"), ...files], { encoding: "utf-8" });
  assert.equal(printed, `${withDescriptions(CHANGES, new Map([[12, "A new card."]]))}\n`);
});

test("GitHub writes these descriptions in the notes of the release", () => {
  const recipe = readFileSync(join(root, ".github", "workflows", "package.yml"), "utf-8");
  assert.match(recipe, /node packaging\/describeChanges\.ts changes\.md pull-requests\.json\) > notes\.md\n/);
  assert.match(recipe, /--notes-file notes\.md\n/);
  // Without this right, GitHub does not give the texts of the pull requests.
  assert.match(recipe, /\n {6}pull-requests: read\n/);
});
