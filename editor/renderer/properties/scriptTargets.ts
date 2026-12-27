/**
 * The two menus of an event or of an action of a script: what it is, and which element it names.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { bananasOf } from "../../viewer/export/scriptedMod.ts";
import { scriptChoices } from "../../viewer/scripts/scriptChoices.ts";
import type { Script, ScriptActionKind, ScriptEventKind } from "../../viewer/scripts/scriptTypes.ts";
import { assetOfPlacement } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { text } from "../strings.ts";
import { menu } from "./controls.ts";

/** An event or an action: its kind, and the element that it names. */
interface Named<Kind extends ScriptEventKind | ScriptActionKind> {
  readonly kind: Kind;
  readonly target: string;
  /** For the event "bananas" only: how many bananas. Without a count, all those of the mod. */
  readonly count?: number;
}

/** `ownRule` is the rule that holds the event. A rule cannot wait for itself, so the menu leaves it out. */
export function kindAndTarget<Kind extends ScriptEventKind | ScriptActionKind>(
  script: Script,
  ownRule: string | null,
  kinds: readonly (readonly [Kind, string])[],
  item: Named<Kind>,
  change: (item: Named<Kind>) => void,
): HTMLElement {
  const menus = makeElement("div", "", "event-selects");
  // An element that fits a kind does not fit another one, so a new kind starts without a target.
  menus.append(
    menu(kinds, item.kind, (kind) => change({ kind, target: "" }), "dialogue-switch"),
    item.kind === "bananas" ? bananaMenu(item, change) : targetMenu(script, ownRule, item, change),
  );
  return menus;
}

/** How many bananas to wait for: from one to all those of the mod. */
function bananaMenu<Kind extends ScriptEventKind | ScriptActionKind>({ kind, count }: Named<Kind>, change: (item: Named<Kind>) => void): HTMLElement {
  const words = text.scriptPage;
  const total = modState.modDocument === null ? 0 : bananasOf(modState.modDocument, assetOfPlacement).length;
  const counts = Array.from({ length: total }, (_, index) => index + 1);
  const choices = [["", words.bananaCount(undefined, total)] as const, ...counts.map((each) => [String(each), words.bananaCount(each, total)] as const)];
  const chosen = count === undefined || total === 0 ? "" : String(Math.min(count, total));
  return menu(choices, chosen, (value) => change({ kind, target: "", ...(value === "" ? {} : { count: Number(value) }) }), "dialogue-switch");
}

/** The elements of the mod that fit the kind of the event or of the action. */
function targetMenu<Kind extends ScriptEventKind | ScriptActionKind>(
  script: Script,
  ownRule: string | null,
  { kind, target }: Named<Kind>,
  change: (item: Named<Kind>) => void,
): HTMLElement {
  const mod = modState.modDocument;
  const place = { scriptId: modState.selectedCopy ?? "", otherRules: script.rules.filter(({ id }) => id !== ownRule) };
  const offered = mod === null ? [] : scriptChoices(mod, assetOfPlacement, place, kind, text.script.rule);
  const choices = [["", offered.length === 0 ? text.script.nothing : text.script.choose] as const, ...offered];
  // An element that was deleted is no longer in the list: nothing is chosen then.
  const chosen = offered.some(([id]) => id === target) ? target : "";
  return menu(choices, chosen, (id) => change({ kind, target: id }), "dialogue-switch");
}
