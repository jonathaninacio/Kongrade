/**
 * The window where the user chooses which part of a picture becomes the preview of the mod.
 */

import { dialogButton, dialogButtons, dialogCard, openDialog } from "../../../ui/dialog.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import {
  frameHeight,
  largestFrame,
  movedFrame,
  type PictureSize,
  PREVIEW_HEIGHT,
  PREVIEW_WIDTH,
  type PreviewFrame,
  resizedFrame,
} from "../../viewer/screen/previewFrame.ts";
import { base64 } from "../base64.ts";
import { text } from "../strings.ts";

/** The most room that the picture takes in the window, in pixels of the screen. */
const SHOWN_MAX: PictureSize = { width: 760, height: 480 };

export interface PreviewPicture extends PictureSize {
  readonly png: Uint8Array;
}

/** Gives the chosen part as a PNG of the size of a preview. Null when the user gives up. */
export function cropPreview(picture: PreviewPicture): Promise<Uint8Array | null> {
  return new Promise((resolve) => {
    const crop = new CropArea(picture);
    const cancel = dialogButton(text.exportPage.cropCancel);
    const accept = dialogButton(text.exportPage.cropConfirm, "primary");
    const card = dialogCard("div", { title: text.exportPage.cropTitle, className: "preview-crop-dialog" });
    card.append(makeElement("p", text.exportPage.cropHelp, "muted"), crop.stage, dialogButtons(cancel, accept));
    const giveUp = (): void => {
      close();
      resolve(null);
    };
    const close = openDialog(card, giveUp);
    cancel.addEventListener("click", giveUp);
    accept.addEventListener("click", () => {
      close();
      void crop.cut().then(resolve);
    });
    accept.focus();
  });
}

/** The picture with the frame over it. The user drags the frame, or its corner to change its size. */
class CropArea {
  readonly stage = makeElement("div", "", "preview-crop-stage");
  readonly #picture = makeElement("img", "", "preview-crop-picture");
  readonly #frameBox = makeElement("div", "", "preview-crop-frame");
  readonly #size: PictureSize;
  /** How many pixels of the screen show one pixel of the picture. */
  readonly #scale: number;
  #frame: PreviewFrame;

  constructor({ png, width, height }: PreviewPicture) {
    this.#size = { width, height };
    this.#scale = Math.min(1, SHOWN_MAX.width / width, SHOWN_MAX.height / height);
    this.#frame = largestFrame(this.#size);
    this.stage.style.width = `${Math.round(width * this.#scale)}px`;
    this.stage.style.height = `${Math.round(height * this.#scale)}px`;
    this.#picture.src = `data:image/png;base64,${base64(png)}`;
    this.#picture.alt = "";
    this.#picture.draggable = false;
    const corner = makeElement("div", "", "preview-crop-corner");
    corner.title = text.exportPage.cropCorner;
    this.#frameBox.append(corner);
    this.stage.append(this.#picture, this.#frameBox);
    this.#frameBox.addEventListener("pointerdown", (event) => this.#startDrag(event, event.target === corner ? resizedFrame : movedFrame));
    this.#showFrame();
  }

  #showFrame(): void {
    const { x, y, width } = this.#frame;
    const pixels = (value: number): string => `${value * this.#scale}px`;
    Object.assign(this.#frameBox.style, { left: pixels(x), top: pixels(y), width: pixels(width), height: pixels(frameHeight(width)) });
  }

  #startDrag(event: PointerEvent, change: typeof movedFrame): void {
    const start = this.#frame;
    const { clientX, clientY, pointerId } = event;
    const dragging = new AbortController();
    const { signal } = dragging;
    event.preventDefault();
    this.stage.setPointerCapture(pointerId);
    const follow = (moved: PointerEvent): void => {
      this.#frame = change(start, (moved.clientX - clientX) / this.#scale, (moved.clientY - clientY) / this.#scale, this.#size);
      this.#showFrame();
    };
    this.stage.addEventListener("pointermove", follow, { signal });
    this.stage.addEventListener("pointerup", () => dragging.abort(), { signal });
    this.stage.addEventListener("pointercancel", () => dragging.abort(), { signal });
  }

  /** Cuts the part in the frame out of the picture, at the size of a preview. */
  async cut(): Promise<Uint8Array | null> {
    const canvas = makeElement("canvas");
    canvas.width = PREVIEW_WIDTH;
    canvas.height = PREVIEW_HEIGHT;
    const context = canvas.getContext("2d");
    if (context === null) {
      return null;
    }
    const { x, y, width } = this.#frame;
    context.imageSmoothingQuality = "high";
    context.drawImage(this.#picture, x, y, width, frameHeight(width), 0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT);
    const file = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    return file === null ? null : new Uint8Array(await file.arrayBuffer());
  }
}
