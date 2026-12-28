/**
 * Raises the version of the project after a merge, in package.json and its lock file, and prints the new one. The name
 * of a theme comes after it: "1.0.0 SnowFox". When the pull request chose its version, nothing changes and nothing is
 * printed.
 * GitHub runs it (.github/workflows/version.yml). The two commits are the ones of the main branch, before and after the
 * merge.
 * node packaging/raiseVersion.ts <commit before> <commit after>
 */

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { themeName, versionOf, versionToWrite, withVersion } from "./projectVersion.ts";

const [before, after] = process.argv.slice(2);
if (before === undefined || after === undefined) {
  throw new Error("Usage: node packaging/raiseVersion.ts <commit before> <commit after>");
}
const git = (...words: string[]): string => execFileSync("git", words, { encoding: "utf-8" }).trim();
const versionAt = (commit: string): string => versionOf(git("show", `${commit}:package.json`));

// A merge makes one commit, with the title of the pull request.
const title = git("show", "--no-patch", "--format=%s", after);
const now = versionOf(readFileSync("package.json", "utf-8"));
const version = versionToWrite({ before: versionAt(before), after: versionAt(after), now }, title);
if (version !== null) {
  for (const name of ["package.json", "package-lock.json"]) {
    writeFileSync(name, withVersion(readFileSync(name, "utf-8"), version));
  }
  console.log(`${version} ${themeName(title)}`.trim());
}
