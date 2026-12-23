/**
 * The asset catalogue's panel (editor/viewer/assetCatalogue.ts): the "+" button of the tool bar unrolls it beside the
 * bar, about a third of the view wide. Each captured asset shows as a card: its picture (editor/renderer/assetPictures.ts),
 * which turns around the asset while the mouse is over it, its name, its pack, where it comes from and how many
 * elements it depends on. The × that shows over a card while the mouse is on it removes the asset, once the question
 * that then covers the card is answered "Remove" (nothing is removed by a single click). A small red dot in the card's
 * lower right corner marks an asset used in the Create environment (none yet: that environment does not exist).
 *
 * The user's own builds (editor/viewer/myBuilds.ts: groups added from Create) are cards of the same look, in the "My
 * builds" category, always there after "Essentials".
 */

import {
  CATEGORY_NAME_MAX,
  categoryName,
  withAssetFiled,
  withCategory,
  withCategoryRenamed,
  type AssetCatalogue,
  type AssetPicture,
  type CatalogueAsset,
} from "../viewer/assetCatalogue.ts";
import {
  WORLD_RESET_KEY,
  CUSTOM_RAIN_KEY,
  WATER_KEY,
  FLOOR_BOX_KEYS,
  INTRO_CAMERA_KEY,
  RETURN_CAMERA_KEY,
  RECYCLE_VOXEL_KEY,
  RETURN_CANNON_KEY,
  TUNNEL_OUT_KEY,
  voxelSolidCardKey,
} from "../viewer/modDocument.ts";
import { SCRIPT_KEY } from "../viewer/scriptBlock.ts";
import { REGION_KEY } from "../viewer/regionBlock.ts";
import { DEATH_ZONE_KEY, SURVIVE_ZONE_KEY } from "../viewer/dangerZone.ts";
import { TRIGGER_AREA_KEY } from "../viewer/triggerArea.ts";
import { BARREL_KEY } from "../viewer/barrelBlock.ts";
import { CAMERA_KEY } from "../viewer/cameraBlock.ts";
import { SOLID_EFFECTS } from "../../core/voxel/solids.ts";
import { BUILT_IN_CARDS, cardName, isBuildCard, SOLID_CARDS, type BuiltInCard } from "../viewer/assetPlacing.ts";
import { isBakedBuild, type Build } from "../viewer/myBuilds.ts";
import { icon, type IconName } from "../../ui/icons.ts";
import { text } from "./strings.ts";

/** Time between two views of the turning picture (milliseconds). */
const TURN_STEP_MILLISECONDS = 110;

function makeElement<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, content = ""): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  made.className = className;
  made.textContent = content;
  return made;
}

/** Shows view `frame` of a picture made of `frames` views side by side. */
/** An asset's name: its element's, or for a group its first element's and how many elements it holds. */
export function assetName(asset: CatalogueAsset): string {
  return cardName(asset);
}

function showFrame(picture: HTMLElement, frame: number, frames: number): void {
  picture.style.backgroundPositionX = frames > 1 ? `${(frame / (frames - 1)) * 100}%` : "0%";
}

/** The × of a card: it covers the card with a question; only its "Remove" removes the asset. */
function removeButton(card: HTMLElement, used: boolean, remove: () => void): HTMLButtonElement {
  // A drawn cross (not the "×" sign, which sits off centre in the font).
  const button = makeElement("button", "asset-remove");
  button.append(icon("close", 14));
  button.title = text.removeAsset;
  button.addEventListener("click", () => {
    const question = makeElement("div", "asset-confirm");
    const yes = makeElement("button", "danger", text.remove);
    const no = makeElement("button", "asset-confirm-cancel", text.cancel);
    yes.addEventListener("click", remove);
    no.addEventListener("click", () => question.remove());
    question.append(makeElement("p", "", used ? text.confirmRemoveUsedAsset : text.confirmRemoveAsset), yes, no);
    card.append(question);
    no.focus();
  });
  return button;
}

/** What the editor makes itself, always in the catalogue (its "Essentials" category): not captured from a map. */
export interface BuiltInAsset extends BuiltInCard {
  readonly detail: string;
  readonly iconName: IconName;
  /** The line under its name (absent: "Built in"); the mod's imported models say "Imported". */
  readonly origin?: string;
}

/** What a card places in Create: a captured asset, one of the user's builds or a built-in one. */
export type Placeable = CatalogueAsset | Build | BuiltInAsset;

