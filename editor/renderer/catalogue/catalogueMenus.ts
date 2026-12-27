/**
 * The menus of the catalogue: one files a captured card under a category, the other renames a category.
 */

import {
  type AssetCatalogue,
  CATEGORY_NAME_MAX,
  categoryName,
  withAssetFiled,
  withCategory,
  withCategoryRenamed,
} from "../../viewer/catalogue/assetCatalogue.ts";
import { askName } from "../dialogs/askName.ts";
import type { MenuItem } from "../menus/contextMenu.ts";
import { text } from "../strings.ts";

const words = text.categories;

const CATEGORY_ASK = { placeholder: words.name, maxLength: CATEGORY_NAME_MAX, takenHelp: words.taken, clean: categoryName } as const;

export function capturedCardMenu(catalogue: AssetCatalogue, key: string, change: (catalogue: AssetCatalogue) => void): MenuItem[] {
  const current = catalogue.assets.find((asset) => asset.key === key)?.category;
  const askNewCategory = (): void =>
    askName({ ...CATEGORY_ASK, title: words.newTitle, action: words.create, initial: "", taken: [] }, (name) =>
      change(withAssetFiled(withCategory(catalogue, name), key, name)),
    );
  const categories = [null, ...catalogue.categories].map((category) => ({
    label: category ?? words.none,
    isCurrent: category === current,
    choose: () => {
      if (category !== current) {
        change(withAssetFiled(catalogue, key, category));
      }
    },
  }));
  const hasNoCategory = catalogue.categories.length === 0;
  return [
    { label: words.new, icon: "add", choose: askNewCategory },
    { label: words.fileUnder, icon: "folder", isDisabled: hasNoCategory, help: hasNoCategory ? words.noneYet : undefined, choose: categories },
  ];
}

/** `rename` receives the changed catalogue, then the new name. */
export function categoryMenu(catalogue: AssetCatalogue, category: string, rename: (catalogue: AssetCatalogue, name: string) => void): MenuItem[] {
  const taken = catalogue.categories.filter((name) => name !== category);
  const askNewName = (): void =>
    askName({ ...CATEGORY_ASK, title: words.renameTitle, action: words.renameAction, initial: category, taken }, (name) => {
      if (name !== category) {
        rename(withCategoryRenamed(catalogue, category, name), name);
      }
    });
  return [{ label: words.rename, icon: "newFile", choose: askNewName }];
}
