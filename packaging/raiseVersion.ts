/**
 * Raises the version of the project after a merge, in package.json and its lock file, and prints the new one. When the
 * pull request chose its version, nothing changes and nothing is printed.
 * GitHub runs it (.github/workflows/version.yml). The two commits are the ones of the main branch, before and after the
 * merge.
 * node packaging/raiseVersion.ts <commit before> <commit after>
 */

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { versionOf, versionToWrite, withVersion } from "./projectVersion.ts";

const [before, after] = process.argv.slice(2);
if (before === undefined || after === undefined) {
  throw new Error("Usage: node packaging/raiseVersion.ts <commit before> <commit after>");
}
const versionAt = (commit: string): string => versionOf(execFileSync("git", ["show", `${commit}:package.json`], { encoding: "utf-8" }));

const version = versionToWrite(versionAt(before), versionAt(after), versionOf(readFileSync("package.json", "utf-8")));
if (version !== null) {
  for (const name of ["package.json", "package-lock.json"]) {
    writeFileSync(name, withVersion(readFileSync(name, "utf-8"), version));
  }
  console.log(version);
}
