/**
 * The panel of the catalogue: its cards, in categories that open and close.
 *
 * First the blocks of the editor, then the builds of the user, the characters of the game, the user's 3D models, and
 * last what the user captured from the maps.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import type { AssetCatalogue } from "../../viewer/catalogue/assetCatalogue.ts";
import type { Build } from "../../viewer/catalogue/builds/build.ts";
import type { CatalogueAsset } from "../../viewer/catalogue/capturedAsset.ts";
import { closeMenu, openMenu } from "../menus/contextMenu.ts";
import { text } from "../strings.ts";
import { buildCard, builtInCard, capturedCard, type CardUse, characterCard, modelCard } from "./assetCard.ts";
import { BUILT_IN_ASSETS, type ModelAsset, type Placeable } from "./builtInCards.ts";
import { capturedCardMenu, categoryMenu } from "./catalogueMenus.ts";

/** What the window does when the user acts on the catalogue. */
export interface CatalogueEvents {
  /** The panel was opened or closed. */
  readonly toggled: () => void;
  /** The user confirmed that a card goes away. */
  readonly remove: (key: string) => void;
  /** A category was made or renamed, or a card was filed: the catalogue has to be saved. */
  readonly change: (catalogue: AssetCatalogue) => void;
  /** The category of the characters was opened: they have to be read. */
  readonly openCharacters: () => void;
}

const NO_EVENTS: CatalogueEvents = {
  toggled: () => undefined,
  remove: () => undefined,
  change: () => undefined,
  openCharacters: () => undefined,
};

/** The categories of the editor. A category of the user can have the same name, so these have a name of their own. */
type FixedCategory = "essentials" | "builds" | "characters" | "models" | "uncategorized";

/** What the panel shows. */
interface CatalogueContents {
  readonly catalogue: AssetCatalogue;
  readonly used: ReadonlySet<string>;
  readonly models: readonly ModelAsset[];
  readonly builds: readonly Build[];
}

export class CataloguePanel {
  readonly #panel: HTMLElement;
  readonly #button: HTMLButtonElement;
  readonly #grid = makeElement("div", "", "catalogue-grid");
  readonly #count = makeElement("span", "", "catalogue-count");
  #events = NO_EVENTS;
  #contents: CatalogueContents | null = null;
  #pick: CardUse["pick"] = null;
  #armedKey: string | null = null;
  #isRiskyMode = false;
  /** The characters read until now, and how many there will be. */
  #characters: { readonly assets: readonly CatalogueAsset[]; readonly count: number } = { assets: [], count: 0 };
  /** The categories that are closed. The one of the characters is long, so it is closed at first. */
  readonly #closed = new Set<FixedCategory>(["characters"]);
  readonly #closedByUser = new Set<string>();

