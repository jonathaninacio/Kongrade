/**
 * The switches of an element: those that it turns on, and those that it reacts to.
 */

import { shownNumbers } from "../../../core/formats/numbers.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { type ModPlacement, SWITCH_NAME_MAX } from "../../viewer/document/modDocument.ts";
import { withSwitch } from "../../viewer/document/modSwitches.ts";
import { AND_BLOCK_SLOTS } from "../../viewer/switches/andBlock.ts";
import { switchInSlot, type SwitchSlot, withSwitchLink } from "../../viewer/switches/switchSlots.ts";
import { changeMod } from "../create/changeMod.ts";
import { modState } from "../create/modState.ts";
import { askName } from "../dialogs/askName.ts";
import { text } from "../strings.ts";
import { createDetails } from "../window/pageElements.ts";
import { controlLine, controlLines, factList, menu, mutedText } from "./controls.ts";

const NO_SWITCH = "";
const NEW_SWITCH = "new";

/** One menu for each slot of the element. A menu holds the switches of the mod, and "New switch…". */
function switchSection(placement: ModPlacement, slots: readonly SwitchSlot[]): HTMLElement[] {
  if (slots.length === 0) {
    return [];
  }
  const lines = slots.map((slot) => {
    const { name, help } = slotWords(slot);
    return controlLine(name, help, slotMenu(placement, slot));
  });
  return [makeElement("h3", text.switchLinks.title), mutedText(text.switchLinks.help), controlLines(...lines)];
}

function slotMenu(placement: ModPlacement, slot: SwitchSlot): HTMLSelectElement {
  const mod = modState.modDocument;
  const current = mod === null ? NO_SWITCH : (switchInSlot(mod, placement, slot.key)?.id ?? NO_SWITCH);
  const switches = (mod?.switches ?? []).map(({ id, name }) => [id, name] as const);
  const choices = [[NO_SWITCH, text.switchLinks.none] as const, ...switches, [NEW_SWITCH, text.dialogue.newSwitch] as const];
  const list = menu(
    choices,
    current,
    (chosen) => {
      if (chosen === NEW_SWITCH) {
        // The menu goes back to its switch, in case the user gives no name to the new one.
        list.value = current;
        askNewSwitch(placement, slot);
      } else {
        changeMod((document) => withSwitchLink(document, placement.id, slot.key, chosen === NO_SWITCH ? null : chosen));
      }
    },
    "dialogue-switch",
  );
  return list;
}

/** Asks for the name of a new switch, then puts it in the slot. */
function askNewSwitch(placement: ModPlacement, slot: SwitchSlot): void {
  const addSwitch = (name: string): void =>
    changeMod((mod) => {
      const made = withSwitch(mod, name);
      return withSwitchLink(made.document, placement.id, slot.key, made.id);
    });
  const ask = {
    title: text.dialogue.newSwitchTitle,
    action: text.categories.create,
    initial: "",
    placeholder: text.dialogue.switchName,
    maxLength: SWITCH_NAME_MAX,
    taken: (modState.modDocument?.switches ?? []).map(({ name }) => name),
    takenHelp: text.dialogue.switchNameTaken,
    clean: (typed: string) => (typed.trim() === "" ? null : typed.trim()),
  };
  askName(ask, addSwitch);
}

interface SlotWords {
  readonly name: string;
  readonly help: string;
}

/** The slots that have a name of their own in the editor. */
const NAMED_SLOTS: ReadonlyMap<string, SlotWords> = new Map([
  ["appear", { name: text.switchLinks.appear, help: text.switchLinks.appearHelp }],
  ["disappear", { name: text.switchLinks.disappear, help: text.switchLinks.disappearHelp }],
  ["taken", { name: text.switchLinks.taken, help: text.switchLinks.takenHelp }],
  ["output", { name: text.switchLinks.output, help: text.switchLinks.outputHelp }],
]);

function slotWords({ key, direction }: SwitchSlot): SlotWords {
  const words = text.switchLinks;
  const [, link] = /^link:(.*)$/s.exec(key) ?? [];
  if (link !== undefined) {
    return { name: direction === "write" ? words.turnsOn(link) : words.reads(link), help: words.ownHelp };
  }
  const [, input] = /^input(.*)$/s.exec(key) ?? [];
  if (input !== undefined) {
    return { name: words.input(input), help: words.inputHelp };
  }
  return NAMED_SLOTS.get(key) ?? { name: key, help: "" };
}

/** The properties of an AND block: it turns its switch on once all the switches that it reads are on. */
export function showSwitchAndDetails(placement: ModPlacement): void {
  createDetails.append(
    mutedText(text.switchLinks.andHelp),
    factList([[text.position, shownNumbers(placement.position)]]),
    ...switchSection(placement, AND_BLOCK_SLOTS),
  );
}
