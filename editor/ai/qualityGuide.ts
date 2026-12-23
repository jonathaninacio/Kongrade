/**
 * The level of work expected by default from an AI that uses the editor's MCP server (left
 * alone, one made a map of bare slabs, with two languages out of seventeen and a return cannon off its axis). Three places, because an AI app
 * may cut long instructions: `QUALITY_SHORT` in the server's instructions, `QUALITY_GUIDE` with the answer of new_mod and
 * open_mod, and `workReview` with the answer of check: what can be measured in the mod itself.
 *
 * These are directives, not a power: nothing here changes the mod or refuses anything. The user's own words come first.
 */

import { GAME_LANGUAGES } from "../viewer/gameTexts.ts";
import { SCRIPT_KEY, SCRIPT_NAME } from "../viewer/scriptBlock.ts";
import { DEATH_ZONE_KEY, SURVIVE_ZONE_KEY } from "../viewer/dangerZone.ts";
import { TRIGGER_AREA_KEY } from "../viewer/triggerArea.ts";

export const QUALITY_SHORT =
  "EXPECTED WORK, unless the user asks for less: a finished map a player would enjoy, never a trial of the tools. A theme and a path; a large map with natural land (no shape a player would recognise as a cylinder, a ball or a slab), things to do and things hidden everywhere, and the game's own 3D models (list_catalogue) for the details, never voxel blocks only; every text truly translated in all 17 languages; every block, script and region named as explicitly as possible (set_block name, set_script name); the return cannon on the ground exactly under the arrival tunnel (same x and z), or nobody can go back up. new_mod and open_mod give the full list (expected): follow it, then run check and fix its review before saying it is done.";

export const QUALITY_GUIDE: readonly string[] = [
  "The user's own words come first. Without them, this is the level expected: a finished map, not a trial of the tools.",
  "SIZES: 1 unit of scale is 10 m for the blocks, the water and the boxes (scale [4, 1, 2] is 40 x 10 x 20 m), centred on their place. Other copies: scale 1 is the game's own size. add_element places a card as a click does (a block or a water stands on or under the point): read the real place with describe_mod, then transform_element.",
  "PLAN: first choose a theme and the player's path (landing, a goal in sight, two or three different challenges, rewards on the way, the exit), and tell it to the user in a few lines.",
  "SIZE: large, 400 m or more across, with several different places to explore, not one scene. Stretch the world limit around all of it (set_world_limit: the invisible wall the player cannot pass, the death zone that catches his falls, the World mood, the floor area and the map border).",
  "LAND: natural shapes. A flattened ball, a cylinder or a box that shows is a fault. First look for the game's own terrain pieces (list_map_elements, kind Piece: islands, cliffs, beaches, caves, arches) and capture them; use blocks to join and complete them, several overlapping at different heights and angles, tilted in every direction, with the noises of set_block's relief (perlin for soft hills, worley for broken rock, value for sand; strength 4 or 8 and size 13 to 32 on a big block, 1 or 2 on a small one), an uneven edge and an underside that looks like a floating island or rock. Three to five materials that go together, chosen with list_materials.",
  "GRASS ON ROCKS: never a green block, always a material rain (builtin:CustomRain, set_material a grass, set_rain), as the game does: behaviour paint, interval 1, width 3, height 3, slopeLimit 45, so that the grass takes the rock's shape and stops at its steep sides. For a wide meadow with a torn edge: shape cylinder, interval 2 with jitter 2, width 4 with jitter 2. Its area goes from just under the rocks' tops to above them; a target (the rock's material) keeps it off the sand. The same for moss, sand or snow that lies on something.",
  "CAVES: an Erase block cuts every Write block of the mod, also one placed in the hole afterwards, and never a copied piece of the game: in a cave, put objects, not blocks. A block wholly inside an Erase block is erased whole, and a script that waits for it to break never goes on (check warns about it: erasedBlock).",
  "GAME ASSETS: never a world of voxel blocks only. The blocks make the land; the life and the details come from the game's own 3D models, the cards of list_catalogue (trees, flowers, rocks, crates, signs, lamps, animals): several different ones in every area the player sees. Look at each card with show_pictures before placing it. When the catalogue has too little for the theme, go and get more yourself from the game's maps: open_map, list_map_elements, show_pictures, capture_elements (with the editor open; without it, tell the user which kinds to capture).",
  "DECOR: what the theme calls for, in groups, turned and sized differently, resting on the ground, around the path and never on it.",
  "THINGS TO DO: several kinds, spread over the whole map: things to break, throw, ride, launch from, open or climb, enemies or a challenge, gold to dig. An area with only decor is not finished.",
  "HIDDEN THINGS: at least one secret in every area, off the path: a closed room to dig into, a cave behind a wall or under the water, a ledge seen from one place only; each with a reward, and a small hint (a crack, gold showing, a character's line).",
  "ARRIVAL: solid, clear ground under the arrival tunnel, the whole landing box wide.",
  "RETURN CANNON: on the ground EXACTLY under the arrival tunnel (the same x and z): it shoots straight up through the tunnel; anywhere else, going back up to the layer above is impossible. Nothing between it and the tunnel.",
  "EXIT: at the end of the path, its ring at the ground's surface, nothing on it.",
  "BANANAS: each one reachable, each one asking for something different (climb, dig, swim, find), with a name of its own that gives a hint.",
  "CHARACTERS: a reason to be there, facing the player's path, a line that helps or amuses.",
  "TEXTS: every line and every name in all 17 languages, translated naturally, not word for word; the easiest is export_texts, then import_texts, one element at a time. Never leave a language empty.",
  "MOOD: a World mood preset that fits the theme, when one does.",
  "NAMES: name everything as explicitly as possible, so that the user and the next AI read the map without opening each element: every Write / Erase / Dig block (set_block name: what it is and where, \"Scaffold, level 2, side facing the tree\", never \"Cube Write\"), every Script block (set_script name: what it does, \"Statue rises when all bananas are taken\", never \"Script\"), every region. A script then reads as a sentence.",
  "BEFORE SAYING IT IS DONE: describe_mod and check, fix what their review says, then tell the user plainly what is not finished, not seen or not tested in game.",
];

