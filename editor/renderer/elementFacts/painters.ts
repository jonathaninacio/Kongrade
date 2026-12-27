/**
 * The rains that paint a piece of terrain, each on a line that selects the rain.
 */

import { placedBox } from "../../../core/geometry/affine.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { type PainterCandidate, paintersOf } from "../../viewer/bake/piecePainters.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { rainfallAreaOf, readRainfall } from "../../viewer/rain/rainfall.ts";
import { currentJobs } from "../create/bakeJobs.ts";
import { modState } from "../create/modState.ts";
import { selectCopy } from "../create/selectElement.ts";
import { mapState } from "../map/mapState.ts";
import { pieceBoxes, pieceMaterialNames } from "../scene/drawnElements.ts";
import { text } from "../strings.ts";
import { objectLink } from "../window/objectLink.ts";

/** The rains of the map that paint one of its pieces. Null for an element that is not a piece, or not read yet. */
export function mapPainters(object: SceneObject): HTMLElement[] | null {
  const piece = object.pieceGeometry;
  const box = piece === null ? undefined : pieceBoxes.get(piece);
  if (piece === null || box === undefined) {
    return null;
  }
  const rains = (mapState.current?.objects ?? []).flatMap((other): PainterCandidate<SceneObject>[] => {
    const rainfall = readRainfall(other);
    const area = rainfall === null ? null : rainfallAreaOf(other);
    return rainfall === null || area === null ? [] : [{ rain: other, area, target: rainfall.target, material: rainfall.material }];
  });
  return paintersOf(placedBox(box, object), pieceMaterialNames.get(piece) ?? [], rains).map((rain) => objectLink(rain, "· "));
}

/** The rains of the mod that paint a copied piece, as its preview paints them. */
export function modPainters(placement: ModPlacement, piece: string | null): HTMLElement[] | null {
  const box = piece === null ? undefined : pieceBoxes.get(piece);
  const job = currentJobs().find(({ placementId }) => placementId === placement.id);
  if (piece === null || box === undefined || job === undefined) {
    return null;
  }
  const rains = job.rainfalls.map((rain) => ({ rain, area: rain, target: rain.target, material: rain.material }));
  const slots = (pieceMaterialNames.get(piece) ?? []).map((slot) => placement.materials?.[slot] ?? slot);
  return paintersOf(placedBox(box, job.placement), slots, rains).map(modRainLine);
}

function modRainLine({ seed, material, target }: { readonly seed: string; readonly material: string; readonly target: string | null }): HTMLElement {
  // The seed of a rain begins with the Id of its copy, then "/".
  const [copyId = seed] = seed.split("/");
  const copy = modState.modDocument?.placements.find(({ id }) => id === copyId);
  const line = makeElement("div", `· ${copy?.label ?? copyId} (${copyId}) · ${material} ${text.paintedBy.on} ${target}`, "link");
  line.addEventListener("click", () => selectCopy(copyId));
  return line;
}
