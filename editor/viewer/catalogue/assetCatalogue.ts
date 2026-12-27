/**
 * The catalogue: the assets that the user captured, and the categories they are filed under.
 *
 * The main program keeps it in the user's own folder, never in the project, because its pictures show the models of the
 * game. See `editor/catalogueFiles.ts`.
 */

import type { CatalogueAsset } from "./capturedAsset.ts";

export const CATALOGUE_VERSION = 1;
/** The longest name of a category. */
export const CATEGORY_NAME_MAX = 60;

export interface AssetCatalogue {
  readonly version: typeof CATALOGUE_VERSION;
  /** The names of the user's categories, in the order they were made. */
  readonly categories: readonly string[];
  readonly assets: readonly CatalogueAsset[];
}

export const EMPTY_CATALOGUE: AssetCatalogue = { version: CATALOGUE_VERSION, categories: [], assets: [] };

// ---------- The categories ----------

/** The name that the user typed, without the spaces around it. Null when it is empty. */
export function categoryName(typed: string): string | null {
  return typed.trim().slice(0, CATEGORY_NAME_MAX) || null;
}

/** The catalogue with this category. It stays the same when it has the category already. */
export function withCategory(catalogue: AssetCatalogue, name: string): AssetCatalogue {
  return catalogue.categories.includes(name) ? catalogue : { ...catalogue, categories: [...catalogue.categories, name] };
}

/** The catalogue with a category renamed. Its assets stay in it. */
export function withCategoryRenamed(catalogue: AssetCatalogue, from: string, to: string): AssetCatalogue {
  requireCategory(catalogue, from);
  if (to === from) {
    return catalogue;
  }
  if (catalogue.categories.includes(to)) {
    throw new Error(`The catalogue already has a category "${to}".`);
  }
  return {
    ...catalogue,
    categories: catalogue.categories.map((name) => (name === from ? to : name)),
    assets: catalogue.assets.map((asset) => (asset.category === from ? { ...asset, category: to } : asset)),
  };
}

/** The catalogue with an asset filed under a category, or under none when `category` is null. */
export function withAssetFiled(catalogue: AssetCatalogue, key: string, category: string | null): AssetCatalogue {
  if (category !== null) {
    requireCategory(catalogue, category);
  }
  return { ...catalogue, assets: catalogue.assets.map((asset) => (asset.key === key ? { ...asset, category } : asset)) };
}

function requireCategory({ categories }: AssetCatalogue, name: string): void {
  if (!categories.includes(name)) {
    throw new Error(`The catalogue has no category "${name}".`);
  }
}

// ---------- The assets ----------

/** The catalogue with more assets, at its end. */
export function withAssets(catalogue: AssetCatalogue, assets: readonly CatalogueAsset[]): AssetCatalogue {
  return { ...catalogue, assets: assets.reduce<readonly CatalogueAsset[]>(withCard, catalogue.assets) };
}

export function withoutAsset(catalogue: AssetCatalogue, key: string): AssetCatalogue {
  return { ...catalogue, assets: catalogue.assets.filter((asset) => asset.key !== key) };
}

/**
 * The list with one more card at its end. A card never takes the place of another one: when its key is taken, the new
 * card gets the key "<key>#2".
 */
export function withCard<Card extends { readonly key: string }>(cards: readonly Card[], card: Card): readonly Card[] {
  const taken = new Set(cards.map(({ key }) => key));
  let { key } = card;
  for (let copy = 2; taken.has(key); copy++) {
    key = `${card.key}#${copy}`;
  }
  return [...cards, key === card.key ? card : { ...card, key }];
}