  /** `button` is the button of the toolbar that opens and closes the panel. */
  constructor(panel: HTMLElement, button: HTMLButtonElement) {
    this.#panel = panel;
    this.#button = button;
    const header = makeElement("div", "", "catalogue-header");
    header.append(makeElement("span", text.catalogue, "catalogue-title"), this.#count);
    panel.replaceChildren(header, this.#grid);
    this.#grid.addEventListener("contextmenu", (event) => this.#openMenu(event));
    button.addEventListener("click", () => {
      this.setOpen(!this.isOpen);
      this.#events.toggled();
    });
    this.setOpen(false);
  }

  listen(events: CatalogueEvents): void {
    this.#events = events;
  }

  get isOpen(): boolean {
    return !this.#panel.hidden;
  }

  setOpen(isOpen: boolean): void {
    this.#panel.hidden = !isOpen;
    this.#button.classList.toggle("pressed", isOpen);
  }

  show(contents: CatalogueContents): void {
    this.#contents = contents;
    this.#fill();
  }

  /** Opens the panel on the card of a model of the user. */
  showModelCard(key: string): void {
    this.#closed.delete("models");
    if (!this.isOpen) {
      this.setOpen(true);
      this.#events.toggled();
    }
    this.#fill();
    const cards = [...this.#grid.querySelectorAll<HTMLElement>(".asset-card")];
    cards.find((card) => card.dataset["builtIn"] === key)?.scrollIntoView({ block: "center" });
  }

  /** `count` is how many characters there will be once they are all read. */
  setCharacters(assets: readonly CatalogueAsset[], count: number): void {
    this.#characters = { assets, count };
    this.#fill();
  }

  /** Some blocks only show in the risky mode. */
  setRiskyMode(isOn: boolean): void {
    this.#isRiskyMode = isOn;
    this.#fill();
  }

  /** In Create, `pick` is called with the card clicked. `armedKey` is the card that a click in the view places. */
  setPicking(pick: ((item: Placeable) => void) | null, armedKey: string | null): void {
    this.#pick = pick;
    this.#armedKey = armedKey;
    this.#fill();
  }

  #fill(): void {
    if (this.#contents === null) {
      return;
    }
    const { catalogue, used, models, builds } = this.#contents;
    const use: CardUse = { used, pick: this.#pick, armedKey: this.#armedKey, remove: (key) => this.#events.remove(key) };
    const essentials = BUILT_IN_ASSETS.filter((item) => this.#isRiskyMode || item.riskyOnly !== true);
    this.#count.textContent = catalogue.assets.length === 0 ? "" : String(catalogue.assets.length);
    this.#grid.replaceChildren(
      ...this.#section("essentials", text.builtIns.category, essentials.length, () => essentials.map((item) => builtInCard(item, use))),
      ...this.#section("builds", text.myBuilds.category, builds.length, () => newestFirst(builds).map((build) => buildCard(build, use))),
      ...this.#section("characters", text.gameNpcs.category, this.#characters.count, () => this.#characters.assets.map((asset) => characterCard(asset, use))),
      ...(models.length === 0
        ? []
        : this.#section("models", text.builtIns.modelsCategory, models.length, () => models.map((item) => modelCard(item, use)))),
      ...this.#capturedSections(catalogue, use),
    );
  }

  /** What the user captured: first the cards without a category, then the categories in the order they were made. */
  #capturedSections({ assets, categories }: AssetCatalogue, use: CardUse): HTMLElement[] {
    if (assets.length === 0) {
      return [makeElement("p", text.catalogueEmpty, "catalogue-empty muted")];
    }
    const cardsOf = (category: string | null): CatalogueAsset[] => newestFirst(assets).filter((asset) => asset.category === category);
    const uncategorized = cardsOf(null);
    return [
      ...(uncategorized.length === 0
        ? []
        : this.#section("uncategorized", text.categories.none, uncategorized.length, () => uncategorized.map((asset) => capturedCard(asset, use)))),
      ...categories.flatMap((category) => {
        const filed = cardsOf(category);
        const isOpen = !this.#closedByUser.has(category);
        const title = categoryTitle(category, filed.length, isOpen, () => this.#toggle(this.#closedByUser, category));
        title.dataset["category"] = category;
        return [title, ...(isOpen ? filed.map((asset) => capturedCard(asset, use)) : [])];
      }),
    ];
  }

  /** The title of a category, then its cards when it is open. */
  #section(category: FixedCategory, name: string, count: number, cards: () => readonly HTMLElement[]): HTMLElement[] {
    const isOpen = !this.#closed.has(category);
    const title = categoryTitle(name, count, isOpen, () => {
      this.#toggle(this.#closed, category);
      if (category === "characters" && !isOpen) {
        this.#events.openCharacters();
      }
    });
    return [title, ...(isOpen ? cards() : [])];
  }

  #toggle<Category>(closed: Set<Category>, category: Category): void {
    if (!closed.delete(category)) {
      closed.add(category);
    }
    this.#fill();
  }

  /** The menu of a captured card, or of a category that the user made. */
  #openMenu(event: MouseEvent): void {
    const catalogue = this.#contents?.catalogue;
    const { target } = event;
    if (catalogue === undefined || !(target instanceof Element)) {
      return;
    }
    const key = target.closest<HTMLElement>(".asset-card")?.dataset["key"];
    const category = target.closest<HTMLElement>(".catalogue-category")?.dataset["category"];
    const change = (changed: AssetCatalogue): void => this.#events.change(changed);
    if (key !== undefined) {
      openMenu(capturedCardMenu(catalogue, key, change), event);
    } else if (category !== undefined) {
      openMenu(categoryMenu(catalogue, category, (changed, name) => this.#renameCategory(changed, category, name)), event);
    } else {
      closeMenu();
      return;
    }
    event.preventDefault();
  }

  /** A closed category stays closed under its new name. */
  #renameCategory(changed: AssetCatalogue, category: string, name: string): void {
    if (this.#closedByUser.delete(category)) {
      this.#closedByUser.add(name);
    }
    this.#events.change(changed);
  }
}

function newestFirst<Item>(items: readonly Item[]): Item[] {
  return [...items].reverse();
}

/** The title of a category. A click opens the category or closes it. */
function categoryTitle(name: string, count: number, isOpen: boolean, toggle: () => void): HTMLElement {
  const title = makeElement("button", "", "catalogue-category");
  title.type = "button";
  title.setAttribute("aria-expanded", String(isOpen));
  title.append(makeElement("span", name, "catalogue-category-name"), makeElement("span", String(count), "catalogue-count"));
  title.addEventListener("click", toggle);
  return title;
}
