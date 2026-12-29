/**
 * Prints the list "What's Changed" of a release, with a description under each pull request.
 * GitHub runs it (.github/workflows/package.yml).
 * node packaging/describeChanges.ts <the list of GitHub> <the pull requests, from "gh pr list --json number,body">
 */

import { readFileSync } from "node:fs";
import { parseJson } from "../core/formats/json.ts";
import { textsOfPullRequests, withDescriptions } from "./releaseChanges.ts";

const [changes, pullRequests] = process.argv.slice(2);
if (changes === undefined || pullRequests === undefined) {
  throw new Error("Usage: node packaging/describeChanges.ts <the list of GitHub> <the pull requests>");
}
console.log(withDescriptions(readFileSync(changes, "utf-8"), textsOfPullRequests(parseJson(readFileSync(pullRequests, "utf-8")))));
