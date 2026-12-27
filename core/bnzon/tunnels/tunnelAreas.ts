/**
 * The areas of an open exit tunnel. Two of them keep DK in the middle of the tube and away from the death zones. The
 * third one makes the tube dark.
 */

import { dataNumber } from "../../formats/numbers.ts";
import { AREA_METRES } from "../../geometry/areaUnit.ts";
import { copyOfGameObject, type GameObject } from "../writtenCopies.ts";
import type { WrittenCopyObject, WrittenOperation } from "../writtenOperations.ts";
import { turnAndSize, writtenFloat, writtenInteger, writtenPoint } from "../writtenValues.ts";
import { destinationOf, type ExitTunnel, heightOf, TUNNEL_RECIPE_STAGE } from "./exitTunnel.ts";
import { SEAL_THICKNESS, STONE_THICKNESS } from "./tunnelPieces.ts";

/** The two areas of the Rhinodrome's own exit that go along the tube, and how far they go above its ring. */
const TUBE_AREAS = [
  { area: { map: TUNNEL_RECIPE_STAGE, list: "AreaList", id: "49b0229a-2173-4c4f-8e93-7f03afddbd0d" }, name: "death-zone protection" },
  { area: { map: TUNNEL_RECIPE_STAGE, list: "AreaList", id: "f6745d84-dd65-44c1-8d39-3f291cfa18dd" }, name: "centred fall" },
] as const;
const TUBE_AREAS_ABOVE = 3;

/** The width and the height of a round area at scale 1, in metres. */
export const ROUND_AREA_METRES = 5;

/** The name of the dark mood of the tunnels. The first tunnel adds it to the moods of the Rhinodrome. */
const TUNNEL_ENVIRONMENT_PROFILE = "KgTunnel";
/** The dark mood of the game that it is made from. `kinds` leaves out one of its files, which the desert also uses. */
const TUNNEL_MOOD = {
  environment: "RaceLevel",
  fromEnvironment: "DesertLevel",
  profile: "DesertLevel01Black",
  kinds: ["bprojgfxbase", "baglblm", "bagldof"],
} as const;
/** The area of the game that gives a mood to a place. */
const MOOD_AREA: GameObject = { map: "BranchLevelStage", list: "AreaList", id: "cd972e5d-a9e9-4510-8184-25a5a5d26249" };
/**
 * How far the dark mood stays from the two ends of the tube, in metres. Otherwise a camera that passes near the
 * entrance goes dark. In a short tube, the middle half stays dark.
 */
const TUNNEL_MOOD_INSET = 15;
/** How many frames the mood takes to come and to go. The game uses 60, which looks abrupt here. */
const MOOD_FADE_FRAMES = 180;
/** Above the floor areas, whose priority is their rank. */
const MOOD_PRIORITY = 100;

export function areaOperations(exit: ExitTunnel): WrittenOperation[] {
  return [
    ...TUBE_AREAS.map(({ area, name }) => tubeAreaCopy(exit, area, name)),
    ...(exit.isFirst ? [{ operation: "useEnvironmentProfile", name: TUNNEL_ENVIRONMENT_PROFILE, ...TUNNEL_MOOD } as const] : []),
    moodCopy(exit),
  ];
}

/** A round area of the game, along the whole tube. */
function tubeAreaCopy(exit: ExitTunnel, area: GameObject, name: string): WrittenCopyObject {
  const { position, radius } = exit.tunnel;
  const width = radius / ROUND_AREA_METRES;
  const height = dataNumber((heightOf(exit) + TUBE_AREAS_ABOVE) / ROUND_AREA_METRES);
  return copyOfGameObject(area, destinationOf(exit), `${exit.seed}/${name.replaceAll(" ", "-")}`, writtenPoint([position[0], exit.bottom, position[2]]), {
    Links: {},
    comment: `MOD: Tunnel OUT ${name}`,
    ...turnAndSize([0, 0, 0], [width, height, width]),
  });
}

/** The area around the tube that gives it its dark mood. */
function moodCopy(exit: ExitTunnel): WrittenCopyObject {
  const { position, radius } = exit.tunnel;
  const inset = Math.min(TUNNEL_MOOD_INSET, heightOf(exit) / 4);
  const height = heightOf(exit) - 2 * inset;
  const width = dataNumber((2 * (radius + STONE_THICKNESS + SEAL_THICKNESS)) / AREA_METRES);
  const middle = writtenPoint([position[0], dataNumber(exit.bottom + inset + height / 2), position[2]]);
  return copyOfGameObject(MOOD_AREA, destinationOf(exit), `${exit.seed}/mood`, middle, {
    Links: {},
    comment: "MOD: Tunnel OUT mood (dark and misty)",
    EnvName: TUNNEL_ENVIRONMENT_PROFILE,
    EnvObjSetIndex: writtenInteger(0),
    Priority: writtenInteger(MOOD_PRIORITY),
    InterpolationFrame: writtenFloat(MOOD_FADE_FRAMES),
    ...turnAndSize([0, 0, 0], [width, dataNumber(height / AREA_METRES), width]),
  });
}
