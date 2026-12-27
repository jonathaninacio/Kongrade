/**
 * Shows the chosen file of the package: the patch, or the picture of the mod. The other files only show their size.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { ExportFile } from "../../viewer/package/shownPackage.ts";
import { base64 } from "../base64.ts";
import { text } from "../strings.ts";
import { type ExportState, NOTHING_DRAWN } from "./exportState.ts";
import { sizeText } from "./packageFiles.ts";
import { showPatch } from "./packagePatch.ts";

export function showContent(page: ExportState): void {
  const { content } = page.parts;
  const { view, chosen } = page;
  page.drawn = NOTHING_DRAWN;
  content.replaceChildren();
  const file = view?.files.find(({ name }) => name === chosen);
  if (view === null || file === undefined) {
    return;
  }
  content.append(makeElement("h2", file.name, "export-content-title"));
  if (file.kind === "patch") {
    showPatch(page, view);
  } else {
    const shown = file.kind === "picture" ? pictureOf(file) : makeElement("p", text.exportPage.noPreview, "muted");
    content.append(makeElement("p", sizeText(file.bytes.length), "muted"), shown);
  }
}

/** The picture of a mod is always a PNG file. */
function pictureOf({ name, bytes }: ExportFile): HTMLElement {
  const picture = makeElement("img", "", "export-picture");
  picture.alt = name;
  picture.src = `data:image/png;base64,${base64(bytes)}`;
  return picture;
}
