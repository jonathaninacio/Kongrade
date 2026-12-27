/** The pieces that both states of the panel at the right are made of. */

import { icon, type IconName } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";

export function panelSection(title: string, ...content: readonly HTMLElement[]): HTMLElement {
  const section = makeElement("section", "", "voxelize-section");
  section.append(makeElement("h3", title), ...content);
  return section;
}

/** A sentence that explains what is above it. */
export function help(sentence: string): HTMLParagraphElement {
  return makeElement("p", sentence, "muted");
}

/** Orange for what the user should know, red for what stops them. */
export function notice(tone: "warning" | "error", message: string): HTMLElement {
  const box = makeElement("p", message, `voxelize-notice ${tone}`);
  box.setAttribute("role", "status");
  return box;
}

export function iconAndText(iconName: IconName, words: string, className: string, size = 16): HTMLButtonElement {
  const button = makeElement("button", "", className);
  button.type = "button";
  button.append(icon(iconName, size), makeElement("span", words));
  return button;
}
