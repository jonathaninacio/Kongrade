/**
 * The window "New": it asks what kind of mod to make.
 */

import { dialogCard, openDialog } from "../../../ui/dialog.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement, makeSvgElement } from "../../../ui/makeElement.ts";
import { MOD_KINDS, type ModKind } from "../../viewer/document/modDocument.ts";
import { text } from "../strings.ts";

/** The parts of the picture of a sublayer seen from the side: its limits, its tunnels, and an island between them. */
const SUBLAYER_LINES: readonly { readonly name: string; readonly d: string }[] = [
  { name: "limit", d: "M6 8H90M6 64H90" },
  // The arrival is at the top right, and the exit at the bottom left.
  { name: "tunnel", d: "M64 8V22M76 8V22" },
  { name: "tunnel", d: "M20 64V50M32 64V50" },
  { name: "island", d: "M14 34H82C80 38 74 41 66 42L58 46H40L30 42C22 41 16 38 14 34Z" },
];

const PICTURES: Readonly<Record<ModKind, () => SVGSVGElement>> = { sublayer: sublayerPicture };

export function askNewMod(choose: (kind: ModKind) => void): void {
  const cross = makeElement("button", "", "icon-button");
  cross.title = text.newDialog.close;
  cross.append(icon("close", 17));
  const card = dialogCard("div", { title: text.newDialog.title, className: "new-dialog" });
  const header = makeElement("header");
  header.append(...card.children, cross);
  const kinds = makeElement("div", "", "new-kinds");
  card.append(header, kinds);
  const close = openDialog(card, () => close());
  cross.addEventListener("click", close);
  for (const kind of MOD_KINDS) {
    const button = makeElement("button", "", "new-kind");
    button.append(
      PICTURES[kind](),
      makeElement("span", text.newDialog.kinds[kind], "new-kind-name"),
      makeElement("span", text.newDialog.details[kind], "new-kind-detail"),
    );
    button.addEventListener("click", () => {
      close();
      choose(kind);
    });
    kinds.append(button);
  }
}

function sublayerPicture(): SVGSVGElement {
  const svg = makeSvgElement("svg", { viewBox: "0 0 96 72", class: "new-kind-picture", "aria-hidden": "true" });
  const stroke = { fill: "none", "stroke-width": "1.7", "stroke-linecap": "round", "stroke-linejoin": "round" };
  svg.append(...SUBLAYER_LINES.map(({ name, d }) => makeSvgElement("path", { ...stroke, class: name, d })));
  return svg;
}