/** Each built-in card's line and icon, by its key (the cards and their order: editor/viewer/assetPlacing.ts). */
const BUILT_IN_LOOKS: Readonly<Record<string, Pick<BuiltInAsset, "detail" | "iconName">>> = {
  [TUNNEL_OUT_KEY]: { detail: text.builtIns.tunnelOut, iconName: "tunnelOut" },
  [RECYCLE_VOXEL_KEY]: { detail: text.builtIns.recycleVoxel, iconName: "recycleVoxel" },
  [CUSTOM_RAIN_KEY]: { detail: text.builtIns.customRain, iconName: "rain" },
  [WATER_KEY]: { detail: text.builtIns.water, iconName: "wet" },
  [SCRIPT_KEY]: { detail: text.builtIns.script, iconName: "action" },
  [REGION_KEY]: { detail: text.builtIns.region, iconName: "region" },
  [TRIGGER_AREA_KEY]: { detail: text.builtIns.triggerArea, iconName: "area" },
  [DEATH_ZONE_KEY]: { detail: text.builtIns.deathZone, iconName: "area" },
  [SURVIVE_ZONE_KEY]: { detail: text.builtIns.surviveZone, iconName: "area" },
  [RETURN_CANNON_KEY]: { detail: text.builtIns.returnCannon, iconName: "export" },
  [BARREL_KEY]: { detail: text.builtIns.barrel, iconName: "barrel" },
  [CAMERA_KEY]: { detail: text.builtIns.camera, iconName: "camera" },
  [WORLD_RESET_KEY]: { detail: text.builtIns.worldReset, iconName: "sky" },
  [FLOOR_BOX_KEYS.floorArea]: { detail: text.builtIns.floorArea, iconName: "sublayers" },
  [FLOOR_BOX_KEYS.mapBorder]: { detail: text.builtIns.mapBorder, iconName: "area" },
  [FLOOR_BOX_KEYS.landing]: { detail: text.builtIns.landing, iconName: "boxes" },
  [INTRO_CAMERA_KEY]: { detail: text.builtIns.introCamera, iconName: "camera" },
  [RETURN_CAMERA_KEY]: { detail: text.builtIns.returnCamera, iconName: "camera" },
  ...Object.fromEntries(
    SOLID_EFFECTS.map((effect) => [voxelSolidCardKey(effect), { detail: text.builtIns.solid[effect], iconName: effect === "write" ? "add" : effect === "erase" ? "trash" : "dig" }]),
  ),
};

function withLook(card: BuiltInCard): BuiltInAsset {
  const look = BUILT_IN_LOOKS[card.key];
  if (look === undefined) {
    throw new Error(`The built-in card ${card.key} has no line nor icon.`);
  }
  return { ...card, ...look };
}

export const BUILT_IN_ASSETS: readonly BuiltInAsset[] = BUILT_IN_CARDS.map(withLook);

/**
 * The Write / Erase / Dig blocks, one per effect, the form chosen in the Properties: placed with
 * the tool bar's W, E and D tools, not from the catalogue.
 */
export const SOLID_TOOL_ASSETS: readonly BuiltInAsset[] = SOLID_CARDS.map(withLook);

export function isBuiltIn(item: Placeable): item is BuiltInAsset {
  return "builtIn" in item;
}

/** The name a placeable shows (on its card, in the list, in the status bar). */
export function placeableName(item: Placeable): string {
  return isBuiltIn(item) || isBuildCard(item) ? item.name : assetName(item);
}

/** What a catalogue card carries when dragged (in Create): the asset's key. */
export const ASSET_DRAG_TYPE = "application/x-bnz-asset";

/** In Create, a card is picked by a click and dragged into the view (both place copies). */
function makePickable(card: HTMLElement, item: Placeable, pick: ((item: Placeable) => void) | null, armed: boolean): void {
  if (pick === null) {
    return;
  }
  card.classList.add("pickable");
  card.classList.toggle("armed", armed);
  card.draggable = true;
  card.addEventListener("dragstart", (event) => {
    event.dataTransfer?.setData(ASSET_DRAG_TYPE, item.key);
    if (event.dataTransfer !== null) {
      event.dataTransfer.effectAllowed = "copy";
    }
    card.classList.add("dragged");
  });
  card.addEventListener("dragend", () => card.classList.remove("dragged"));
  card.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest(".asset-remove, .asset-confirm") === null) {
      pick(item);
    }
  });
}

