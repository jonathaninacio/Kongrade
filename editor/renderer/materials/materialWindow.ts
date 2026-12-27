/**
 * The window that chooses a material of the game.
 *
 * The world is chosen at the top. Its materials show on the left, and the facts of the selected one on the right.
 * "Apply" tries a material while the window stays open.
 */

import { PALETTE_LIMIT, type VoxelMaterialPresets } from "../../../core/voxel/materials/materialTypes.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement, makeOption } from "../../../ui/makeElement.ts";
import { mutedText } from "../properties/controls.ts";
import { text } from "../strings.ts";
import { edibleMark } from "./edibleMark.ts";
import {
  choiceOfMaterial,
  currentEntry,
  entriesByType,
  type MaterialChoice,
  materialEntries,
  type MaterialEntry,
  type MaterialPlace,
  paletteNames,
  type SlotsByMaterial,
  slotsByMaterial,
  typeOfSlot,
} from "./materialEntries.ts";
import { materialFacts } from "./materialFacts.ts";
import { fillGrid, markSelected } from "./materialGrid.ts";
import type { MaterialSource } from "./materialSource.ts";
import { showPicture } from "./pictures.ts";

/** What the window is opened for: one slot of an element. */
export interface MaterialRequest extends MaterialPlace {
  /** The slot that is given a material, such as "Rock_Type_00". */
  readonly slot: string;
  /** How many palettes the mod would use if the element took this one. */
  readonly paletteCountWith: (palette: string) => number;
  /** Shows a material on the element while the window stays open. */
  readonly apply: (choice: MaterialChoice) => void;
}

/** The value of "All" in the menu of the worlds. */
const ALL_WORLDS = "";
/** The width and the height of the picture beside the facts, in pixels. */
const LARGE_PICTURE_SIZE = 128;

type Answer = (choice: MaterialChoice | null) => void;
export type OpenMaterialWindow = (request: MaterialRequest) => Promise<MaterialChoice | null>;

/**
 * Prepares the window in its element. The function returned opens it, and gives the material chosen. It gives null when
 * the window is closed without a choice: the caller then takes away what "Apply" tried.
 */
export function setUpMaterialWindow(backdrop: HTMLElement, source: MaterialSource): OpenMaterialWindow {
  let answer: Answer | null = null;
  const close: Answer = (choice) => {
    backdrop.hidden = true;
    const waiting = answer;
    answer = null;
    waiting?.(choice);
  };
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) {
      close(null);
    }
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !backdrop.hidden) {
      close(null);
    }
  });
  return async (request) => {
    close(null);
    const palettes = await source.palettes();
    const chosen = new Promise<MaterialChoice | null>((resolve) => {
      answer = resolve;
    });
    showWindow(backdrop, newWindow(source, palettes, request, close));
    return chosen;
  };
}

/** The window while it is open. */
interface OpenWindow {
  readonly source: MaterialSource;
  readonly palettes: VoxelMaterialPresets;
  readonly slots: SlotsByMaterial;
  readonly request: MaterialRequest;
  readonly close: Answer;
  readonly parts: WindowParts;
  selected: Selected | null;
}

interface Selected {
  readonly entry: MaterialEntry;
  readonly choice: MaterialChoice;
}

interface WindowParts {
  readonly world: HTMLSelectElement;
  readonly grid: HTMLElement;
  readonly facts: HTMLElement;
  readonly warning: HTMLElement;
  readonly apply: HTMLButtonElement;
  readonly choose: HTMLButtonElement;
}

function newWindow(source: MaterialSource, palettes: VoxelMaterialPresets, request: MaterialRequest, close: Answer): OpenWindow {
  const words = text.materialPicker;
  const parts = {
    world: worldMenu(paletteNames(palettes), request.scenePalettes),
    grid: makeElement("div", "", "material-grid"),
    facts: makeElement("div", "", "material-sheet"),
    warning: makeElement("p", "", "material-warning"),
    apply: makeElement("button", words.apply),
    choose: makeElement("button", words.choose, "primary"),
  };
  return { source, palettes, slots: slotsByMaterial(palettes), request, close, parts, selected: null };
}

function showWindow(backdrop: HTMLElement, open: OpenWindow): void {
  const { parts, request, palettes, close } = open;
  parts.apply.title = text.materialPicker.applyHelp;
  parts.world.addEventListener("change", () => showWorld(open));
  parts.choose.addEventListener("click", () => {
    if (open.selected !== null) {
      close(open.selected.choice);
    }
  });
  parts.apply.addEventListener("click", () => {
    if (open.selected !== null) {
      request.apply(open.selected.choice);
    }
  });
  parts.world.value = request.palette !== null && palettes[request.palette] !== undefined ? request.palette : ALL_WORLDS;
  backdrop.replaceChildren(windowCard(open));
  backdrop.hidden = false;
  showWorld(open);
  parts.world.focus();
}

