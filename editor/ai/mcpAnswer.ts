/**
 * What a tool answers, in the parts that an AI app reads: a text, then each picture under its name.
 */

import { isJsonList, isJsonObject, type JsonObject, type JsonValue } from "../../core/formats/json.ts";

export type AnswerPart = { readonly type: "text"; readonly text: string } | { readonly type: "image"; readonly data: string; readonly mimeType: string };

const PICTURE_DATA = /^data:(image\/[a-z]+);base64,(.+)$/s;

/**
 * The pictures of an answer are `AiPicture` values (editor/viewer/aiActions/pictures.ts). They come through the link as
 * JSON.
 */
export function answerParts({ pictures, ...rest }: JsonObject): AnswerPart[] {
  const onlyPictures = pictures !== undefined && Object.keys(rest).length === 0;
  return [
    ...(onlyPictures ? [] : [textPart(JSON.stringify(rest, null, 2))]), //
    ...(isJsonList(pictures) ? pictures.flatMap(pictureParts) : []),
  ];
}

function pictureParts(picture: JsonValue): AnswerPart[] {
  if (!isJsonObject(picture)) {
    return [];
  }
  const { of, name, image, size, seen } = picture;
  const metres = isJsonList(size) ? `, ${size.map(rounded).join(" x ")} m (width, height, depth)` : "";
  const title = `${String(name)} (${String(of)})${metres}`;
  const [, mimeType, data] = (typeof image === "string" ? PICTURE_DATA.exec(image) : null) ?? [];
  if (mimeType === undefined || data === undefined) {
    return [textPart(`${title}: no picture`)];
  }
  return [textPart(`${title}, ${typeof seen === "string" ? seen : "seen from all around"}:`), { type: "image", data, mimeType }];
}

function textPart(text: string): AnswerPart {
  return { type: "text", text };
}

function rounded(value: JsonValue): number {
  return Math.round(Number(value) * 10) / 10;
}
