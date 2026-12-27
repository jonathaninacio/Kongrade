/**
 * The barrels of a mod, and the cannon that takes the player back up. They are copies of barrels of the game
 * (core/bnzon/cannonRecipe.ts).
 */

import { CANNON_PRELOAD, cannonCopies, LONE_BARREL_PRELOAD, loneBarrelCopy, loneBarrelSeed, type ShotSettings } from "../../../core/bnzon/cannonRecipe.ts";
import type { WrittenAddReturnCannon, WrittenCopyObject } from "../../../core/bnzon/writtenOperations.ts";
import { dataNumber } from "../../../core/formats/numbers.ts";
import { type Vector3, vectorFrom } from "../../../core/geometry/vector3.ts";
import { facingOf } from "../blocks/barrel/barrelBlock.ts";
import { lastOfChainFirst } from "../blocks/barrel/barrelChains.ts";
import { type BarrelFlight, flightOf, shootsRightAt } from "../blocks/barrel/barrelFlight.ts";
import { barrelOf } from "../blocks/barrel/barrelShot.ts";
import { gameShotOf } from "../blocks/barrel/shotLine.ts";
import type { ModPlacement } from "../document/modDocument.ts";
import type { PatchDraft } from "./patchDraft.ts";

/**
 * A barrel on a base that leans less than this, in degrees, has the next barrel straight above it. It then stands
 * straight, as in the game.
 */
const UPRIGHT_LEAN = 1;

/** The return cannons. The patcher makes them when it places a sublayer, because they aim at the floor above. */
export function returnCannons(draft: PatchDraft): WrittenAddReturnCannon[] {
  const cannons = draft.isSublayer ? draft.placements.returnCannon : [];
  return cannons.map((cannon) => ({
    operation: "addReturnCannon",
    idSeed: `${cannon.id}/return-cannon`,
    position: draft.point(cannon.position),
    rotationY: dataNumber(cannon.rotation[1]),
  }));
}

/**
 * The barrels. In a chain, the last one is made first, because the game keeps a barrel inside the one that shoots into
 * it.
 */
export function barrels(draft: PatchDraft): WrittenCopyObject[] {
  return lastOfChainFirst(draft.placements.barrel).flatMap((barrel) => barrelCopies(draft, barrel));
}

function barrelCopies(draft: PatchDraft, barrel: ModPlacement): WrittenCopyObject[] {
  const shot = barrelOf(barrel);
  const flight = flightOf(barrel);
  const next = nextBarrel(draft, barrel);
  const isUpright = shot.alone !== true && next !== undefined && flight.lean < UPRIGHT_LEAN;
  const position = draft.relative(barrel.position);
  const facing = dataNumber(facingOf(barrel.position, flight.landing, barrel.rotation[1]));
  const offset: Vector3 = vectorFrom((axis) => flight.landing[axis] - barrel.position[axis]);
  const settings: ShotSettings = {
    ...lineOf(flight, isUpright),
    fast: shot.fast,
    slow: shot.slow === true,
    itself: shot.itself === true,
    ...(next === undefined ? {} : { next }),
  };
  const comment = `MOD: ${barrel.label}`;
  if (shot.alone === true) {
    draft.needsLoaded(LONE_BARREL_PRELOAD);
    return [loneBarrelCopy({ seed: aloneSeed(barrel), position, facing, offset, comment, ...settings }, draft.toMap)];
  }
  draft.needsLoaded(CANNON_PRELOAD);
  const cannon = {
    seed: `${barrel.id}/barrel`,
    position,
    rotationY: facing,
    landing: { offset, facing },
    ...settings,
    lean: isUpright ? undefined : flight.lean,
    comments: { cannon: comment, ground: `${comment}'s ground (keeps it open)` },
  };
  return cannonCopies(cannon, draft.toMap);
}

/** The line of a shot. A cannon that stands straight cannot shoot in a straight line: the game gives it a low arc. */
function lineOf(flight: BarrelFlight, isUpright: boolean): Pick<ShotSettings, "arcHeight" | "straight"> {
  if (isUpright) {
    return { arcHeight: flight.arcHeight, straight: false };
  }
  const { arcHeight, direct } = gameShotOf(flight);
  return { arcHeight, straight: direct };
}

/**
 * The barrel that this one holds: the one that it shoots into. Undefined when it holds none.
 *
 * The game hides a barrel that another one holds, until DK gets into that other one. So a barrel that must be visible
 * is not held: the shot only aims at its exact place.
 */
function nextBarrel(draft: PatchDraft, barrel: ModPlacement): string | undefined {
  const { to } = barrelOf(barrel);
  const target = to?.kind === "barrel" ? draft.placements.barrel.find(({ id }) => id === to.id) : undefined;
  if (target === undefined) {
    return undefined;
  }
  const { alone, visible } = barrelOf(target);
  const isHeld = alone === true && visible !== true && shootsRightAt(barrel, target.position);
  return isHeld ? loneBarrelSeed(aloneSeed(target)) : undefined;
}

const aloneSeed = (barrel: Pick<ModPlacement, "id">): string => `${barrel.id}/barrel-alone`;
