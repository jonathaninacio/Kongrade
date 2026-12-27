/**
 * The panel of a whole script: its name, its memory, its colour. Without a script, the panel shows what the colours
 * mean.
 */

import { askConfirm } from "../../../ui/confirmDialog.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { withoutPlacements } from "../../viewer/document/removePlacements.ts";
import { SCRIPT_NAME_MAX, scriptOf } from "../../viewer/scripts/scriptBlock.ts";
import { SCRIPT_COLOR_NAMES, SCRIPT_COLORS, type ScriptColor } from "../../viewer/scripts/scriptTypes.ts";
import { text } from "../strings.ts";
import { cameraPanel, cardPanel } from "./cardPanel.ts";
import { caption, showInCreateButton } from "./panelFields.ts";
import { changeScript } from "./scriptChanges.ts";
import { memoryWords } from "./scriptMemory.ts";
import { cardOf, placementOf, type ScriptPlane, shotOf, words } from "./scriptPlane.ts";

/** The panel of a whole script: its name, its memory, its colour, and the button that removes it. */
function scriptPanel(page: ScriptPlane, placement: ModPlacement): HTMLElement[] {
  const script = scriptOf(placement);
  return [
    caption(words.name),
    scriptNameField(page, placement),
    caption(words.memory),
    memoryChoices(page, placement.id, script.remembered),
    caption(words.colour),
    colourChoices(page, placement.id, script.color),
    showInCreateButton(page, placement.id),
    removeScriptButton(page, placement),
  ];
}

function scriptNameField(page: ScriptPlane, placement: ModPlacement): HTMLInputElement {
  const name = makeElement("input", "", "script-select");
  name.value = placement.label;
  name.maxLength = SCRIPT_NAME_MAX;
  name.addEventListener("change", () => {
    const document = page.parts.document();
    const typed = name.value.trim();
    if (document !== null && typed !== "" && typed !== placement.label) {
      page.parts.changeDocument({ ...document, placements: document.placements.map((each) => (each.id === placement.id ? { ...each, label: typed } : each)) });
    }
  });
  return name;
}

/** Whether the script's effect stays or resets when the sublayer is loaded again. */
function memoryChoices(page: ScriptPlane, block: string, chosen: boolean): HTMLDivElement {
  const memory = makeElement("div", "", "script-memory-choices");
  for (const remembered of [true, false]) {
    const button = makeElement("button", "", "script-memory-choice");
    button.append(memoryWords(remembered));
    button.title = remembered ? text.script.rememberedHelp : text.script.everyVisitHelp;
    button.setAttribute("aria-pressed", String(chosen === remembered));
    button.addEventListener("click", () => {
      if (chosen !== remembered) {
        changeScript(page, block, { remembered });
      }
    });
    memory.append(button);
  }
  return memory;
}

function colourChoices(page: ScriptPlane, block: string, chosen: ScriptColor): HTMLDivElement {
  const colours = makeElement("div", "", "script-colours");
  for (const color of SCRIPT_COLOR_NAMES) {
    const swatch = makeElement("button", "", "script-colour");
    swatch.style.background = SCRIPT_COLORS[color];
    swatch.title = color;
    swatch.setAttribute("aria-pressed", String(color === chosen));
    swatch.addEventListener("click", () => changeScript(page, block, { color }));
    colours.append(swatch);
  }
  return colours;
}

function removeScriptButton(page: ScriptPlane, placement: ModPlacement): HTMLButtonElement {
  const remove = makeElement("button", "", "script-wide-button");
  remove.append(icon("trash", 14), makeElement("span", words.removeScript));
  remove.addEventListener("click", () => {
    askConfirm({
      title: words.removeScriptTitle,
      message: words.removeScriptMessage(placement.label),
      confirm: words.remove,
      cancel: text.cancel,
      danger: true,
    }, (yes) => {
      const document = page.parts.document();
      if (yes && document !== null) {
        page.chosenBlock = null;
        page.selected = null;
        page.parts.changeDocument(withoutPlacements(document, [placement.id]));
      }
    });
  });
  return remove;
}

function legend(): HTMLElement[] {
  const shown: HTMLElement[] = [makeElement("p", words.pick, "muted"), caption(words.colours)];
  for (const [family, name] of [
    ["event", words.familyEvent],
    ["wait", words.familyWait],
    ["object", words.familyObject],
    ["character", words.familyCharacter],
    ["camera", words.familyCamera],
  ] as const) {
    const line = makeElement("p", "", "script-legend");
    line.append(makeElement("span", "", `script-square family-${family}`), makeElement("span", name));
    shown.push(line);
  }
  return shown;
}

export function drawSide(page: ScriptPlane): void {
  const tabs = makeElement("nav", "", "segmented script-tabs");
  for (const [value, name] of [
    ["properties", words.properties],
    ["scripts", words.scripts],
  ] as const) {
    const button = makeElement("button", name);
    button.classList.toggle("selected", page.tab === value);
    button.addEventListener("click", () => {
      page.tab = value;
      drawSide(page);
    });
    tabs.append(button);
  }
  const body: HTMLElement[] = [];
  if (page.tab === "properties") {
    const card = page.selected === null ? undefined : cardOf(page, page.selected);
    const shot = page.selected?.where === "camera" ? shotOf(page, page.selected.block) : null;
    body.push(
      ...(page.selected !== null && shot !== null
        ? cameraPanel(page, page.selected.block, shot)
        : page.selected !== null && card !== undefined ? cardPanel(page, page.selected, card) : legend()),
    );
  } else {
    const placement = page.chosenBlock === null ? undefined : placementOf(page, page.chosenBlock);
    if (placement !== undefined) {
      body.push(...scriptPanel(page, placement));
    } else {
      body.push(makeElement("p", words.scriptList, "muted"));
    }
  }
  page.parts.side.replaceChildren(tabs, ...body);
}