/** A built-in asset's card: its icon for picture, its name, "Built in" and what it does; never removed. */
function builtInCard(item: BuiltInAsset, used: boolean, pick: ((item: Placeable) => void) | null, armed: boolean): HTMLElement {
  const card = makeElement("div", "asset-card");
  card.dataset["builtIn"] = item.key;
  const picture = makeElement("div", "asset-picture empty");
  picture.append(icon(item.iconName, 28));
  card.append(
    picture,
    makeElement("div", "asset-name", item.name),
    makeElement("div", "asset-unit", item.origin ?? text.builtIns.madeHere),
    makeElement("div", "asset-from", item.detail),
  );
  makePickable(card, item, pick, armed);
  if (used) {
    const dot = makeElement("span", "asset-used");
    dot.title = text.assetUsed;
    card.append(dot);
  }
  return card;
}

/** A card's picture, which turns while the mouse is over the card (`iconName` in its place when there is none). */
function turningPicture(card: HTMLElement, shown: AssetPicture | null, iconName: IconName): HTMLElement {
  const picture = makeElement("div", "asset-picture");
  if (shown === null) {
    picture.classList.add("empty");
    picture.append(icon(iconName, 28));
    return picture;
  }
  const { image, frames } = shown;
  picture.style.backgroundImage = `url("${image}")`;
  picture.style.backgroundSize = `${frames * 100}% 100%`;
  showFrame(picture, 0, frames);
  let timer: number | undefined;
  card.addEventListener("mouseenter", () => {
    let frame = 0;
    window.clearInterval(timer);
    timer = window.setInterval(() => {
      frame = (frame + 1) % frames;
      showFrame(picture, frame, frames);
    }, TURN_STEP_MILLISECONDS);
  });
  card.addEventListener("mouseleave", () => {
    window.clearInterval(timer);
    showFrame(picture, 0, frames);
  });
  return picture;
}

/** A build's card: its picture, its name, and what it is (one piece baked together, or a group). */
function buildCard(build: Build, remove: (key: string) => void, pick: ((item: Placeable) => void) | null, armed: boolean): HTMLElement {
  const card = makeElement("div", "asset-card");
  card.dataset["build"] = build.key;
  card.title = build.name;
  const count = build.placements.length;
  card.append(
    turningPicture(card, build.picture, "group"),
    makeElement("div", "asset-name", build.name),
    makeElement("div", "asset-unit", isBakedBuild(build) ? text.myBuilds.baked(count) : text.myBuilds.group(count)),
    // The copies already placed are the mod's own: never touched.
    removeButton(card, false, () => remove(build.key)),
  );
  makePickable(card, build, pick, armed);
  return card;
}

function assetCard(asset: CatalogueAsset, used: boolean, remove: (key: string) => void, pick: ((item: Placeable) => void) | null, armed: boolean): HTMLElement {
  const card = makeElement("div", "asset-card");
  const needs =
    asset.resources === null
      ? ""
      : text.assetNeeds(
          asset.linkedTargets.length,
          asset.resources.cameraTickets.reduce((sum, entry) => sum + entry.count, 0),
          asset.resources.preloadPaths.length,
          asset.resources.texts.length,
          asset.resources.bananaRows.length,
        );
  card.title = [text.assetDetails(asset.element.id, asset.element.className, asset.element.unitName), asset.withDependencies ? "" : text.capturedAlone, needs]
    .filter((line) => line !== "")
    .join(" · ");
  card.append(
    turningPicture(card, asset.picture, "object"),
    makeElement("div", "asset-name", assetName(asset)),
    makeElement("div", "asset-unit", asset.element.unitName),
    makeElement("div", "asset-from", text.assetFrom(asset.stage, asset.scenario)),
    makeElement("div", "asset-dependencies", text.assetDependencies(asset.dependencies.length)),
    removeButton(card, used, () => remove(asset.key)),
  );
  // In Create, a click on the card (not on its × or its question) takes it to place copies of it; dragged into the view,
  // it places one where it is dropped.
  makePickable(card, asset, pick, armed);
  if (used) {
    const dot = makeElement("span", "asset-used");
    dot.title = text.assetUsed;
    card.append(dot);
  }
  return card;
}

