/**
 * Reads the shot of a barrel, from a session or from the AI.
 */

import type { JsonValue } from "../../../../core/formats/json.ts";
import { fieldsOf, filledTextUpTo, numberIn, oneOf, readThreeNumbers, readYesOrNo } from "../../../../core/formats/jsonReaders.ts";
import { withoutUndefined } from "../../../../core/objects.ts";
import { ID_MAX } from "../../document/read/commonReaders.ts";
import { BARREL_ARC_LIMITS, type BarrelShot, type BarrelTarget, withAlone, withItself, withVisible } from "./barrelShot.ts";

const TARGET_KINDS = ["barrel", "element"] as const;

export function readBarrel(value: JsonValue | undefined, where: string): BarrelShot {
  const { read, readIfGiven } = fieldsOf(value, where);
  const isTrue = (name: string): boolean => readIfGiven(name, readYesOrNo) === true;
  const shot: BarrelShot = withoutUndefined({
    landing: read("landing", readThreeNumbers),
    arcHeight: read("arcHeight", numberIn(BARREL_ARC_LIMITS)),
    fast: read("fast", readYesOrNo),
    straight: read("straight", readYesOrNo),
    slow: isTrue("slow") ? true : undefined,
    to: readIfGiven("to", readTarget),
  });
  return withVisible(withItself(withAlone(shot, isTrue("alone")), isTrue("itself")), isTrue("visible"));
}

/** `withBarrelsFollowing` checks later that the target is in the mod. */
function readTarget(value: JsonValue | undefined, where: string): BarrelTarget {
  const { read } = fieldsOf(value, where);
  const kind = read("kind", oneOf(TARGET_KINDS));
  const id = read("id", filledTextUpTo(ID_MAX));
  return kind === "barrel" ? { kind, id } : { kind, id, point: read("point", readThreeNumbers) };
}
