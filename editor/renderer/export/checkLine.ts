/**
 * One line of what a check or a test found: "Error" or "Warning", then the problem.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { ExportCheck } from "../../viewer/checks/exportCheckTypes.ts";
import { text } from "../strings.ts";

export function checkLine(level: ExportCheck["level"], message: string): HTMLLIElement {
  const line = makeElement("li", message, `export-check ${level}`);
  line.prepend(makeElement("span", text.exportPage.checks[level], "export-check-level"));
  return line;
}
