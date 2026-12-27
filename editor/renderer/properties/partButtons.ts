/**
 * The buttons that choose which part of an element the tools move: a barrel or its landing, a camera or what it looks
 * at.
 */

import { requestRender } from "../scene/renderLoop.ts";
import { showCopyDetails, updateTools } from "../window/actions.ts";
import { type ButtonChoice, choiceButtons } from "./controls.ts";

/** The handles in the view and the Properties follow the part that is chosen. */
export function partButtons<Part extends string>(parts: readonly ButtonChoice<Part>[], chosen: Part, choose: (part: Part) => void, about: string): HTMLElement {
  const choosePart = (part: Part): void => {
    choose(part);
    showCopyDetails();
    updateTools();
    requestRender();
  };
  return choiceButtons(parts, chosen, choosePart, about);
}
