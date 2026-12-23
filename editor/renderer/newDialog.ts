/**
 * The "New" window of the Create environment, in the middle of the screen: what to make. Only the sublayer,
 * with a small picture of one, seen from the side: its top and bottom limits, the arrival tunnel up on the right
 * (open downward), the exit tunnel down on the left (open upward), and between them an island floating in the air that
 * reaches under both tunnels.
 */

import { MOD_KINDS, type ModKind } from "../viewer/modDocument.ts";
import { icon } from "../../ui/icons.ts";
import { text } from "./strings.ts";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

function svgElement(name: string, attributes: Record<string, string>): SVGElement {
  const node = document.createElementNS(SVG_NAMESPACE, name);
  for (const [key, value] of Object.entries(attributes)) {
    node.setAttribute(key, value);
  }
  return node;
}

/** The sublayer seen from the side (96 × 72): greys only: the limits light, the tunnels dark, the island between. */
function sublayerPicture(): SVGSVGElement {
  const svg = svgElement("svg", { viewBox: "0 0 96 72", class: "new-kind-picture", "aria-hidden": "true" }) as SVGSVGElement;
  const stroke = { fill: "none", "stroke-width": "1.7", "stroke-linecap": "round", "stroke-linejoin": "round" };
  // The sublayer's top and bottom limits.
  svg.append(svgElement("path", { ...stroke, class: "limit", d: "M6 8H90M6 64H90" }));
  // The arrival tunnel: from the top limit, up on the right, open downward.
  svg.append(svgElement("path", { ...stroke, class: "tunnel", d: "M64 8V22M76 8V22" }));
  // The exit tunnel: from the bottom limit, down on the left, open upward.
  svg.append(svgElement("path", { ...stroke, class: "tunnel", d: "M20 64V50M32 64V50" }));
  // The floating island, reaching under the arrival tunnel and over the exit tunnel.
  svg.append(svgElement("path", { ...stroke, class: "island", d: "M14 34H82C80 38 74 41 66 42L58 46H40L30 42C22 41 16 38 14 34Z" }));
  return svg;
}

const PICTURES: Readonly<Record<ModKind, () => SVGSVGElement>> = { sublayer: sublayerPicture };

/**
 * Builds the window in its element (index.html) and returns the function that opens it; `choose` is called with the
 * kind picked. The window closes with its ×, Escape, or a click beside it.
 */
export function setUpNewDialog(backdrop: HTMLElement, choose: (kind: ModKind) => void): () => void {
  const card = document.createElement("div");
  card.className = "card dialog";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  const header = document.createElement("header");
  const title = document.createElement("h2");
  title.id = "new-dialog-title";
  title.textContent = text.newDialog.title;
  card.setAttribute("aria-labelledby", title.id);
  const close = document.createElement("button");
  close.className = "icon-button";
  close.title = text.newDialog.close;
  close.append(icon("close", 17));
  header.append(title, close);
  const kinds = document.createElement("div");
  kinds.className = "new-kinds";
  const hide = (): void => {
    backdrop.hidden = true;
  };
  for (const kind of MOD_KINDS) {
    const button = document.createElement("button");
    button.className = "new-kind";
    const name = document.createElement("span");
    name.className = "new-kind-name";
    name.textContent = text.newDialog.kinds[kind];
    const detail = document.createElement("span");
    detail.className = "new-kind-detail";
    detail.textContent = text.newDialog.details[kind];
    button.append(PICTURES[kind](), name, detail);
    button.addEventListener("click", () => {
      hide();
      choose(kind);
    });
    kinds.append(button);
  }
  card.append(header, kinds);
  backdrop.replaceChildren(card);
  close.addEventListener("click", hide);
  backdrop.addEventListener("pointerdown", (event) => {
    if (event.target === backdrop) {
      hide();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !backdrop.hidden) {
      hide();
    }
  });
  return () => {
    backdrop.hidden = false;
  };
}
