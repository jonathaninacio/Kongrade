/**
 * The small fields of the panel at the right: a caption, a menu, a number of bananas, a button.
 */

import { icon } from "../../../ui/icons.ts";
import { makeElement, makeOption } from "../../../ui/makeElement.ts";
import type { ScriptTargetKind } from "../../viewer/export/scripts/scriptTarget.ts";
import { type CardKind, FAMILY, PICTURE } from "./scriptCardLook.ts";
import { type ScriptPlane, words } from "./scriptPlane.ts";

export function caption(name: string): HTMLParagraphElement {
  return makeElement("p", name, "script-caption");
}

/** A menu of the elements of these kinds. The ones in `greyed` are shown, but cannot be chosen. */
export function targetMenu(
  page: ScriptPlane,
  kinds: readonly ScriptTargetKind[],
  chosen: string,
  greyed: ReadonlySet<string>,
  choose: (id: string) => void,
): HTMLSelectElement {
  const found = page.parts.copiesOf(kinds);
  const menu = makeElement("select", "", "script-select");
  menu.append(
    makeOption("", found.length === 0 ? words.nothing : words.choose),
    ...found.map(([id, name]) => {
      const isGreyed = greyed.has(id) && id !== chosen;
      return makeOption(id, isGreyed ? `${name} — ${words.appearsByScript}` : name, isGreyed);
    }),
  );
  menu.value = found.some(([id]) => id === chosen) ? chosen : "";
  menu.addEventListener("change", () => choose(menu.value));
  return menu;
}

/** Chooses how many bananas an event waits for. An undefined `count` means all the bananas of the mod. */
export function bananaFields(page: ScriptPlane, count: number | undefined, set: (count: number | undefined) => void): HTMLElement[] {
  const total = page.parts.bananas();
  const most = Math.max(1, total);
  const choice = makeElement("nav", "", "choices script-choice");
  choice.setAttribute("aria-label", words.howMany);
  choice.append(
    choiceButton(words.allBananas, count === undefined, () => set(undefined)),
    choiceButton(words.thisMany, count !== undefined, () => set(most)),
  );
  if (count === undefined) {
    return [choice, makeElement("p", words.everyBanana(total), "muted script-help")];
  }
  const line = makeElement("p", "", "scene-seconds");
  line.append(bananaCountInput(Math.min(count, most), most, set), makeElement("span", words.ofBananas(total)));
  return [choice, line];
}

function choiceButton(name: string, isChosen: boolean, choose: () => void): HTMLButtonElement {
  const button = makeElement("button", name);
  button.type = "button";
  button.setAttribute("aria-pressed", String(isChosen));
  button.addEventListener("click", () => {
    if (!isChosen) {
      choose();
    }
  });
  return button;
}

function bananaCountInput(count: number, most: number, set: (count: number) => void): HTMLInputElement {
  const input = makeElement("input");
  input.type = "number";
  input.min = "1";
  input.max = String(most);
  input.step = "1";
  input.value = String(count);
  input.setAttribute("aria-label", words.howMany);
  input.addEventListener("change", () => {
    const typed = Math.round(Number(input.value) || 1);
    set(Math.min(most, Math.max(1, typed)));
  });
  return input;
}

export function showInCreateButton(page: ScriptPlane, id: string): HTMLButtonElement {
  const button = makeElement("button", "", "script-wide-button");
  button.append(icon("modifier", 14), makeElement("span", words.showInCreate));
  button.disabled = id === "";
  button.addEventListener("click", () => page.parts.showInCreate(id));
  return button;
}

export function panelHead(kind: CardKind, name: string): HTMLElement {
  const head = makeElement("div", "", "script-panel-head");
  const mini = makeElement("span", "", `script-card mini family-${FAMILY[kind]}`);
  mini.append(icon(PICTURE[kind], 12));
  head.append(mini, makeElement("span", name));
  return head;
}

export function removeCardButton(remove: () => void): HTMLButtonElement {
  const button = makeElement("button", "", "script-wide-button");
  button.append(icon("trash", 14), makeElement("span", words.remove));
  button.addEventListener("click", remove);
  return button;
}

/** A menu with its choices, on "Choose…" while `chosen` is not one of them. */
export function choiceMenu(empty: string, choices: readonly (readonly [string, string])[], chosen: string, choose: (value: string) => void): HTMLSelectElement {
  const menu = makeElement("select", "", "script-select");
  menu.append(makeOption("", empty), ...choices.map(([value, name]) => makeOption(value, name)));
  menu.value = choices.some(([value]) => value === chosen) ? chosen : "";
  menu.addEventListener("change", () => choose(menu.value));
  return menu;
}
