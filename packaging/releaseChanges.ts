/**
 * The list "What's Changed" of a release, with a description under each pull request.
 *
 * GitHub makes the list, but it only has the titles. The description comes from the text of the pull request: it is its
 * first paragraph, before any heading. packaging/describeChanges.ts uses this file.
 */

import type { JsonValue } from "../core/formats/json.ts";
import { requireJsonList, requireJsonObject, requireWholeNumberIn } from "../core/formats/readJson.ts";

/**
 * A pull request in the list: "* [fix] map loading by @someone in https://github.com/…/pull/12". The list of the new
 * contributors has links too, but not "by".
 */
const LISTED_PULL_REQUEST = / by @\S+ in https:\/\/\S+\/pull\/(\d+)$/;
/** The questions of the form are comments, that nobody sees on GitHub. */
const COMMENT = /<!--[\s\S]*?-->/g;

/** The texts of the pull requests, by number. `answer` is the one of `gh pr list --json number,body`. */
export function textsOfPullRequests(answer: JsonValue): Map<number, string> {
  return new Map(requireJsonList(answer, "The pull requests", "a list").map((value) => {
    const { number, body } = requireJsonObject(value, "A pull request", 'an object { "number", "body" }');
    return [requireWholeNumberIn(number, "The number of a pull request", [1, Number.MAX_SAFE_INTEGER]), typeof body === "string" ? body : ""];
  }));
}

/** The description at the start of a pull request, on one line. It is empty when the text starts with a heading. */
export function descriptionOf(text: string): string {
  const [first = ""] = text.replaceAll("\r\n", "\n").replace(COMMENT, "").trim().split(/\n\s*\n|\n(?=#)/);
  return first.startsWith("#") ? "" : first.replace(/\s*\n\s*/g, " ");
}

/** The list of GitHub, with the description of each pull request that has one. */
export function withDescriptions(changes: string, texts: ReadonlyMap<number, string>): string {
  return changes.replaceAll("\r\n", "\n").split("\n").map((line) => {
    const number = LISTED_PULL_REQUEST.exec(line)?.[1];
    const description = number === undefined ? "" : descriptionOf(texts.get(Number(number)) ?? "");
    // The two spaces keep the description inside its line of the list.
    return description === "" ? line : `${line}\n\n  ${description}\n`;
  }).join("\n");
}
