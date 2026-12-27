/**
 * The characters of the game, offered in the catalogue once they are read from the user's game.
 */

import * as THREE from "three";
import type { AssetPicture } from "../../viewer/catalogue/capturedAsset.ts";
import { GAME_NPCS, type GameNpc } from "../../viewer/characters/gameNpcList.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import type { ObjectModelPart } from "../../viewer/gameModels/modelTypes.ts";
import { capturedAsObject } from "../create/modElements.ts";
import { modState } from "../create/modState.ts";
import { modelPartGeometry } from "../scene/geometries.ts";
import { modelOfObject, partLookOf, texturedModelMaterial } from "../scene/modelLooks.ts";
import { renderer } from "../scene/scene3d.ts";
import { text } from "../strings.ts";
import { statusText } from "../window/pageElements.ts";
import { errorText } from "../window/statusLine.ts";
import { api } from "../window/viewerApi.ts";
import { cataloguePanel } from "./catalogueCards.ts";
import { readyMaterial } from "./pictureParts.ts";
import { type PicturePart, turnaroundPicture } from "./turnaroundPicture.ts";

/**
 * Reads the characters of the category "NPCs" when it is opened. The ones already kept on the computer show at once.
 * The other ones are read from the game, one after the other, then kept.
 */
export async function readGameNpcs(): Promise<void> {
  if (modState.gameNpcsState !== "unread") {
    return;
  }
  modState.gameNpcsState = "reading";
  try {
    modState.gameNpcs = await api.keptGameNpcs();
    if (modState.gameNpcs.length > 0) {
      modState.gameNpcsState = "read";
      cataloguePanel.setCharacters(modState.gameNpcs, modState.gameNpcs.length);
      return;
    }
    for (const [index, { unit }] of GAME_NPCS.entries()) {
      statusText.textContent = text.gameNpcs.reading(index + 1, GAME_NPCS.length);
      const npc = await api.gameNpc(unit);
      if (npc !== null) {
        modState.gameNpcs = [...modState.gameNpcs, { ...npc.asset, picture: await gameNpcPicture(npc) }];
        cataloguePanel.setCharacters(modState.gameNpcs, GAME_NPCS.length);
      }
    }
    modState.gameNpcsState = "read";
    cataloguePanel.setCharacters(modState.gameNpcs, modState.gameNpcs.length);
    statusText.textContent = text.gameNpcs.ready(modState.gameNpcs.length);
    await api.keepGameNpcs(modState.gameNpcs);
  } catch (error: unknown) {
    statusText.textContent = errorText(error);
    if (modState.gameNpcsState === "reading") {
      // When the category opens again, the work starts again.
      modState.gameNpcsState = "unread";
    }
  }
}

/** The picture of a character, with the textures of the game. Null when there is nothing to draw. */
async function gameNpcPicture({ asset, body }: GameNpc): Promise<AssetPicture | null> {
  const { element, stage } = asset;
  if (element.modelName === null) {
    return null;
  }
  const object = capturedAsObject(element, { pieceGeometry: null, piecePrimitive: null, modelName: element.modelName, voxelNpc: body !== null });
  const model = await modelOfObject(object, stage);
  const parts = await Promise.all(model.parts.map((part) => picturePart(part, object)));
  const picture = turnaroundPicture(renderer, parts);
  parts.forEach(({ geometry }) => geometry.dispose());
  return picture;
}

async function picturePart(part: ObjectModelPart, object: SceneObject): Promise<PicturePart> {
  const look = partLookOf(part);
  const material = look.gameMaterial === null ? await texturedModelMaterial({ look, object }, "scene") : await readyMaterial(look.gameMaterial);
  return { geometry: modelPartGeometry(part), material, matrix: new THREE.Matrix4(), lines: false };
}

/** Runs once, when the window opens. */
export function setUpGameCharacters(): void {
  cataloguePanel.setCharacters(modState.gameNpcs, GAME_NPCS.length);
}
