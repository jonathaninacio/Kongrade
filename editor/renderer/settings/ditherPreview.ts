/**
 * A small picture that shows the see-through pattern: a solid watermelon behind a melon and bananas seen through.
 *
 * It uses the pattern of the 3D view, on the real pixels of the screen.
 */

import { makeElement } from "../../../ui/makeElement.ts";
import { clusteredDitherMatrix } from "../../viewer/settings/clusteredDither.ts";
import { text } from "../strings.ts";
import { cssToken } from "../theme.ts";

/** The size of the picture, in the pixels of the page. */
const WIDTH = 220;
const HEIGHT = 150;

/** The fruits from the back to the front, each with its place. Their credits are in fruits/CREDITS.md. */
const FRUITS = [
  { file: "fruits/watermelon.png", x: 104, y: 6, width: 108, isSeeThrough: false },
  { file: "fruits/melon.png", x: 30, y: 34, width: 100, isSeeThrough: true },
  { file: "fruits/bananas.png", x: 50, y: 74, width: 140, isSeeThrough: true },
] as const;

/** The light comes from the top left: a soft shadow falls to the bottom right of each fruit. */
const SHADOW = { x: 5, y: 7, blur: 4, strength: 0.4 } as const;
/** The picture is enlarged around the place where the three fruits meet, to show how they overlap. */
const FOCUS = { x: 122, y: 80 } as const;
const ZOOM = 1.35;
/** A pixel belongs to a fruit when the fruit covers at least half of it. */
const HALF_COVERED = 127;
/** A shadow fainter than this does not show. */
const FAINTEST_SHADOW = 0.01;

/** A fruit drawn alone, and its shadow alone. Both have the size of the whole picture. */
interface FruitLayer {
  readonly pixels: Uint8ClampedArray;
  readonly shadow: Uint8ClampedArray;
  readonly isSeeThrough: boolean;
}

/** The pictures of the fruits, read once. */
let fruitImages: Promise<readonly HTMLImageElement[]> | null = null;

export function ditherPreview(size: number, seeThrough: number): HTMLCanvasElement {
  const ratio = window.devicePixelRatio || 1;
  const canvas = newCanvas(Math.round(WIDTH * ratio), Math.round(HEIGHT * ratio));
  canvas.className = "dither-preview";
  canvas.title = text.settingsPage.ditherPreview;
  canvas.style.width = `${WIDTH}px`;
  canvas.style.height = `${HEIGHT}px`;
  const context = canvas.getContext("2d");
  if (context !== null) {
    context.fillStyle = cssToken("--panel");
    context.fillRect(0, 0, canvas.width, canvas.height);
    fruitImages ??= Promise.all(FRUITS.map(({ file }) => readImage(file)));
    void fruitImages.then((images) => drawFruits(context, images, ratio, size, 1 - seeThrough / 100));
  }
  return canvas;
}

function readImage(file: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`The picture "${file}" cannot be read.`));
    image.src = file;
  });
}

function newCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = makeElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * Draws the picture pixel by pixel. The pattern repeats every `size` pixels, and lets a share `opacity` of them
 * through.
 */
function drawFruits(context: CanvasRenderingContext2D, images: readonly HTMLImageElement[], ratio: number, size: number, opacity: number): void {
  const { width, height } = context.canvas;
  const layers = FRUITS.flatMap((fruit, index) => {
    const image = images[index];
    const layer = image === undefined ? null : fruitLayer(fruit, image, ratio, width, height);
    return layer === null ? [] : [layer];
  });
  const pattern = clusteredDitherMatrix(size).map((threshold) => (threshold + 0.5) / (size * size) <= opacity);
  const picture = context.createImageData(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const isDrawn = pattern[(y % size) * size + (x % size)] === true;
      drawPixel(picture.data, (y * width + x) * 4, layers, isDrawn);
    }
  }
  context.putImageData(picture, 0, 0);
}

/** `start` is where the pixel begins in the picture. `isDrawn` tells whether the pattern draws what is seen through. */
function drawPixel(picture: Uint8ClampedArray, start: number, layers: readonly FruitLayer[], isDrawn: boolean): void {
  picture.set([255, 255, 255, 255], start);
  for (const { pixels, shadow, isSeeThrough } of layers) {
    // The shadow darkens what is behind the fruit: the ground, or another fruit.
    const darkness = ((shadow[start + 3] ?? 0) / 255) * SHADOW.strength;
    if (isDrawn && darkness > FAINTEST_SHADOW) {
      for (let channel = start; channel < start + 3; channel += 1) {
        picture[channel] = (picture[channel] ?? 0) * (1 - darkness);
      }
    }
    if ((pixels[start + 3] ?? 0) > HALF_COVERED && (isDrawn || !isSeeThrough)) {
      picture.set([pixels[start] ?? 0, pixels[start + 1] ?? 0, pixels[start + 2] ?? 0, 255], start);
    }
  }
}

function fruitLayer(fruit: (typeof FRUITS)[number], image: HTMLImageElement, ratio: number, width: number, height: number): FruitLayer | null {
  const fruitCanvas = newCanvas(width, height);
  const fruitContext = fruitCanvas.getContext("2d");
  const shadowContext = newCanvas(width, height).getContext("2d");
  if (fruitContext === null || shadowContext === null) {
    return null;
  }
  const scale = ZOOM * ratio;
  const drawnWidth = fruit.width * scale;
  const drawnHeight = (drawnWidth * image.naturalHeight) / image.naturalWidth;
  const left = ((fruit.x - FOCUS.x) * ZOOM + WIDTH / 2) * ratio;
  const top = ((fruit.y - FOCUS.y) * ZOOM + HEIGHT / 2) * ratio;
  fruitContext.drawImage(image, left, top, drawnWidth, drawnHeight);
  shadowContext.filter = `blur(${SHADOW.blur * scale}px)`;
  shadowContext.drawImage(fruitCanvas, SHADOW.x * scale, SHADOW.y * scale);
  return {
    pixels: fruitContext.getImageData(0, 0, width, height).data,
    shadow: shadowContext.getImageData(0, 0, width, height).data,
    isSeeThrough: fruit.isSeeThrough,
  };
}
