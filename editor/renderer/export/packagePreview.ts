/**
 * The picture of the mod. Kongrade Patcher shows it on the card of the mod.
 *
 * The user chooses a picture on the disk, then the part of it to keep.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { base64 } from "../base64.ts";
import { cropPreview } from "../dialogs/cropPreview.ts";
import { text } from "../strings.ts";
import { runChecks } from "./exportChecks.ts";
import { type ExportState, readModAgain, sayErrors } from "./exportState.ts";
import { showFiles } from "./packageFiles.ts";

export function previewSection(page: ExportState): HTMLElement[] {
  const words = text.exportPage;
  const buttons = makeElement("div", "", "export-preview-buttons");
  const choose = previewButton(words.choosePreview, () => sayErrors(page, choosePreview(page)));
  choose.title = words.choosePreviewHelp;
  buttons.append(choose);
  if (page.preview !== null) {
    buttons.append(previewButton(words.removePreview, () => sayErrors(page, removePreview(page))));
  }
  const box = makeElement("div", "", "export-preview");
  box.append(page.preview === null ? makeElement("p", words.noPreviewYet, "muted") : picture(page.preview), buttons);
  return [makeElement("h3", words.preview, "export-section"), box];
}

function picture(png: Uint8Array): HTMLImageElement {
  const image = makeElement("img", "", "export-preview-picture");
  image.alt = text.exportPage.preview;
  image.src = `data:image/png;base64,${base64(png)}`;
  return image;
}

function previewButton(name: string, run: () => void): HTMLButtonElement {
  const button = makeElement("button", name);
  button.type = "button";
  button.addEventListener("click", run);
  return button;
}

async function choosePreview(page: ExportState): Promise<void> {
  const chosen = await page.api.exportReadPicture();
  const cropped = chosen === null ? null : await cropPreview(chosen);
  if (cropped !== null) {
    await page.api.exportSetPreview(cropped);
    previewChanged(page, cropped);
  }
}

async function removePreview(page: ExportState): Promise<void> {
  await page.api.exportRemovePreview();
  previewChanged(page, null);
}

/** The picture is a file of the package, so the files and the checks change with it. */
function previewChanged(page: ExportState, next: Uint8Array | null): void {
  page.preview = next;
  runChecks(page);
  readModAgain(page);
  showFiles(page);
  page.drawContent();
}
