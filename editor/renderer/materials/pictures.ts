/**
 * The small pictures of the materials: their texture, with the tint that the game gives it.
 */

import type { VoxelMaterialLook } from "../../../core/voxel/materials/materialTypes.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { DecodedTexture } from "../../viewer/gameModels/modelTypes.ts";
import type { MaterialSource } from "./materialSource.ts";
import { Turns } from "./turns.ts";

/** The width and the height of the pictures of a list, in pixels. */
export const THUMBNAIL_SIZE = 56;

/** The window can show hundreds of materials, and a texture is large: only a few are read at the same time. */
const textureReads = new Turns(4);

/** The pictures already made, or being made. Each one is made once. */
const pictures = new Map<string, Promise<HTMLCanvasElement | null>>();

/** A square that holds the picture of a material. It is empty until the picture is ready, and for no material. */
export function materialPicture(source: MaterialSource, material: string | null, className: string): HTMLElement {
  const holder = makeElement("span", "", className);
  if (material !== null) {
    showPicture(source, holder, material, THUMBNAIL_SIZE);
  }
  return holder;
}

/** Puts the picture of a material in `holder` once it is ready. */
export function showPicture(source: MaterialSource, holder: HTMLElement, material: string, size: number): void {
  void pictureOf(source, material, size).then((picture) => {
    if (picture !== null) {
      // The same picture can show in several places, so each one takes a copy.
      const copy = squareCanvas(size);
      copy.getContext("2d")?.drawImage(picture, 0, 0);
      holder.replaceChildren(copy);
    }
  });
}

function pictureOf(source: MaterialSource, material: string, size: number): Promise<HTMLCanvasElement | null> {
  const key = `${material}|${size}`;
  const known = pictures.get(key);
  if (known !== undefined) {
    return known;
  }
  // A material that cannot be read keeps its empty square.
  const made = textureReads.run(() => drawPicture(source, material, size)).catch(() => null);
  pictures.set(key, made);
  return made;
}

async function drawPicture(source: MaterialSource, material: string, size: number): Promise<HTMLCanvasElement | null> {
  const look = await source.look(material);
  const texture = look.texture === null ? null : await source.texture(look.texture);
  const canvas = squareCanvas(size);
  const context = canvas.getContext("2d");
  if (context === null) {
    return null;
  }
  if (texture !== null) {
    context.putImageData(tintedTexture(context.createImageData(size, size), texture, tintOf(look)), 0, 0);
    return canvas;
  }
  if (look.average === null) {
    return null;
  }
  const tint = tintOf(look);
  context.fillStyle = `rgb(${look.average.map((value, channel) => Math.round(value * (tint[channel] ?? 1) * 255)).join(",")})`;
  context.fillRect(0, 0, size, size);
  return canvas;
}

function squareCanvas(size: number): HTMLCanvasElement {
  const canvas = makeElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function tintOf({ tint }: VoxelMaterialLook): readonly number[] {
  return tint ?? [1, 1, 1];
}

/** Fills the picture with the texture made smaller, each colour multiplied by the tint. */
function tintedTexture(picture: ImageData, texture: DecodedTexture, tint: readonly number[]): ImageData {
  const { width, height, data } = picture;
  for (let y = 0; y < height; y += 1) {
    const row = Math.floor((y * texture.height) / height) * texture.width;
    for (let x = 0; x < width; x += 1) {
      const from = (row + Math.floor((x * texture.width) / width)) * 4;
      const to = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        data[to + channel] = Math.round((texture.rgba[from + channel] ?? 0) * (tint[channel] ?? 1));
      }
      data[to + 3] = 255;
    }
  }
  return picture;
}