/** A game NPC's card: an asset's, without what the user does with the assets captured (no ×, no right-click menu). */
function gameNpcCard(asset: CatalogueAsset, used: boolean, pick: ((item: Placeable) => void) | null, armed: boolean): HTMLElement {
  const card = assetCard(asset, used, () => undefined, pick, armed);
  card.querySelector(".asset-remove")?.remove();
  const last = card.querySelector(".asset-dependencies");
  if (last !== null) {
    last.textContent = text.gameNpcs.card;
  }
  return card;
}

/** A line of a menu (the design charter's `.menu-item`). */
function menuLine(label: string, iconName: "add" | "folder" | "newFile" | null, trailing: "chevronRight" | null = null): HTMLButtonElement {
  const line = makeElement("button", "menu-item");
  line.setAttribute("role", "menuitem");
  if (iconName !== null) {
    line.append(icon(iconName, 15));
  }
  line.append(makeElement("span", "menu-item-label", label));
  if (trailing !== null) {
    const arrow = icon(trailing, 14);
    arrow.classList.add("menu-item-arrow");
    line.append(arrow);
  }
  return line;
}

/**
 * What the name window says and refuses: a new category, or a category renamed (its name first, another's refused), or
 * another name (`placeholder`, `clean`: how a typed name is kept, null when refused; a category's by default).
 */
export interface NameAsk {
  readonly title: string;
  readonly action: string;
  readonly initial: string;
  readonly taken: readonly string[];
  /** Why a taken name is refused (the action's tooltip); a category's by default. */
  readonly takenHelp?: string;
  readonly placeholder?: string;
  readonly maxLength?: number;
  readonly clean?: (typed: string) => string | null;
}

const NEW_CATEGORY: NameAsk = { title: text.categories.newTitle, action: text.categories.create, initial: "", taken: [] };

/**
 * The window that asks a category's name, in the middle of the screen (as Create's New); `done` gets the name. It
 * closes with Cancel, Escape or a click beside it.
 */
export function askName(done: (name: string) => void, ask: NameAsk = NEW_CATEGORY): void {
  const clean = ask.clean ?? categoryName;
  const backdrop = makeElement("div", "dialog-backdrop");
  const card = makeElement("form", "card dialog category-dialog");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  const title = makeElement("h2", "", ask.title);
  const input = makeElement("input", "category-name");
  input.type = "text";
  input.maxLength = ask.maxLength ?? CATEGORY_NAME_MAX;
  input.placeholder = ask.placeholder ?? text.categories.name;
  input.spellcheck = false;
  input.value = ask.initial;
  const buttons = makeElement("div", "dialog-buttons");
  const cancel = makeElement("button", "", text.cancel);
  cancel.type = "button";
  const create = makeElement("button", "primary", ask.action);
  create.type = "submit";
  // A name is needed, and not another category's.
  const refused = (): boolean => {
    const name = clean(input.value);
    return name === null || ask.taken.includes(name);
  };
  create.disabled = refused();
  buttons.append(cancel, create);
  card.append(title, input, buttons);
  backdrop.append(card);
  document.body.append(backdrop);
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.stopPropagation();
      close();
    }
  };
  const close = (): void => {
    backdrop.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  document.addEventListener("keydown", onKey, true);
  input.addEventListener("input", () => {
    create.disabled = refused();
    const name = clean(input.value);
    create.title = name !== null && ask.taken.includes(name) ? (ask.takenHelp ?? text.categories.taken) : "";
  });
  cancel.addEventListener("click", close);
  backdrop.addEventListener("pointerdown", (event) => {
    if (event.target === backdrop) {
      close();
    }
  });
  card.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = clean(input.value);
    if (name !== null && !refused()) {
      close();
      done(name);
    }
  });
  // Typing comes first here: the name is all this window asks (a name to change is selected whole).
  input.focus();
  input.select();
}

