/**
 * The material window of Create: opened from a material row of a voxel
 * piece's Properties, over the view. At the top, the world (a palette of the game, or all of them); on the left, the
 * materials as small pictures of their texture, by type; on the right, the sheet of the one selected (its texture, its
 * type, what its type's settings make of it); at the bottom, Cancel and Choose.
 *
 * A material of another palette changes the piece's palette: the piece's other slots
 * then take the same slot of that palette. Past PALETTE_LIMIT palettes in the scene, the window only warns;
 * the patcher refuses such a mod.
 */

import type { DecodedTexture } from "../viewer/sceneData.ts";
import { describeMaterial, materialColour, materialOfSlot, paletteSlots, type NamedColour, type Rgb } from "../viewer/materialDescription.ts";

export { materialOfSlot, paletteSlots } from "../viewer/materialDescription.ts";
import { PALETTE_LIMIT, type VoxelMaterialLook, type VoxelMaterialPresets, type VoxelMaterialSheet } from "../../core/voxel/voxelMaterialTypes.ts";
import { icon } from "../../ui/icons.ts";
import { text } from "./strings.ts";

/** What the window reads from the game (through the viewer's API). */
export interface MaterialPickerSource {
  /** Every palette of the game, by its game name. */
  palettes(): Promise<VoxelMaterialPresets>;
  sheet(material: string): Promise<VoxelMaterialSheet>;
  /** The materials DK eats when he breaks them (`VoxelMaterialSheet.edible`). */
  edible(): Promise<readonly string[]>;
  look(material: string): Promise<VoxelMaterialLook>;
  texture(name: string): Promise<DecodedTexture | null>;
}

/** What the window is opened for: one slot of a piece. */
export interface MaterialPickerRequest {
  /** The piece's slot being given a material ("Rock_Type_00"). */
  readonly slot: string;
  /** The slot it takes its material from now (itself, or the one chosen before). */
  readonly chosenSlot: string;
  /** The palette in effect for the piece (a game name), or null when the game's files give none. */
  readonly palette: string | null;
  /** The palettes the mod's scene names already (shown first). */
  readonly scenePalettes: readonly string[];
  /** How many palettes the mod's scene would hold if the piece took `palette`. */
  readonly paletteCountWith: (palette: string) => number;
  /** Puts a choice on the piece while the window stays open (Apply); Cancel then puts back what it had. */
  readonly apply: (choice: MaterialChoice) => void;
}

/** What was chosen: the slot of `palette` the piece's slot takes its material from. */
export interface MaterialChoice {
  readonly slot: string;
  readonly palette: string;
}

const ALL = "";
const THUMBNAIL_SIZE = 56;
const SHEET_PICTURE_SIZE = 128;

interface Entry {
  readonly material: string;
  readonly type: string;
  /** In one palette: its slot there; in "All": null. */
  readonly slot: string | null;
}

function typeOfSlot(slot: string): string {
  return /^(.+)_Type_\d+$/.exec(slot)?.[1] ?? slot;
}

/** Small pictures of the materials, made once each (their texture, tinted as the game tints it). */
const pictures = new Map<string, Promise<HTMLCanvasElement | null>>();
/** At most a few textures read at once (a texture is large; the window may show hundreds). */
const PICTURE_READS = 4;
let picturesReading = 0;
const pictureQueue: (() => void)[] = [];

function takeTurn(): Promise<void> {
  if (picturesReading < PICTURE_READS) {
    picturesReading += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => pictureQueue.push(resolve));
}

function endTurn(): void {
  const next = pictureQueue.shift();
  if (next === undefined) {
    picturesReading -= 1;
  } else {
    next();
  }
}

