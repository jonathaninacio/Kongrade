/**
 * Changes a barrel for the AI, as its Properties do.
 */

import type { JsonObject, JsonValue } from "../../../core/formats/json.ts";
import { type JsonFields, numberIn, ownFieldsOf, readThreeNumbers, readYesOrNo } from "../../../core/formats/jsonReaders.ts";
import type { Vector3 } from "../../../core/geometry/vector3.ts";
import { isBarrel, withBarrel, withBarrelToElement } from "../blocks/barrel/barrelBlock.ts";
import { nextBarrels } from "../blocks/barrel/barrelChains.ts";
import { BASE_LEAN_LIMIT, shootsRightAt } from "../blocks/barrel/barrelFlight.ts";
import { BARREL_ARC_LIMITS, barrelOf, type BarrelShot, withAlone, withItself, withTarget, withVisible } from "../blocks/barrel/barrelShot.ts";
import { canLandOn } from "../blocks/barrel/barrelTargets.ts";
import type { ModDocument, ModPlacement } from "../document/modDocument.ts";
import { elementOf, elementOfKind } from "./elements.ts";

/** Gives the place where the player lands on an element. Null when it is not known. */
export type TopOf = (element: ModPlacement) => Vector3 | null;

/**
 * `shootTo` is the id of a barrel or of an element, or null for a place. `nextVisible` changes the barrel that this one
 * shoots to.
 */
export function withBarrelChanged(document: ModDocument, id: JsonValue | undefined, given: JsonObject, topOf: TopOf = () => null): ModDocument {
  const barrel = elementOfKind(document, id, isBarrel, "a Barrel");
  const fields = ownFieldsOf(given);
  const landing = fields.readIfGiven("landing", readThreeNumbers);
  const shot = readShot(barrelOf(barrel), fields, landing);
  return withNextVisible(withAim(document, barrel, shot, { shootTo: given["shootTo"], landing, topOf }), barrel.id, fields);
}

/** The new shot of the barrel, without what it shoots to. */
function readShot(shot: BarrelShot, { readIfGiven }: JsonFields, landing: Vector3 | undefined): BarrelShot {
  const isAlone = readIfGiven("alone", readYesOrNo) ?? shot.alone === true;
  const shootsByItself = readIfGiven("shootsByItself", readYesOrNo);
  const arcHeight = readIfGiven("arcHeight", numberIn(BARREL_ARC_LIMITS));
  const isStraight = readIfGiven("straight", readYesOrNo);
  if (!isAlone && shootsByItself === true) {
    throw new Error("A barrel with its base always waits for the player. shootsByItself is only for a barrel alone (alone: true).");
  }
  if (!isAlone && (arcHeight !== undefined || isStraight === false)) {
    throw new Error("A barrel with its base always shoots in a straight line. arcHeight and straight are only for a barrel alone (alone: true).");
  }
  const changed: BarrelShot = {
    landing: landing ?? shot.landing,
    arcHeight: arcHeight ?? shot.arcHeight,
    fast: readIfGiven("fast", readYesOrNo) ?? shot.fast,
    straight: isStraight ?? shot.straight,
    slow: (readIfGiven("slow", readYesOrNo) ?? shot.slow === true) ? true : undefined,
  };
  return withVisible(withItself(withAlone(changed, isAlone), shootsByItself ?? shot.itself === true), shot.visible === true);
}

interface Aim {
  readonly shootTo: JsonValue | undefined;
  readonly landing: Vector3 | undefined;
  readonly topOf: TopOf;
}

/**
 * The mod with the barrel that shoots there. Without `shootTo`, a new landing is a place. Without both, the barrel
 * keeps its target.
 */
function withAim(document: ModDocument, barrel: ModPlacement, shot: BarrelShot, { shootTo, landing, topOf }: Aim): ModDocument {
  if (shootTo === undefined || shootTo === null) {
    const keepsTarget = shootTo === undefined && landing === undefined;
    return withBarrel(document, barrel.id, withTarget(shot, keepsTarget ? (barrelOf(barrel).to ?? null) : null));
  }
  const target = elementOf(document, shootTo);
  if (isBarrel(target)) {
    refuseNextBarrel(withBarrel(document, barrel.id, withTarget(shot, null)), barrel, shot, target);
    if (landing !== undefined) {
      throw new Error("When shootTo is a barrel, give no landing: DK flies into this barrel.");
    }
    return withBarrel(document, barrel.id, withTarget(shot, { kind: "barrel", id: target.id }));
  }
  if (!canLandOn(target)) {
    throw new Error(`DK cannot land on ${target.label}. shootTo takes a Barrel, a Write block, a model or an element of the game.`);
  }
  const point = landing ?? topOf(target);
  if (point === null) {
    throw new Error(`Without the editor's window, the top of ${target.label} is not known. Give landing too: the point of it where DK lands.`);
  }
  return withBarrelToElement(withBarrel(document, barrel.id, shot), barrel.id, target, point);
}

/** `document` has the barrel with its new shot, and without a target. */
function refuseNextBarrel(document: ModDocument, barrel: ModPlacement, shot: BarrelShot, target: ModPlacement): void {
  if (barrelOf(target).alone !== true) {
    throw new Error(`${target.label} has a base, so DK cannot fly into it. shootTo takes a barrel alone (alone: true).`);
  }
  if (nextBarrels(document, barrel.id).some(({ id }) => id === target.id)) {
    return;
  }
  const isTooLow = !shootsRightAt({ position: barrel.position, barrel: shot }, target.position);
  const reason = isTooLow
    ? `a barrel with its base leans ${BASE_LEAN_LIMIT}° at most, and the next barrel is too low for it`
    : "the chain would come back to it";
  throw new Error(`${barrel.label} cannot shoot into ${target.label}: ${reason}.`);
}

/** The mod where the next barrel is visible from the start, or not. */
function withNextVisible(document: ModDocument, id: string, { readIfGiven }: JsonFields): ModDocument {
  const isVisible = readIfGiven("nextVisible", readYesOrNo);
  if (isVisible === undefined) {
    return document;
  }
  const { to } = barrelOf(elementOf(document, id));
  if (to?.kind !== "barrel") {
    throw new Error("nextVisible is only for a barrel that shoots into another one. Give shootTo, the id of a barrel.");
  }
  return withBarrel(document, to.id, withVisible(barrelOf(elementOf(document, to.id)), isVisible));
}
