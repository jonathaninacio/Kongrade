/**
 * Two kinds of areas as large as the whole mod. The player is always inside, so such an area works as soon as it is
 * there, and stops as soon as it is gone.
 */

import { readsSwitch, vectorFields, writesSwitch, writtenBoolean, type WrittenFields, writtenInteger } from "../../../../core/bnzon/writtenValues.ts";
import { dataNumber } from "../../../../core/formats/numbers.ts";
import { AREA_METRES } from "../../../../core/geometry/areaUnit.ts";
import { mapVector } from "../../../../core/geometry/vector3.ts";
import type { SceneForGame } from "../../scripts/sceneOfScript.ts";
import type { SwitchRef } from "./scriptDraft.ts";
import { CAMERA_ZONE_MODEL, KEEP_ON_AREA_MODEL } from "./scriptObjects.ts";
import { cameraZoneOf, type ScriptBlockInput, type ScriptRun, type ScriptWorld } from "./scriptRun.ts";

/** How long the camera takes to arrive, in frames. It is the slower of the two times that the game often uses. */
export const CAMERA_ZONE_ARRIVAL = 30;

/** An area whose switch is on while it is there. */
interface PresenceZone {
  readonly seed: string;
  readonly comment: string;
  /** What the area does when `turnedOnBy` turns on. */
  readonly does: "appears" | "leaves";
  readonly turnedOnBy: SwitchRef;
}

/** Makes an area that appears or leaves with a switch, and gives the switch that is on while it is there. */
export function presenceSwitch({ draft, world }: ScriptRun, zone: PresenceZone): SwitchRef {
  const { seed, comment, does, turnedOnBy } = zone;
  const isThere = draft.newSwitch({ seed: `${seed}/on`, saved: false, comment: `${comment} (player inside)` });
  const link = does === "appears" ? "Appear" : "Kill";
  draft.addObject(KEEP_ON_AREA_MODEL, seed, world.center, {
    comment: `MOD: ${comment}`,
    ...worldScale(world),
    "Links.SwitchAreaOn": writesSwitch(isThere.seed),
    [`Links.Switch${turnedOnBy.saved ? "Save" : ""}${link}`]: readsSwitch(turnedOnBy.seed),
  });
  return isThere;
}

/** Makes the area that shows the camera of a script. */
export function addCameraZone({ draft, world }: ScriptRun, block: ScriptBlockInput, shows: SceneForGame): void {
  const set = { comment: `MOD: ${block.label}, its camera`, ...worldScale(world) };
  draft.addObject(CAMERA_ZONE_MODEL, cameraZoneOf(block), world.center, set, {
    camera: { lookAt: draft.point(shows.lookAt), angleH: dataNumber(shows.angleH), angleV: dataNumber(shows.angleV), distance: dataNumber(shows.distance) },
    cameraSet: {
      // The camera of the copy itself.
      "": {
        "Param.CameraStartInterpoleParam.InterpoleStep": writtenInteger(CAMERA_ZONE_ARRIVAL),
        "Param.IsPrefabCamera": writtenBoolean(false),
      },
    },
  });
}

function worldScale(world: ScriptWorld): WrittenFields {
  return vectorFields("Scale", mapVector(world.size, (side) => side / AREA_METRES));
}