function windowCard({ parts, request, close }: OpenWindow): HTMLElement {
  const words = text.materialPicker;
  const title = makeElement("h2", words.title(request.slot));
  title.id = "material-dialog-title";
  const closeButton = makeElement("button", "", "icon-button");
  closeButton.title = words.close;
  closeButton.append(icon("close", 17));
  closeButton.addEventListener("click", () => close(null));
  const header = makeElement("header");
  header.append(title, closeButton);

  const world = makeElement("label", "", "shown-as material-world");
  world.append(words.world, parts.world);
  const body = makeElement("div", "", "material-body");
  body.append(parts.grid, parts.facts);
  const cancel = makeElement("button", words.cancel);
  cancel.addEventListener("click", () => close(null));
  const buttons = makeElement("div", "", "dialog-buttons");
  buttons.append(cancel, parts.apply, parts.choose);

  const card = makeElement("div", "", "card dialog material-dialog");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-labelledby", title.id);
  card.append(header, world, body, parts.warning, buttons);
  return card;
}

/** The menu of the worlds: all of them, those that the mod uses already, then the others. */
function worldMenu(palettes: readonly string[], scenePalettes: readonly string[]): HTMLSelectElement {
  const words = text.materialPicker;
  const menu = makeElement("select");
  menu.append(makeOption(ALL_WORLDS, words.all));
  const groups = [
    [words.thisMap, palettes.filter((name) => scenePalettes.includes(name))],
    [words.otherWorlds, palettes.filter((name) => !scenePalettes.includes(name))],
  ] as const;
  for (const [label, names] of groups) {
    if (names.length > 0) {
      const group = makeElement("optgroup");
      group.label = label;
      group.append(...names.map((name) => makeOption(name, name)));
      menu.append(group);
    }
  }
  return menu;
}

/**
 * Shows the materials of the world chosen. The material that the element has now is selected when it is one of them.
 */
function showWorld(open: OpenWindow): void {
  const { parts, request, palettes, source } = open;
  const shownPalette = parts.world.value === ALL_WORLDS ? null : parts.world.value;
  const entries = materialEntries(palettes, shownPalette);
  const choiceOf = ({ material, slot }: MaterialEntry): MaterialChoice | null =>
    slot === null || shownPalette === null ? choiceOfMaterial(open.slots, material, request) : { palette: shownPalette, slot };
  fillGrid(parts.grid, source, entriesByType(entries, typeOfSlot(request.slot)), {
    select: (entry) => {
      const choice = choiceOf(entry);
      if (choice !== null) {
        select(open, { entry, choice });
      }
    },
    choose: (entry) => {
      const choice = choiceOf(entry);
      if (choice !== null) {
        open.close(choice);
      }
    },
  });
  const current = currentEntry(palettes, entries, shownPalette, request);
  const choice = current === undefined ? null : choiceOf(current);
  select(open, current === undefined || choice === null ? null : { entry: current, choice });
  parts.grid.querySelector(".material-cell.selected")?.scrollIntoView({ block: "center" });
}

function select(open: OpenWindow, selected: Selected | null): void {
  const { parts, request } = open;
  open.selected = selected;
  parts.choose.disabled = selected === null;
  parts.apply.disabled = selected === null;
  markSelected(parts.grid, selected?.entry ?? null);
  if (selected === null) {
    parts.warning.textContent = "";
    parts.facts.replaceChildren(mutedText(text.materialPicker.nothingSelected));
    return;
  }
  // The window only warns. The patcher refuses a mod that has too many palettes.
  const count = request.paletteCountWith(selected.choice.palette);
  parts.warning.textContent = count > PALETTE_LIMIT ? text.materialPicker.tooManyPalettes(count, PALETTE_LIMIT) : "";
  void showFacts(open, selected);
}

/** The large picture of the selected material and its facts, then all the palettes that hold it. */
async function showFacts(open: OpenWindow, selected: Selected): Promise<void> {
  const { source, parts, slots } = open;
  const { material } = selected.entry;
  const name = makeElement("h3", material);
  name.append(edibleMark(source, material, true));
  const picture = makeElement("span", "", "material-sheet-picture");
  showPicture(source, picture, material, LARGE_PICTURE_SIZE);
  const facts = materialFacts(source, material, selected.choice);
  parts.facts.replaceChildren(name, picture, facts.element);
  await facts.ready;
  if (open.selected !== selected) {
    return;
  }
  const palettes = [...(slots.get(material)?.keys() ?? [])];
  parts.facts.append(makeElement("h4", text.materialPicker.inPalettes(palettes.length)), makeElement("p", palettes.join(", "), "muted material-palettes"));
}