export class CataloguePanel {
  private readonly panel: HTMLElement;
  private readonly button: HTMLButtonElement;
  private readonly toggled: () => void;
  private readonly remove: (key: string) => void;
  private readonly change: (catalogue: AssetCatalogue) => void;
  /** The menu of a right click on a card, and its "File under" list beside it. */
  private readonly menu = makeElement("div", "popover context-menu catalogue-menu");
  private readonly submenu = makeElement("div", "popover context-menu catalogue-menu");
  private shown: { catalogue: AssetCatalogue; used: ReadonlySet<string> } | null = null;
  private pick: ((item: Placeable) => void) | null = null;
  private armedKey: string | null = null;
  /** The categories folded shut (null: "Uncategorized"); all open at first. */
  private readonly folded = new Set<string | null>();
  /** The built-in "Essentials" category folded shut (apart: a user's category may have the same name). */
  private builtInsFolded = false;
  /** The risky mode: the tunnels IN and OUT show among the built-ins. */
  private riskyMode = false;
  /** The mod's imported models (the Import environment), a category of their own after the built-ins. */
  private models: readonly BuiltInAsset[] = [];
  private modelsFolded = false;
  /** The user's own builds (the "My builds" category, always there after Essentials). */
  private builds: readonly Build[] = [];
  private buildsFolded = false;
  /** The game's characters (the "NPCs" category, after My builds), and how many it will hold once they are all read. */
  private gameNpcs: readonly CatalogueAsset[] = [];
  private gameNpcCount = 0;
  /** Folded shut at first: it is long, and opening it the first time reads and draws them. */
  private gameNpcsFolded = true;
  private readonly openGameNpcs: () => void;
  private readonly grid: HTMLElement;
  private readonly count: HTMLElement;

  /**
   * Builds the panel in `panel` (from index.html); `button` (the tool bar's "+") opens and closes it, and `toggled` is
   * called after (the view centres itself on the space left); `remove` is called with the key of an asset whose removal
   * was confirmed; `change` with the catalogue after a category was made or an asset filed (to keep it);
   * `openGameNpcs` each time the "NPCs" category is opened (to read them).
   */
  constructor(
    panel: HTMLElement,
    button: HTMLButtonElement,
    toggled: () => void,
    remove: (key: string) => void,
    change: (catalogue: AssetCatalogue) => void,
    openGameNpcs: () => void,
  ) {
    this.remove = remove;
    this.change = change;
    this.openGameNpcs = openGameNpcs;
    for (const menu of [this.menu, this.submenu]) {
      menu.setAttribute("role", "menu");
      menu.hidden = true;
      document.body.append(menu);
    }
    document.addEventListener("pointerdown", (event) => {
      if (event.target instanceof Node && !this.menu.contains(event.target) && !this.submenu.contains(event.target)) {
        this.closeMenu();
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        this.closeMenu();
      }
    });
    this.panel = panel;
    this.button = button;
    this.toggled = toggled;
    const header = makeElement("div", "catalogue-header");
    const title = makeElement("span", "catalogue-title", text.catalogue);
    this.count = makeElement("span", "catalogue-count");
    header.append(title, this.count);
    this.grid = makeElement("div", "catalogue-grid");
    panel.replaceChildren(header, this.grid);
    // Its picture and title belong to the environment (an open book in View, with a "+" in Create): see viewer.ts.
    this.grid.addEventListener("contextmenu", (event) => {
      const card = event.target instanceof Element ? event.target.closest<HTMLElement>(".asset-card") : null;
      const key = card?.dataset["key"];
      if (key !== undefined) {
        event.preventDefault();
        this.openMenu(key, event.clientX, event.clientY);
        return;
      }
      // A category's title (not "Uncategorized", which is no category of the user's): rename it.
      const heading = event.target instanceof Element ? event.target.closest<HTMLElement>(".catalogue-category") : null;
      const category = heading?.dataset["category"];
      if (category !== undefined) {
        event.preventDefault();
        this.openCategoryMenu(category, event.clientX, event.clientY);
      }
    });
    button.addEventListener("click", () => {
      this.setOpen(!this.isOpen);
      this.toggled();
    });
    this.setOpen(false);
  }

  /** The mod's imported models, shown at the next `show` (none: no category). */
  setModels(models: readonly BuiltInAsset[]): void {
    this.models = models;
  }

  /** The user's own builds, shown at the next `show`. */
  setBuilds(builds: readonly Build[]): void {
    this.builds = builds;
  }

  /** The game's characters read so far, and how many there will be; shown at once. */
  setGameNpcs(assets: readonly CatalogueAsset[], count: number): void {
    this.gameNpcs = assets;
    this.gameNpcCount = count;
    if (this.shown !== null) {
      this.show(this.shown.catalogue, this.shown.used);
    }
  }

  get isOpen(): boolean {
    return this.panel.hidden === false;
  }

