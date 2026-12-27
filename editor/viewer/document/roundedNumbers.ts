/**
 * Rounds the numbers of a mod. A place in metres is then exact to a millimetre.
 *
 * What is already rounded stays the same object. The history of the editor compares the objects, so nothing changes for
 * it.
 */

import { dataNumber } from "../../../core/formats/numbers.ts";
import { mapVector, type Vector3 } from "../../../core/geometry/vector3.ts";
import { withFields } from "../../../core/objects.ts";
import type { ModDocument, ModPlacement, Tunnel } from "./modDocument.ts";

export function withRoundedNumbers(document: ModDocument): ModDocument {
  const placements = roundedPlacements(document.placements);
  return document.kind === "sublayer"
    ? withFields(document, { placements, arrival: roundedTunnel(document.arrival), exit: roundedTunnel(document.exit) })
    : withFields(document, { placements });
}

function roundedPlacements(placements: readonly ModPlacement[]): readonly ModPlacement[] {
  const rounded = placements.map(roundedPlacement);
  return rounded.every((placement, index) => placement === placements[index]) ? placements : rounded;
}

function roundedPlacement(placement: ModPlacement): ModPlacement {
  const { position, rotation, scale, barrel, lookAt } = placement;
  return withFields(placement, {
    position: roundedVector(position),
    rotation: roundedVector(rotation),
    scale: roundedVector(scale),
    barrel: barrel === undefined ? undefined : withFields(barrel, { landing: roundedVector(barrel.landing) }),
    lookAt: lookAt === undefined ? undefined : roundedVector(lookAt),
  });
}

function roundedTunnel(tunnel: Tunnel): Tunnel {
  return withFields(tunnel, { position: roundedVector(tunnel.position), direction: dataNumber(tunnel.direction) });
}

function roundedVector(vector: Vector3): Vector3 {
  const rounded = mapVector(vector, dataNumber);
  return rounded.every((value, axis) => value === vector[axis]) ? vector : rounded;
}