/** A material's picture at `size` pixels (its texture sampled, times its tint; its average colour without texture). */
function pictureOf(source: MaterialPickerSource, material: string, size: number): Promise<HTMLCanvasElement | null> {
  const key = `${material}|${size}`;
  let made = pictures.get(key);
  if (made === undefined) {
    made = (async () => {
      await takeTurn();
      try {
        const look = await source.look(material);
        const texture = look.texture === null ? null : await source.texture(look.texture);
        const tint = look.tint ?? [1, 1, 1];
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext("2d");
        if (context === null) {
          return null;
        }
        if (texture === null) {
          const average = look.average;
          if (average === null) {
            return null;
          }
          context.fillStyle = `rgb(${average.map((value, index) => Math.round(value * (tint[index] ?? 1) * 255)).join(",")})`;
          context.fillRect(0, 0, size, size);
          return canvas;
        }
        const image = context.createImageData(size, size);
        for (let y = 0; y < size; y += 1) {
          for (let x = 0; x < size; x += 1) {
            const from = (Math.floor((y * texture.height) / size) * texture.width + Math.floor((x * texture.width) / size)) * 4;
            const to = (y * size + x) * 4;
            for (let channel = 0; channel < 3; channel += 1) {
              image.data[to + channel] = Math.round((texture.rgba[from + channel] ?? 0) * (tint[channel] ?? 1));
            }
            image.data[to + 3] = 255;
          }
        }
        context.putImageData(image, 0, 0);
        return canvas;
      } catch {
        return null;
      } finally {
        endTurn();
      }
    })();
    pictures.set(key, made);
  }
  return made;
}

/** A copy of a material's picture in `holder` once made (an empty square until then, or without one). */
function showPicture(source: MaterialPickerSource, holder: HTMLElement, material: string, size: number): void {
  void pictureOf(source, material, size).then((picture) => {
    if (picture === null) {
      return;
    }
    const copy = document.createElement("canvas");
    copy.width = size;
    copy.height = size;
    copy.getContext("2d")?.drawImage(picture, 0, 0);
    holder.replaceChildren(copy);
  });
}

/** The edible materials, read once per source. */
const edibleRead = new WeakMap<MaterialPickerSource, Promise<ReadonlySet<string>>>();

function edibleOf(source: MaterialPickerSource): Promise<ReadonlySet<string>> {
  let read = edibleRead.get(source);
  if (read === undefined) {
    read = source.edible().then((materials) => new Set(materials), () => new Set<string>());
    edibleRead.set(source, read);
  }
  return read;
}

/**
 * The "Edible" tag after a material's name (in the window, Properties and Import), hidden until the
 * game says DK eats it; always hidden for no material. With `sayNo` (Properties, Import, the window's sheet: the user
 * wants to see it either way), a material DK does not eat shows "Not edible".
 */
export function edibleMark(source: MaterialPickerSource, material: string | null, sayNo = false): HTMLElement {
  const mark = document.createElement("span");
  mark.className = "edible-mark";
  mark.hidden = true;
  if (material !== null) {
    void edibleOf(source).then((edible) => {
      const eaten = edible.has(material);
      mark.textContent = eaten ? text.materialPicker.edible : text.materialPicker.notEdible;
      mark.title = eaten ? text.materialPicker.edibleHelp : text.materialPicker.notEdibleHelp;
      mark.classList.toggle("no", !eaten);
      mark.hidden = !eaten && !sayNo;
    });
  }
  return mark;
}

/** A material's colour as seen (editor/viewer/materialDescription.ts `materialColour`), measured once each. */
const colours = new Map<string, Promise<Rgb | null>>();

function colourOfMaterial(source: MaterialPickerSource, material: string): Promise<Rgb | null> {
  let made = colours.get(material);
  if (made === undefined) {
    made = source.look(material).then(
      async (look) => materialColour(look, look.texture === null ? null : await source.texture(look.texture)),
      () => null,
    );
    colours.set(material, made);
  }
  return made;
}

/**
 * A material's sheet as the window shows it, in a new element filled once the game is read (`ready`): its colour, what
 * shows when it is dug, how it breaks, what DK can do on it, what it is made of, what hurts
 * (the words are the AI's too, editor/viewer/materialDescription.ts), then its type, texture, tint
 * and slot. These facts show wherever a material is used (the window, Properties, Import). `slot`:
 * the slot and palette it is taken from, when known.
 */
