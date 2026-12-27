/**
 * The frame that chooses which part of a picture becomes the preview of a mod.
 *
 * The frame always has the shape of the preview. Its place and its width are in pixels of the picture.
 */

/**
 * The size of the pictures that the game shows for its saves, in pixels (the pane P_Image_00 of BtnMenuSave_L.bflyt).
 */
export const PREVIEW_WIDTH = 275;
export const PREVIEW_HEIGHT = 154;

const SMALLEST_WIDTH = 40;

export interface PictureSize {
  readonly width: number;
  readonly height: number;
}

export interface PreviewFrame {
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

export function frameHeight(width: number): number {
  return (width * PREVIEW_HEIGHT) / PREVIEW_WIDTH;
}

function frameWidth(height: number): number {
  return (height * PREVIEW_WIDTH) / PREVIEW_HEIGHT;
}

/** The largest frame, in the middle of the picture. */
export function largestFrame({ width, height }: PictureSize): PreviewFrame {
  const largest = Math.min(width, frameWidth(height));
  return { width: largest, x: (width - largest) / 2, y: (height - frameHeight(largest)) / 2 };
}

/** The frame moved by some pixels. It never leaves the picture. */
export function movedFrame({ x, y, width }: PreviewFrame, dx: number, dy: number, picture: PictureSize): PreviewFrame {
  return { width, x: within(x + dx, picture.width - width), y: within(y + dy, picture.height - frameHeight(width)) };
}

/** The frame made larger or smaller by its bottom right corner. Its top left corner stays where it is. */
export function resizedFrame({ x, y, width }: PreviewFrame, dx: number, dy: number, picture: PictureSize): PreviewFrame {
  const wanted = Math.max(width + dx, frameWidth(frameHeight(width) + dy));
  const room = Math.min(picture.width - x, frameWidth(picture.height - y));
  return { x, y, width: Math.min(room, Math.max(SMALLEST_WIDTH, wanted)) };
}

function within(value: number, most: number): number {
  return Math.min(Math.max(0, value), most);
}
