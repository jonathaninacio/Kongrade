/**
 * The properties of a Script block: its form, its memory, its colour, then its steps or its rules.
 */

import { shownNumbers } from "../../../core/formats/numbers.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { withScriptKeepingCamera } from "../../viewer/scripts/sceneOfScript.ts";
import { scriptOf } from "../../viewer/scripts/scriptBlock.ts";
import { DEFAULT_LANES, type Script, SCRIPT_COLOR_NAMES, SCRIPT_COLORS } from "../../viewer/scripts/scriptTypes.ts";
import { changeMod } from "../create/changeMod.ts";
import { memoryWords } from "../script/scriptMemory.ts";
import { text } from "../strings.ts";
import { setEnvironment } from "../window/actions.ts";
import { createDetails } from "../window/pageElements.ts";
import { choiceButtons, colourSquares, controlLine, controlLines, factList, mutedText } from "./controls.ts";
import { ruleSections, stepSections } from "./scriptRules.ts";

export function showScriptDetails(placement: ModPlacement): void {
  const script = scriptOf(placement);
  const change = (next: Partial<Script>): void => changeMod((mod) => withScriptKeepingCamera(mod, placement.id, { ...scriptOf(placement), ...next }));
  createDetails.append(
    mutedText(text.script.help),
    factList([[text.position, shownNumbers(placement.position)]]),
    controlLines(...(script.form === "lanes" ? [] : [formLine(script.form, change)]), memoryLine(script, change), colourLine(script, change)),
    ...contents(script, change),
  );
}

type ChangeScript = (next: Partial<Script>) => void;

function contents(script: Script, change: ChangeScript): HTMLElement[] {
  switch (script.form) {
    case "lanes":
      return lanesSummary(script);
    case "steps":
      return stepSections(script, change);
    case "rules":
      return ruleSections(script, change);
  }
}

function formLine(form: "steps" | "rules", change: ChangeScript): HTMLElement {
  const words = text.script;
  const forms = [
    { value: "steps", name: words.steps, help: words.stepsHelp },
    { value: "rules", name: words.rules, help: words.rulesHelp },
  ] as const;
  return controlLine(words.form, "", choiceButtons(forms, form, (chosen) => change({ form: chosen })));
}

/** Whether the effect of the script stays once it has played, or starts again at each visit. */
function memoryLine(script: Script, change: ChangeScript): HTMLElement {
  const words = text.script;
  const choices = [
    { value: true, name: memoryWords(true), help: words.rememberedHelp },
    { value: false, name: memoryWords(false), help: words.everyVisitHelp },
  ];
  return controlLine(words.memory, "", choiceButtons(choices, script.remembered, (remembered) => change({ remembered })));
}

function colourLine(script: Script, change: ChangeScript): HTMLElement {
  const colours = SCRIPT_COLOR_NAMES.map((name) => ({ name, colour: SCRIPT_COLORS[name], title: name }));
  return controlLine(text.script.color, "", colourSquares(colours, script.color, (color) => change({ color })));
}

/** A script made in the Script environment is too large for the Properties. They count its cards, and lead to it. */
function lanesSummary({ lanes = DEFAULT_LANES }: Script): HTMLElement[] {
  const cardCount = lanes.rows.reduce((sum, cards) => sum + cards.length, 0);
  const open = makeElement("button", text.script.editInScript);
  open.addEventListener("click", () => setEnvironment("script"));
  return [mutedText(text.script.lanesSummary(lanes.events.length, cardCount)), open];
}