export function materialFacts(
  source: MaterialPickerSource,
  material: string,
  slot: { readonly slot: string; readonly palette: string } | null,
): HTMLElement & { ready: Promise<void> } {
  const words = text.materialPicker;
  const holder = Object.assign(document.createElement("div"), { ready: Promise.resolve() });
  holder.className = "material-facts";
  holder.ready = Promise.all([source.look(material), source.sheet(material), colourOfMaterial(source, material)]).then(
    async ([look, read, colour]) => {
      const inner = read.innerMaterial === null ? null : await colourOfMaterial(source, read.innerMaterial);
      const described = describeMaterial(read, colour, inner);
      const list = (): HTMLDListElement => document.createElement("dl");
      const add = (lines: HTMLDListElement, term: string, value: string | Node[]): void => {
        const dt = document.createElement("dt");
        dt.textContent = term;
        const dd = document.createElement("dd");
        dd.append(...(typeof value === "string" ? [value] : value));
        lines.append(dt, dd);
      };
      const swatch = (named: NamedColour, after: string): Node[] => {
        const square = document.createElement("span");
        square.className = "material-swatch";
        square.style.background = `rgb(${named.rgb.map((value) => Math.round(Math.min(1, Math.max(0, value)) * 255)).join(",")})`;
        return [square, document.createTextNode(after)];
      };
      const facts = list();
      if (described.colour !== null) {
        add(facts, words.colour, swatch(described.colour, described.colour.name));
      }
      const dug = described.whenDug;
      add(facts, words.whenDug, typeof dug === "string" ? dug : dug.colour === null ? dug.material : swatch(dug.colour, `${dug.colour.name} (${dug.material})`));
      const sentence = (lines: readonly string[]): string => lines.join(". ");
      add(facts, words.breaking, sentence(described.breaking));
      if (described.dk.length > 0) {
        add(facts, words.dk, sentence(described.dk));
      }
      if (described.feel.length > 0) {
        add(facts, words.feel, sentence(described.feel));
      }
      add(facts, words.danger, described.danger.length === 0 ? words.noDanger : sentence(described.danger));
      if (described.other.length > 0) {
        add(facts, words.other, sentence(described.other));
      }
      const more = list();
      add(more, words.type, read.type ?? words.none);
      add(more, words.texture, look.texture ?? words.none);
      if (look.tint !== null) {
        add(more, words.tint, look.tint.map((value) => value.toFixed(2)).join(", "));
      }
      if (slot !== null) {
        add(more, words.slot, words.slotIn(slot.slot, slot.palette));
      }
      const moreTitle = document.createElement("h4");
      moreTitle.textContent = words.more;
      holder.replaceChildren(facts, moreTitle, more);
    },
    () => undefined,
  );
  return holder;
}

/** A small picture of a material in a new square element (for a Properties row). */
export function materialPicture(source: MaterialPickerSource, material: string | null, className: string): HTMLElement {
  const holder = document.createElement("span");
  holder.className = className;
  if (material !== null) {
    showPicture(source, holder, material, THUMBNAIL_SIZE);
  }
  return holder;
}

/**
 * Builds the window in its element (index.html) and returns the function that opens it: it resolves with the choice, or
 * null when the window is closed without one (Cancel, its ×, Escape, a click beside it: what Apply tried is then
 * undone by the caller).
 */
