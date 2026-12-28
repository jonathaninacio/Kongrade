/**
 * Reads a mod from a session file. A session can come from anyone, so everything in it is checked. An error says where
 * the problem is.
 *
 * Older sessions can miss some parts. The mod then gets them as a new mod has them.
 */

import type { JsonValue } from "../../../../core/formats/json.ts";
import {
  fieldsOf,
  filledTextUpTo,
  type JsonFields,
  listOf,
  numberIn,
  oneOf,
  orNull,
  readNumber,
  readThreeNumbers,
  textLike,
  wholeNumberIn,
} from "../../../../core/formats/jsonReaders.ts";
import { requireJsonObject } from "../../../../core/formats/readJson.ts";
import { withoutUndefined } from "../../../../core/objects.ts";
import type { CatalogueAsset } from "../../catalogue/capturedAsset.ts";
import { readModAsset } from "../../catalogue/readAsset.ts";
import { withOtherScenarios } from "../gameLayer.ts";
import { type GameLayerDocument, type ModDocument, type ModSwitch, type SublayerDocument, SWITCH_NAME_MAX, type Tunnel } from "../modDocument.ts";
import { withNeededParts } from "../newMod.ts";
import { readId } from "./commonReaders.ts";
import { readImportedModels } from "./readImportedModels.ts";
import { readModInfo } from "./readModInfo.ts";
import { readPlacement } from "./readPlacement.ts";

const DOCUMENT_KINDS = ["sublayer", "gameLayer"] as const;
const MAP_NAME = /^[A-Za-z0-9_]{1,64}$/;
/** The highest number of a scenario or of a sublayer. */
const NUMBER_MAX = 99;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
/** The largest radius of a tunnel, in metres. */
const TUNNEL_RADIUS_MAX = 500;

export function readModDocument(value: JsonValue | undefined, where: string): ModDocument {
  const fields = fieldsOf(value, where);
  return fields.read("kind", oneOf(DOCUMENT_KINDS)) === "sublayer" ? readSublayer(fields) : readGameLayer(fields);
}

function readSublayer(fields: JsonFields): SublayerDocument {
  const { read } = fields;
  const document: SublayerDocument = { kind: "sublayer", arrival: read("arrival", readTunnel), exit: read("exit", readTunnel), ...readParts(fields) };
  return withNeededParts(document, true);
}

function readGameLayer(fields: JsonFields): GameLayerDocument {
  const { read, readIfGiven } = fields;
  const readScenario = wholeNumberIn([1, NUMBER_MAX]);
  const document: GameLayerDocument = {
    kind: "gameLayer",
    stage: read("stage", textLike(MAP_NAME, "the name of one of the game's maps")),
    scenario: read("scenario", readScenario),
    sublayer: read("sublayer", orNull(wholeNumberIn([0, NUMBER_MAX]))),
    ...readParts(fields),
  };
  return withOtherScenarios(document, readIfGiven("alsoIn", listOf(readScenario)) ?? []);
}

type ModParts = Pick<ModDocument, "id" | "info" | "placements" | "switches" | "models" | "assets">;

/** What the two kinds of mods have. */
function readParts({ read, readIfGiven }: JsonFields): ModParts {
  return withoutUndefined({
    id: readIfGiven("id", textLike(UUID, "the UUID of a mod")) ?? crypto.randomUUID(),
    info: readIfGiven("info", readModInfo),
    placements: read("placements", listOf(readPlacement)),
    switches: readIfGiven("switches", listOf(readSwitch)) ?? [],
    models: readIfGiven("models", readImportedModels),
    assets: readIfGiven("assets", readModAssets),
  });
}

function readTunnel(value: JsonValue | undefined, where: string): Tunnel {
  const { read } = fieldsOf(value, where);
  return { position: read("position", readThreeNumbers), radius: read("radius", readRadius), direction: read("direction", readNumber) };
}

function readRadius(value: JsonValue | undefined, where: string): number {
  const radius = numberIn([0, TUNNEL_RADIUS_MAX])(value, where);
  if (radius === 0) {
    throw new Error(`${where} must be above 0.`);
  }
  return radius;
}

function readSwitch(value: JsonValue | undefined, where: string): ModSwitch {
  const { read } = fieldsOf(value, where);
  return { id: read("id", readId), name: read("name", filledTextUpTo(SWITCH_NAME_MAX)), saved: read("saved", (saved) => saved !== false) };
}

/** The cards that the mod uses, by their key. */
function readModAssets(value: JsonValue | undefined, where: string): Record<string, CatalogueAsset> {
  const entries = Object.entries(requireJsonObject(value, where, "an object (key → asset)"));
  return Object.fromEntries(
    entries.map(([key, item]) => {
      const asset = readModAsset(item);
      if (asset === null || asset.key !== key) {
        throw new Error(`${where}["${key}"] must be an asset captured in View, under its own key.`);
      }
      return [key, asset];
    }),
  );
}
