/**
 * The Storage topic: the space that the editor takes on the disk, part by part.
 */

import { isOneOf } from "../../../core/lists.ts";
import { askConfirm } from "../../../ui/confirmDialog.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import {
  CLEARABLE_PARTS,
  type ClearablePart,
  megabytes,
  partsBySize,
  sharePercent,
  STORAGE_PARTS,
  type StoragePart,
  type StorageView,
} from "../../viewer/settings/storageTypes.ts";
import { text } from "../strings.ts";
import { settingHelp } from "./settingControls.ts";
import type { SettingsActions, ShownSettings } from "./settingsActions.ts";

/** The space is measured when the topic opens, and again after each click. */
export function storageTopic({ actions }: ShownSettings): HTMLElement[] {
  const whole = makeElement("div", "", "storage");
  whole.append(settingHelp(text.settingsPage.storageMeasuring));
  const show = (view: StorageView): void => whole.replaceChildren(...storageContents(view, actions, show));
  void actions.storage().then(show);
  return [whole];
}

type ShowStorage = (view: StorageView) => void;

function storageContents(view: StorageView, actions: SettingsActions, show: ShowStorage): HTMLElement[] {
  const whole = STORAGE_PARTS.reduce((sum, part) => sum + view[part], 0);
  const total = makeElement("div", "", "storage-total");
  total.append(makeElement("span", text.settingsPage.storageTotal), makeElement("span", megabytes(whole)));
  const parts = partsBySize(view);
  const bar = makeElement("div", "", "storage-bar");
  bar.append(...parts.filter((part) => view[part] > 0).map((part) => barShare(part, view[part])));
  return [total, bar, ...parts.map((part) => partRow(part, view, whole, actions, show))];
}

/** The share of a part in the bar, in the colour of the part. */
function barShare(part: StoragePart, size: number): HTMLElement {
  const share = makeElement("span", "", `storage-${part}`);
  share.style.flexGrow = String(size);
  share.title = text.settingsPage.storageParts[part];
  return share;
}

function partRow(part: StoragePart, view: StorageView, whole: number, actions: SettingsActions, show: ShowStorage): HTMLElement {
  const words = text.settingsPage;
  // The part of the view cannot be cleared while the editor is open. It is cleared the next time the editor starts.
  const isClearedLater = part === "view" && view.viewAtNextStart;
  const name = makeElement("div");
  name.append(makeElement("b", words.storageParts[part]), makeElement("span", isClearedLater ? words.storageAtNextStart : words.storageHelp[part]));
  const row = makeElement("div", "", "storage-row");
  row.append(
    makeElement("i", "", `storage-${part}`),
    name,
    makeElement("span", megabytes(view[part]), "storage-number"),
    makeElement("span", sharePercent(view[part], whole), "storage-number"),
  );
  if (isOneOf(CLEARABLE_PARTS, part)) {
    row.append(clearButton(part, view[part] === 0 || isClearedLater, actions, show));
  } else if (part === "models") {
    row.append(deleteModelsButton(actions, show));
  }
  return row;
}

function clearButton(part: ClearablePart, isDisabled: boolean, actions: SettingsActions, show: ShowStorage): HTMLElement {
  const button = makeElement("button", text.settingsPage.storageClear);
  button.disabled = isDisabled;
  button.addEventListener("click", () => {
    button.disabled = true;
    // A part that could not be cleared is measured again, to show what is left.
    void actions.clearStorage(part).then(show, () => void actions.storage().then(show));
  });
  return button;
}

/** The models are not a cache: once they are deleted, they do not come back. So the button asks first. */
function deleteModelsButton(actions: SettingsActions, show: ShowStorage): HTMLElement {
  const words = text.settingsPage;
  const count = actions.modelCount();
  const button = makeElement("button", words.storageDelete);
  button.disabled = count === 0;
  button.addEventListener("click", () => {
    const question = {
      title: words.storageParts.models,
      message: words.storageDeleteAsk(count),
      confirm: words.storageDelete,
      cancel: text.cancel,
      danger: true,
    };
    askConfirm(question, (yes) => {
      if (yes) {
        button.disabled = true;
        void actions.deleteModels().then(show);
      }
    });
  });
  return button;
}
