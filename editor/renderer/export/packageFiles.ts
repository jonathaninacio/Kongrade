/**
 * The files of the package, listed at the left of the page.
 */

import { icon, type IconName } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { ExportFile } from "../../viewer/package/shownPackage.ts";
import { text } from "../strings.ts";
import type { ExportState } from "./exportState.ts";

const ICONS: Readonly<Record<ExportFile["kind"], IconName>> = { patch: "file", picture: "scene", other: "file" };
const ICON_SIZE = 15;

const KILOBYTE = 1024;
const MEGABYTE = 1024 * KILOBYTE;

/** Gives "12 B", "3.4 kB" or "5.6 MB". */
export function sizeText(bytes: number): string {
  if (bytes < KILOBYTE) {
    return `${bytes} B`;
  }
  return bytes < MEGABYTE ? `${(bytes / KILOBYTE).toFixed(1)} kB` : `${(bytes / MEGABYTE).toFixed(1)} MB`;
}

export function showFiles(page: ExportState): void {
  const { view } = page;
  const lines =
    view === null
      ? [makeElement("p", text.exportPage.noMod, "muted export-empty")]
      : [makeElement("div", view.fileName, "export-package-name"), ...view.files.map((file) => fileRow(page, file))];
  page.parts.files.replaceChildren(...lines);
}

function fileRow(page: ExportState, { name, kind, bytes }: ExportFile): HTMLElement {
  const row = makeElement("button", "", "export-file");
  row.classList.toggle("selected", name === page.chosen);
  row.title = name;
  row.append(icon(ICONS[kind], ICON_SIZE), makeElement("span", name, "export-file-name"), makeElement("span", sizeText(bytes.length), "export-file-size"));
  row.addEventListener("click", () => {
    page.chosen = name;
    showFiles(page);
    page.drawContent();
  });
  return row;
}