export function setUpMaterialPicker(backdrop: HTMLElement, source: MaterialPickerSource): (request: MaterialPickerRequest) => Promise<MaterialChoice | null> {
  const words = text.materialPicker;
  let finish: ((choice: MaterialChoice | null) => void) | null = null;
  const close = (choice: MaterialChoice | null): void => {
    backdrop.hidden = true;
    const done = finish;
    finish = null;
    done?.(choice);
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
    const card = document.createElement("div");
    card.className = "card dialog material-dialog";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    const header = document.createElement("header");
    const title = document.createElement("h2");
    title.id = "material-dialog-title";
    title.textContent = words.title(request.slot);
    card.setAttribute("aria-labelledby", title.id);
    const closeButton = document.createElement("button");
    closeButton.className = "icon-button";
    closeButton.title = words.close;
    closeButton.append(icon("close", 17));
    closeButton.addEventListener("click", () => close(null));
    header.append(title, closeButton);

    // The world: all the palettes, or one (those of the mod's scene first).
    const worldLabel = document.createElement("label");
    worldLabel.className = "shown-as material-world";
    worldLabel.append(words.world);
    const world = document.createElement("select");
    const allOption = document.createElement("option");
    allOption.value = ALL;
    allOption.textContent = words.all;
    world.append(allOption);
    const names = Object.keys(palettes).sort((a, b) => a.localeCompare(b));
    const inScene = names.filter((name) => request.scenePalettes.includes(name));
    const others = names.filter((name) => !request.scenePalettes.includes(name));
    for (const [label, group] of [
      [words.thisMap, inScene],
      [words.otherWorlds, others],
    ] as const) {
      if (group.length === 0) {
        continue;
      }
      const optgroup = document.createElement("optgroup");
      optgroup.label = label;
      for (const name of group) {
        const option = document.createElement("option");
        option.value = name;
        option.textContent = name;
        optgroup.append(option);
      }
      world.append(optgroup);
    }
    worldLabel.append(world);

    const body = document.createElement("div");
    body.className = "material-body";
    const grid = document.createElement("div");
    grid.className = "material-grid";
    const sheet = document.createElement("div");
    sheet.className = "material-sheet";
    body.append(grid, sheet);

    const warning = document.createElement("p");
    warning.className = "material-warning";
    const buttons = document.createElement("div");
    buttons.className = "dialog-buttons";
    const cancel = document.createElement("button");
    cancel.textContent = words.cancel;
    cancel.addEventListener("click", () => close(null));
    const apply = document.createElement("button");
    apply.textContent = words.apply;
    apply.title = words.applyHelp;
    const choose = document.createElement("button");
    choose.className = "primary";
    choose.textContent = words.choose;
    buttons.append(cancel, apply, choose);
    card.append(header, worldLabel, body, warning, buttons);

    /** The palettes each material is in, and its first slot in each. */
    const slotsByMaterial = new Map<string, Map<string, string>>();
    for (const name of names) {
      for (const { slot, material } of paletteSlots(palettes, name)) {
        const holding = slotsByMaterial.get(material) ?? new Map<string, string>();
        if (!holding.has(name)) {
          holding.set(name, slot);
        }
        slotsByMaterial.set(material, holding);
      }
    }
    /** Where a material of "All" is taken from: the palette in effect, one of the scene's, or the first that has it. */
    const placeOf = (material: string): MaterialChoice | null => {
      const holding = slotsByMaterial.get(material);
      if (holding === undefined) {
        return null;
      }
      const palette =
        (request.palette !== null && holding.has(request.palette) ? request.palette : undefined) ??
        request.scenePalettes.find((name) => holding.has(name)) ??
        [...holding.keys()][0];
      const slot = palette === undefined ? undefined : holding.get(palette);
      return palette === undefined || slot === undefined ? null : { palette, slot };
    };

    let selected: { entry: Entry; choice: MaterialChoice } | null = null;
    const ownType = typeOfSlot(request.slot);

    const showSelection = (): void => {
      choose.disabled = selected === null;
      apply.disabled = selected === null;
      for (const cell of grid.querySelectorAll<HTMLElement>(".material-cell")) {
        cell.classList.toggle("selected", selected !== null && cell.dataset["key"] === keyOf(selected.entry));
      }
      if (selected === null) {
        sheet.replaceChildren(paragraph(words.nothingSelected, "muted"));
        warning.textContent = "";
        return;
      }
      const count = request.paletteCountWith(selected.choice.palette);
      warning.textContent = count > PALETTE_LIMIT ? words.tooManyPalettes(count, PALETTE_LIMIT) : "";
      void showSheet(selected.entry, selected.choice);
    };

    const showSheet = async (entry: Entry, choice: MaterialChoice): Promise<void> => {
      const name = document.createElement("h3");
      name.textContent = entry.material;
      name.append(edibleMark(source, entry.material, true));
      const picture = document.createElement("span");
      picture.className = "material-sheet-picture";
      showPicture(source, picture, entry.material, SHEET_PICTURE_SIZE);
      const facts = materialFacts(source, entry.material, choice);
      sheet.replaceChildren(name, picture, facts);
      await facts.ready;
      if (selected?.entry !== entry) {
        return;
      }
      const inPalettes = [...(slotsByMaterial.get(entry.material)?.keys() ?? [])];
      const palettesTitle = document.createElement("h4");
      palettesTitle.textContent = words.inPalettes(inPalettes.length);
      sheet.append(palettesTitle, paragraph(inPalettes.join(", "), "muted material-palettes"));
    };

    const keyOf = (entry: Entry): string => `${entry.material}|${entry.slot ?? ""}`;

    const showWorld = (): void => {
      const chosenWorld = world.value;
      let entries: Entry[];
      if (chosenWorld === ALL) {
        const seen = new Map<string, Entry>();
        for (const name of names) {
          for (const { type, material } of paletteSlots(palettes, name)) {
            if (!seen.has(material)) {
              seen.set(material, { material, type, slot: null });
            }
          }
        }
        entries = [...seen.values()];
      } else {
        entries = paletteSlots(palettes, chosenWorld).map(({ slot, type, material }) => ({ material, type, slot }));
      }
      const byType = new Map<string, Entry[]>();
      for (const entry of entries) {
        byType.set(entry.type, [...(byType.get(entry.type) ?? []), entry]);
      }
      // The slot's own type first, then the others by name.
      const types = [...byType.keys()].sort((a, b) => (a === ownType ? -1 : b === ownType ? 1 : a.localeCompare(b)));
      const observer = new IntersectionObserver(
        (seen) => {
          for (const { isIntersecting, target } of seen) {
            const holder = target as HTMLElement;
            const material = holder.dataset["material"];
            if (isIntersecting && material !== undefined) {
              observer.unobserve(holder);
              showPicture(source, holder, material, THUMBNAIL_SIZE);
            }
          }
        },
        { root: grid },
      );
      const children: HTMLElement[] = [];
      for (const type of types) {
        const heading = document.createElement("h4");
        heading.textContent = type;
        const cells = document.createElement("div");
        cells.className = "material-cells";
        for (const entry of [...(byType.get(type) ?? [])].sort((a, b) => entryOrder(a, b))) {
          const cell = document.createElement("button");
          cell.className = "material-cell";
          cell.dataset["key"] = keyOf(entry);
          cell.title = entry.slot === null ? entry.material : `${entry.material} · ${entry.slot}`;
          const holder = document.createElement("span");
          holder.className = "material-thumbnail";
          holder.dataset["material"] = entry.material;
          observer.observe(holder);
          const label = document.createElement("span");
          label.className = "material-name";
          label.textContent = entry.material;
          cell.append(holder, label, edibleMark(source, entry.material));
          const select = (): boolean => {
            const choice = entry.slot === null ? placeOf(entry.material) : { palette: chosenWorld, slot: entry.slot };
            if (choice === null) {
              return false;
            }
            selected = { entry, choice };
            showSelection();
            return true;
          };
          cell.addEventListener("click", () => void select());
          cell.addEventListener("dblclick", () => {
            if (select() && selected !== null) {
              close(selected.choice);
            }
          });
          cells.append(cell);
        }
        children.push(heading, cells);
      }
      grid.replaceChildren(...children);
      // What the piece has now stays selected when it is in this world.
      const current = request.palette === null ? null : materialOfSlot(palettes, request.palette, request.chosenSlot);
      const now = entries.find((entry) =>
        chosenWorld === ALL ? entry.material === current : entry.slot === request.chosenSlot && chosenWorld === request.palette,
      );
      selected = null;
      if (now !== undefined) {
        const choice = now.slot === null ? placeOf(now.material) : { palette: chosenWorld, slot: now.slot };
        selected = choice === null ? null : { entry: now, choice };
      }
      showSelection();
      grid.querySelector(".material-cell.selected")?.scrollIntoView({ block: "center" });
    };

    world.addEventListener("change", showWorld);
    choose.addEventListener("click", () => {
      if (selected !== null) {
        close(selected.choice);
      }
    });
    apply.addEventListener("click", () => {
      if (selected !== null) {
        request.apply(selected.choice);
      }
    });
    world.value = request.palette !== null && names.includes(request.palette) ? request.palette : ALL;
    backdrop.replaceChildren(card);
    backdrop.hidden = false;
    showWorld();
    world.focus();
    return new Promise((resolve) => {
      finish = resolve;
    });
  };
}

/** In one palette: by slot; in "All": by name. */
function entryOrder(a: Entry, b: Entry): number {
  return a.slot !== null && b.slot !== null ? a.slot.localeCompare(b.slot) : a.material.localeCompare(b.material);
}

function paragraph(content: string, className: string): HTMLParagraphElement {
  const element = document.createElement("p");
  element.className = className;
  element.textContent = content;
  return element;
}