  setOpen(open: boolean): void {
    this.panel.hidden = !open;
    this.button.classList.toggle("pressed", open);
  }

  /**
   * Shows the catalogue's assets by category: "Uncategorized" first (where every asset is until filed), then the user's
   * categories in the order they were made (an empty one shows its title alone); in each, the last captured first.
   * `used`: the keys of the assets the Create environment uses.
   */
  show(catalogue: AssetCatalogue, used: ReadonlySet<string> = new Set()): void {
    this.shown = { catalogue, used };
    this.count.textContent = catalogue.assets.length === 0 ? "" : String(catalogue.assets.length);
    // First the built-in category, always there (it cannot be renamed, and its cards cannot be removed or filed).
    const builtIns = BUILT_IN_ASSETS.filter((item) => this.riskyMode || item.riskyOnly !== true);
    const builtInHeading = this.heading(text.builtIns.category, builtIns.length, !this.builtInsFolded, () => {
      this.builtInsFolded = !this.builtInsFolded;
    });
    const sections: Node[] = [
      builtInHeading,
      ...(this.builtInsFolded ? [] : builtIns.map((item) => builtInCard(item, used.has(item.key), this.pick, item.key === this.armedKey))),
    ];
    // Then the user's builds, the last added first: never renamed nor filed.
    sections.push(
      this.heading(text.myBuilds.category, this.builds.length, !this.buildsFolded, () => {
        this.buildsFolded = !this.buildsFolded;
      }),
      ...(this.buildsFolded ? [] : [...this.builds].reverse().map((build) => buildCard(build, this.remove, this.pick, build.key === this.armedKey))),
    );
    // Then the game's characters: never renamed, their cards neither removed nor filed.
    sections.push(
      this.heading(text.gameNpcs.category, this.gameNpcCount, !this.gameNpcsFolded, () => {
        this.gameNpcsFolded = !this.gameNpcsFolded;
        if (!this.gameNpcsFolded) {
          this.openGameNpcs();
        }
      }),
      ...(this.gameNpcsFolded ? [] : this.gameNpcs.map((asset) => gameNpcCard(asset, used.has(asset.key), this.pick, asset.key === this.armedKey))),
    );
    if (this.models.length > 0) {
      sections.push(
        this.heading(text.builtIns.importedCategory, this.models.length, !this.modelsFolded, () => {
          this.modelsFolded = !this.modelsFolded;
        }),
        ...(this.modelsFolded ? [] : this.models.map((item) => builtInCard(item, used.has(item.key), this.pick, item.key === this.armedKey))),
      );
    }
    if (catalogue.assets.length === 0) {
      this.grid.replaceChildren(...sections, makeElement("p", "catalogue-empty muted", text.catalogueEmpty));
      return;
    }
    const newestFirst = [...catalogue.assets].reverse();
    for (const category of [null, ...catalogue.categories]) {
      const assets = newestFirst.filter((asset) => asset.category === category);
      if (category === null && assets.length === 0) {
        continue;
      }
      const open = !this.folded.has(category);
      const heading = this.heading(category ?? text.categories.none, assets.length, open, () => {
        if (open) {
          this.folded.add(category);
        } else {
          this.folded.delete(category);
        }
      });
      if (category !== null) {
        heading.dataset["category"] = category;
      }
      sections.push(heading, ...(open ? assets.map((asset) => this.card(asset, used)) : []));
    }
    this.grid.replaceChildren(...sections);
  }

  /** A category's title, an accordion: a click folds it shut or opens it (`toggle`, then the catalogue shows again). */
  private heading(name: string, count: number, open: boolean, toggle: () => void): HTMLButtonElement {
    const heading = makeElement("button", "catalogue-category");
    heading.type = "button";
    heading.setAttribute("aria-expanded", String(open));
    heading.append(makeElement("span", "catalogue-category-name", name), makeElement("span", "catalogue-count", String(count)));
    heading.addEventListener("click", () => {
      toggle();
      if (this.shown !== null) {
        this.show(this.shown.catalogue, this.shown.used);
      }
    });
    return heading;
  }

  private card(asset: CatalogueAsset, used: ReadonlySet<string>): HTMLElement {
    const card = assetCard(asset, used.has(asset.key), this.remove, this.pick, asset.key === this.armedKey);
    card.dataset["key"] = asset.key;
    return card;
  }

