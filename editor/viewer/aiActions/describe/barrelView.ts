/**
 * What the AI reads of a barrel. The names are those that `set_barrel` takes.
 */

import { roundTo, SHOWN_DECIMALS } from "../../../../core/formats/numbers.ts";
import type { Vector3 } from "../../../../core/geometry/vector3.ts";
import { withoutUndefined } from "../../../../core/objects.ts";
import { barrelReach, flightOf } from "../../blocks/barrel/barrelFlight.ts";
import { barrelOf } from "../../blocks/barrel/barrelShot.ts";
import type { ModDocument, ModPlacement } from "../../document/modDocument.ts";
import { placementWithId } from "../../document/placementList.ts";

const LEAN_DECIMALS = 1;

export type BarrelView = {
  readonly landing: Vector3;
  /** Only for a barrel alone. */
  readonly arcHeight?: number;
  readonly straight?: boolean;
  /** Only for a barrel on its base: how many degrees it leans. */
  readonly leans?: number;
  readonly fast: boolean;
  readonly slow?: boolean | undefined;
  readonly alone?: true | undefined;
  /** The id of the barrel or of the element that it shoots to. Null for a place. */
  readonly shootTo: string | null;
  /** Only when it shoots into a barrel. */
  readonly nextVisible?: boolean;
  readonly shootsByItself: boolean;
  /** How far it shoots, in metres. */
  readonly distance: number;
  readonly rise: number;
};

export function barrelView(document: ModDocument, placement: ModPlacement): BarrelView {
  const { to, itself, arcHeight, straight, fast, slow, alone } = barrelOf(placement);
  const { landing, lean } = flightOf(placement);
  const { distance, rise } = barrelReach(placement);
  const next = to?.kind === "barrel" ? placementWithId(document, to.id) : undefined;
  return withoutUndefined<BarrelView>({
    landing,
    ...(alone === true ? { arcHeight, straight } : { leans: roundTo(lean, LEAN_DECIMALS) }),
    fast,
    slow,
    alone,
    shootTo: to?.id ?? null,
    ...(next === undefined ? {} : { nextVisible: barrelOf(next).visible === true }),
    shootsByItself: itself === true,
    distance: roundTo(distance, SHOWN_DECIMALS),
    rise: roundTo(rise, SHOWN_DECIMALS),
  });
}