/**
 * How far the return cannon may stand from the arrival tunnel's axis, a vertical line (m). Every sublayer that worked in
 * game had it there (0.4 m aside); beside it, its shot hits the rock around the tunnel.
 */
const CANNON_ASIDE = 2;

type Json = Record<string, unknown>;
const record = (value: unknown): Json => (typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Json) : {});
const numbers = (value: unknown): readonly number[] => (Array.isArray(value) ? value.filter((part): part is number => typeof part === "number") : []);

/** The languages a text misses; none when no language has it (a line left unused) or when the game's own are kept. */
function missingLanguages(texts: unknown): readonly string[] {
  const given = record(texts);
  const filled = GAME_LANGUAGES.filter((language) => typeof given[language] === "string" && given[language] !== "");
  return filled.length === 0 ? [] : GAME_LANGUAGES.filter((language) => !filled.includes(language));
}

/** What can be measured of the directives in the open mod (describe_mod's answer), as sentences; empty when all is well. */
export function workReview(described: object): string[] {
  const mod = described as Json;
  const elements = Array.isArray(mod["elements"]) ? mod["elements"].map(record) : [];
  const review: string[] = [];
  for (const element of elements) {
    const name = `${String(element["name"])} (${String(element["id"])})`;
    for (const [field, what] of [["bananaName", "banana"], ["checkpointName", "checkpoint"]] as const) {
      const missing = missingLanguages(element[field]);
      if (missing.length > 0) {
        review.push(`${name}: its ${what} name misses ${missing.length} of ${GAME_LANGUAGES.length} languages (${missing.join(", ")}).`);
      }
    }
    const dialogue = record(element["dialogue"]);
    for (const line of Array.isArray(dialogue["lines"]) ? dialogue["lines"].map(record) : []) {
      const lacking = missingLanguages(line["texts"]);
      if (lacking.length > 0) {
        review.push(`${name}: its line ${String(line["key"])} misses ${lacking.length} of ${GAME_LANGUAGES.length} languages (${lacking.join(", ")}).`);
      }
    }
    const given = missingLanguages(dialogue["bananaName"]);
    if (given.length > 0) {
      review.push(`${name}: the name of the banana it gives misses ${given.length} of ${GAME_LANGUAGES.length} languages (${given.join(", ")}).`);
    }
  }
  // Names left automatic ("Cube Write", "Script"): every block and script must be named explicitly.
  const unnamed = elements.filter((element) => {
    const label = String(element["name"]);
    const block = record(element["block"]);
    const automatic = typeof block["form"] === "string" && typeof block["effect"] === "string" && label.toLowerCase() === `${block["form"]} ${block["effect"]}`;
    return automatic || (element["card"] === SCRIPT_KEY && label === SCRIPT_NAME) || (element["card"] === TRIGGER_AREA_KEY && /^Trigger area \d+$/.test(label)) || ((element["card"] === DEATH_ZONE_KEY || element["card"] === SURVIVE_ZONE_KEY) && /^(Death|Survive) zone \d+$/.test(label));
  });
  if (unnamed.length > 0) {
    review.push(`Elements with their automatic name, to name explicitly (set_block name, set_script name, rename): ${unnamed.map((element) => String(element["id"])).join(", ")}.`);
  }
  const bare = elements.filter((element) => {
    const block = record(element["block"]);
    return block["effect"] === "write" && block["form"] === "cube" && typeof block["rounding"] !== "number" && typeof block["relief"] !== "object";
  });
  if (bare.length > 0) {
    review.push(`Bare cubes, with neither rounding nor relief (set_block): ${bare.map((element) => String(element["id"])).join(", ")}.`);
  }
  const arrival = record(record(mod["tunnels"])["arrival"]);
  const [ax, , az] = numbers(arrival["position"]);
  for (const cannon of elements.filter((element) => element["card"] === "builtin:ReturnCannon")) {
    const [x, , z] = numbers(cannon["position"]);
    if (ax === undefined || az === undefined || x === undefined || z === undefined) {
      continue;
    }
    const aside = Math.hypot(x - ax, z - az);
    if (aside > CANNON_ASIDE) {
      review.push(`Return cannon (${String(cannon["id"])}): ${Math.round(aside)} m from the arrival tunnel's axis. It must stand exactly under the tunnel (x ${ax}, z ${az}), or nobody can go back up.`);
    }
  }
  return review;
}
