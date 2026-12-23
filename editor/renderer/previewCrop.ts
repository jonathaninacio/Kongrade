/**
 * Export's preview crop (let the user choose): a window shows the picture chosen, with a frame
 * of the preview's shape (275 × 154, the size the game shows a save's picture at) that the user drags where they want
 * and makes larger or smaller by its corner, its shape kept. "Crop and resize" cuts that part out and resizes it to
 * 275 × 154 (a PNG); Cancel, Escape or a click beside the window give null.
 */

import { text } from "./strings.ts";

export const PREVIEW_WIDTH = 275;
export const PREVIEW_HEIGHT = 154;
/** The largest the picture is shown in the window (pixels on screen). */
const SHOWN_MAX_WIDTH = 760;
const SHOWN_MAX_HEIGHT = 480;
/** The smallest frame, in pixels of the picture. */
const SMALLEST_FRAME_WIDTH = 40;

function makeElement<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, content = ""): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  made.className = className;
  made.textContent = content;
  return made;
}

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }
  return btoa(binary);
}

/** A frame in pixels of the picture: its top left corner and its width (its height follows the preview's shape). */
interface Frame {
  x: number;
  y: number;
  width: number;
}

const heightOf = (width: number): number => (width * PREVIEW_HEIGHT) / PREVIEW_WIDTH;

/** The frame kept inside the picture, no smaller than the smallest. */
function clampFrame(frame: Frame, width: number, height: number): Frame {
  const largest = Math.min(width, (height * PREVIEW_WIDTH) / PREVIEW_HEIGHT);
  const frameWidth = Math.max(Math.min(SMALLEST_FRAME_WIDTH, largest), Math.min(frame.width, largest));
  return {
    width: frameWidth,
    x: Math.min(Math.max(0, frame.x), width - frameWidth),
    y: Math.min(Math.max(0, frame.y), height - heightOf(frameWidth)),
  };
}

/** Lets the user choose the part of the picture `png` (its size `width` × `height`) to keep; its PNG of 275 × 154, or null. */
export function cropPreview(png: Uint8Array, width: number, height: number): Promise<Uint8Array | null> {
  return new Promise((resolve) => {
    const scale = Math.min(1, SHOWN_MAX_WIDTH / width, SHOWN_MAX_HEIGHT / height);
    const backdrop = makeElement("div", "dialog-backdrop");
    const card = makeElement("div", "card dialog preview-crop-dialog");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    const heading = makeElement("h2", "", text.exportPage.cropTitle);
    heading.id = "preview-crop-title";
    card.setAttribute("aria-labelledby", heading.id);

    const stage = makeElement("div", "preview-crop-stage");
    stage.style.width = `${Math.round(width * scale)}px`;
    stage.style.height = `${Math.round(height * scale)}px`;
    const picture = makeElement("img", "preview-crop-picture");
    picture.src = `data:image/png;base64,${base64(png)}`;
    picture.alt = "";
    picture.draggable = false;
    const frameBox = makeElement("div", "preview-crop-frame");
    const corner = makeElement("div", "preview-crop-corner");
    corner.title = text.exportPage.cropCorner;
    frameBox.append(corner);
    stage.append(picture, frameBox);

    // At first, the largest frame, in the middle.
    const largest = Math.min(width, (height * PREVIEW_WIDTH) / PREVIEW_HEIGHT);
    let frame: Frame = clampFrame({ width: largest, x: (width - largest) / 2, y: (height - heightOf(largest)) / 2 }, width, height);
    const place = (): void => {
      frameBox.style.left = `${frame.x * scale}px`;
      frameBox.style.top = `${frame.y * scale}px`;
      frameBox.style.width = `${frame.width * scale}px`;
      frameBox.style.height = `${heightOf(frame.width) * scale}px`;
    };
    place();

    // Dragging the frame moves it; dragging its corner makes it larger or smaller (its top left corner stays).
    let drag: { readonly kind: "move" | "size"; readonly startX: number; readonly startY: number; readonly start: Frame } | null = null;
    const startDrag = (kind: "move" | "size") => (event: PointerEvent): void => {
      event.preventDefault();
      event.stopPropagation();
      drag = { kind, startX: event.clientX, startY: event.clientY, start: { ...frame } };
      stage.setPointerCapture(event.pointerId);
    };
    frameBox.addEventListener("pointerdown", startDrag("move"));
    corner.addEventListener("pointerdown", startDrag("size"));
    stage.addEventListener("pointermove", (event) => {
      if (drag === null) {
        return;
      }
      const dx = (event.clientX - drag.startX) / scale;
      const dy = (event.clientY - drag.startY) / scale;
      if (drag.kind === "move") {
        frame = clampFrame({ ...drag.start, x: drag.start.x + dx, y: drag.start.y + dy }, width, height);
      } else {
        // The larger of the two moves, the shape kept; never past the picture's right or bottom side.
        const grown = Math.max(drag.start.width + dx, ((heightOf(drag.start.width) + dy) * PREVIEW_WIDTH) / PREVIEW_HEIGHT);
        const room = Math.min(width - drag.start.x, ((height - drag.start.y) * PREVIEW_WIDTH) / PREVIEW_HEIGHT);
        frame = clampFrame({ ...drag.start, width: Math.min(grown, room) }, width, height);
      }
      place();
    });
    const endDrag = (): void => {
      drag = null;
    };
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);

    const cancel = makeElement("button", "", text.exportPage.cropCancel);
    cancel.type = "button";
    const confirm = makeElement("button", "primary", text.exportPage.cropConfirm);
    confirm.type = "button";
    const row = makeElement("div", "dialog-buttons");
    row.append(cancel, confirm);
    card.append(heading, makeElement("p", "muted", text.exportPage.cropHelp), stage, row);
    backdrop.append(card);
    document.body.append(backdrop);

    let done = false;
    const finish = (answer: Uint8Array | null): void => {
      if (done) {
        return;
      }
      done = true;
      backdrop.remove();
      document.removeEventListener("keydown", onKey, true);
      resolve(answer);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        event.stopPropagation();
        finish(null);
      }
    };
    document.addEventListener("keydown", onKey, true);
    backdrop.addEventListener("pointerdown", (event) => {
      if (event.target === backdrop) {
        finish(null);
      }
    });
    cancel.addEventListener("click", () => finish(null));
    confirm.addEventListener("click", () => {
      const canvas = document.createElement("canvas");
      canvas.width = PREVIEW_WIDTH;
      canvas.height = PREVIEW_HEIGHT;
      const context = canvas.getContext("2d");
      if (context === null) {
        finish(null);
        return;
      }
      context.imageSmoothingQuality = "high";
      context.drawImage(picture, frame.x, frame.y, frame.width, heightOf(frame.width), 0, 0, PREVIEW_WIDTH, PREVIEW_HEIGHT);
      canvas.toBlob((blob) => {
        if (blob === null) {
          finish(null);
          return;
        }
        void blob.arrayBuffer().then((buffer) => finish(new Uint8Array(buffer)));
      }, "image/png");
    });
    confirm.focus();
  });
}
