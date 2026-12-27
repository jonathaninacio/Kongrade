/**
 * The picture of a card. It turns around the element while the mouse is over the card.
 */

import { icon, type IconName } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { AssetPicture } from "../../viewer/catalogue/capturedAsset.ts";

/** The time between two views of the element, in milliseconds. */
const VIEW_TIME = 110;

/** Without a picture, the card shows an icon. */
export function turningPicture(card: HTMLElement, shown: AssetPicture | null, iconName: IconName): HTMLElement {
  const picture = makeElement("div", "", "asset-picture");
  if (shown === null) {
    picture.classList.add("empty");
    picture.append(icon(iconName, 28));
    return picture;
  }
  // The image holds all the views side by side. The card shows one of them.
  const { image, frames } = shown;
  const showView = (view: number): void => {
    picture.style.backgroundPositionX = frames > 1 ? `${(view / (frames - 1)) * 100}%` : "0%";
  };
  picture.style.backgroundImage = `url("${image}")`;
  picture.style.backgroundSize = `${frames * 100}% 100%`;
  showView(0);
  let timer: number | undefined;
  card.addEventListener("mouseenter", () => {
    let view = 0;
    window.clearInterval(timer);
    timer = window.setInterval(() => {
      view = (view + 1) % frames;
      showView(view);
    }, VIEW_TIME);
  });
  card.addEventListener("mouseleave", () => {
    window.clearInterval(timer);
    showView(0);
  });
  return picture;
}