  /** The risky mode on or off: the tunnels IN and OUT show among the built-ins, or not. */
  setRiskyMode(on: boolean): void {
    if (on === this.riskyMode) {
      return;
    }
    this.riskyMode = on;
    if (this.shown !== null) {
      this.show(this.shown.catalogue, this.shown.used);
    }
  }

  private closeMenu(): void {
    this.menu.hidden = true;
    this.submenu.hidden = true;
  }

  /** Places a menu at a point, kept inside the window. */
  private static place(menu: HTMLElement, x: number, y: number): void {
    menu.hidden = false;
    menu.style.left = `${Math.max(4, Math.min(x, window.innerWidth - menu.offsetWidth - 4))}px`;
    menu.style.top = `${Math.max(4, Math.min(y, window.innerHeight - menu.offsetHeight - 4))}px`;
  }

  /** The menu of a right click on a category's title: rename it (its assets follow it). */
  private openCategoryMenu(category: string, x: number, y: number): void {
    const catalogue = this.shown?.catalogue;
    if (catalogue === undefined || !catalogue.categories.includes(category)) {
      return;
    }
    this.closeMenu();
    const rename = menuLine(text.categories.rename, "newFile");
    rename.addEventListener("click", () => {
      this.closeMenu();
      askName(
        (name) => {
          if (name !== category) {
            // The fold follows the category.
            if (this.folded.delete(category)) {
              this.folded.add(name);
            }
            this.change(withCategoryRenamed(catalogue, category, name));
          }
        },
        {
          title: text.categories.renameTitle,
          action: text.categories.renameAction,
          initial: category,
          taken: catalogue.categories.filter((name) => name !== category),
        },
      );
    });
    this.menu.replaceChildren(rename);
    CataloguePanel.place(this.menu, x, y);
  }

  /** The menu of a right click on an asset's card: a new category (the asset goes in it), or file it under one. */
  private openMenu(key: string, x: number, y: number): void {
    const catalogue = this.shown?.catalogue;
    const asset = catalogue?.assets.find((candidate) => candidate.key === key);
    if (catalogue === undefined || asset === undefined) {
      return;
    }
    this.closeMenu();
    const create = menuLine(text.categories.new, "add");
    create.addEventListener("click", () => {
      this.closeMenu();
      askName((name) => this.change(withAssetFiled(withCategory(catalogue, name), key, name)));
    });
    const fileUnder = menuLine(text.categories.fileUnder, "folder", "chevronRight");
    fileUnder.setAttribute("aria-haspopup", "menu");
    const openSubmenu = (): void => {
      fileUnder.classList.add("pressed");
      this.submenu.replaceChildren(
        ...[null, ...catalogue.categories].map((category) => {
          const line = menuLine(category ?? text.categories.none, null);
          // Where it is now: shown chosen, nothing to do.
          line.classList.toggle("pressed", asset.category === category);
          line.addEventListener("click", () => {
            this.closeMenu();
            if (asset.category !== category) {
              this.change(withAssetFiled(catalogue, key, category));
            }
          });
          return line;
        }),
      );
      const bounds = fileUnder.getBoundingClientRect();
      CataloguePanel.place(this.submenu, bounds.right + 2, bounds.top - 4);
      // No room on the right: on the left of the menu.
      if (this.submenu.getBoundingClientRect().left < bounds.right) {
        CataloguePanel.place(this.submenu, this.menu.getBoundingClientRect().left - this.submenu.offsetWidth - 2, bounds.top - 4);
      }
    };
    // With no category made yet there is nothing to file it under.
    fileUnder.disabled = catalogue.categories.length === 0;
    fileUnder.title = fileUnder.disabled ? text.categories.noneYet : "";
    fileUnder.addEventListener("pointerenter", openSubmenu);
    fileUnder.addEventListener("click", openSubmenu);
    create.addEventListener("pointerenter", () => {
      fileUnder.classList.remove("pressed");
      this.submenu.hidden = true;
    });
    this.menu.replaceChildren(create, fileUnder);
    CataloguePanel.place(this.menu, x, y);
  }

  /** In Create: a click on a card calls `pick` (null: cards cannot be picked); `armedKey` is the asset being placed. */
  setPicking(pick: ((item: Placeable) => void) | null, armedKey: string | null): void {
    this.pick = pick;
    this.armedKey = armedKey;
    if (this.shown !== null) {
      this.show(this.shown.catalogue, this.shown.used);
    }
  }
}
