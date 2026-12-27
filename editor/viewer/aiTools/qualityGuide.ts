/**
 * The level of work that the AI is expected to do, unless the user asks for less. These texts only guide the AI. They
 * change nothing in the mod, and refuse nothing.
 *
 * An AI app can cut long instructions. So the AI is told three times: `QUALITY_SHORT` when it connects, `QUALITY_GUIDE`
 * when it makes or opens a mod, and `workReview.ts` when it checks one.
 */

import { sentences } from "./aiTool.ts";

export const QUALITY_SHORT = sentences(
  "EXPECTED WORK, unless the user asks for less: a finished map that a player would enjoy, never a trial of the tools.",
  "Give it a theme and a path.",
  "Make it large, with natural land. No shape must look like a plain cylinder, ball or slab.",
  "Put things to do and hidden things everywhere.",
  "Never build with voxel blocks only: use the game's own 3D models (list_catalogue) for the details.",
  "Translate every text for real, in all 17 languages.",
  "Name every block, script and region as explicitly as possible.",
  "Put the return cannon on the ground exactly under the arrival tunnel, with the same x and z. If not, nobody can go back up.",
  "new_mod and open_mod give the full list, in expected. Follow it.",
  "Then run check, and fix its review before you say that the map is done.",
);

export const QUALITY_GUIDE: readonly string[] = [
  sentences(
    "The user's own words come first.",
    "Without them, this is the level expected: a finished map, not a trial of the tools.",
  ),
  sentences(
    "SIZES: for the blocks, the water and the boxes, 1 unit of scale is 10 m. So scale [4, 1, 2] is 40 x 10 x 20 m.",
    "Their place is their centre.",
    "For the other copies, scale 1 is the size in the game.",
    "add_element places a card as a click does: it can stand on the point or lie under it.",
    "Read its real place with describe_mod, then use transform_element.",
  ),
  sentences(
    "PLAN: first choose a theme and the path of the player.",
    "A path has a landing, a goal in sight, two or three different challenges, rewards on the way, and the exit.",
    "Tell this plan to the user in a few lines.",
  ),
  sentences(
    "SIZE: make the map large, 400 m or more across. It must have several different places to explore, not one scene.",
    "Stretch the world limit around all of it with set_world_limit.",
  ),
  sentences(
    "LAND: use natural shapes. A flattened ball, a cylinder or a box that shows is a fault.",
    "First look for the pieces of terrain of the game: islands, cliffs, beaches, caves, arches.",
    "Find them with list_map_elements and kind Piece, then capture them.",
    "Use blocks to join and complete these pieces. Let several blocks overlap, at different heights and angles.",
    "Give the blocks a relief with set_block: perlin for soft hills, worley for broken rock, value for sand.",
    "On a big block, use strength 4 or 8 and size 13 to 32. On a small one, use strength 1 or 2.",
    "Make the edge uneven, and make the underside look like rock or like a floating island.",
    "Choose three to five materials that go together, with list_materials.",
  ),
  sentences(
    "GRASS ON ROCKS: never use a green block. Do as the game does, with a rain that paints grass.",
    "Add a builtin:CustomRain, give it a grass with set_material, then use set_rain.",
    "Use behaviour paint, interval 1, width 3, height 3 and slopeLimit 45.",
    "The grass then takes the shape of the rock and stops at its steep sides.",
    "For a wide meadow with a torn edge, use shape cylinder, interval 2, intervalJitter 2, width 4 and widthJitter 2.",
    "The area must start just under the top of the rocks and end above them.",
    "To keep the grass off the sand, give the material of the rock as target.",
    "Do the same for moss, sand or snow that lies on something.",
  ),
  sentences(
    "CAVES: an Erase block cuts every Write block of the mod, even one that you place in the hole afterwards.",
    "It never cuts a copied piece of the game. So put objects in a cave, not blocks.",
    "A block that is wholly inside an Erase block is not in the game at all.",
    "A script that waits for this block to break never goes on. check warns about it, with erasedBlock.",
  ),
  sentences(
    "GAME ASSETS: the blocks make the land. The life and the details come from the game's own 3D models.",
    "They are the cards of list_catalogue: trees, flowers, rocks, crates, signs, lamps, animals.",
    "Put several different ones in every area that the player sees.",
    "Look at each card with show_pictures before you place it.",
    "When the catalogue has too little for the theme, get more from the maps of the game.",
    "Use open_map, list_map_elements, show_pictures, then capture_elements. This needs the editor open.",
    "If it is not open, tell the user which kinds of elements to capture.",
  ),
  sentences(
    "DECOR: choose what the theme calls for. Place it in groups, with different turns and sizes.",
    "It must rest on the ground, around the path and never on it.",
  ),
  sentences(
    "THINGS TO DO: put several kinds of them all over the map.",
    "Let the player break, throw, ride, launch, open and climb things. Add enemies or a challenge, and gold to dig.",
    "An area with only decor is not finished.",
  ),
  sentences(
    "HIDDEN THINGS: put at least one secret in every area, off the path.",
    "It can be a closed room to dig into, a cave behind a wall or under the water, or a ledge that shows from one place only.",
    "Each secret has a reward and a small hint, such as a crack, some gold that shows or the line of a character.",
  ),
  "ARRIVAL: put solid and clear ground under the arrival tunnel, as wide as the whole landing box.",
  sentences(
    "RETURN CANNON: put it on the ground EXACTLY under the arrival tunnel, with the same x and z.",
    "It shoots straight up through the tunnel. Anywhere else, the player cannot go back to the layer above.",
    "Leave nothing between it and the tunnel.",
  ),
  "EXIT: put it at the end of the path. Its ring is at the surface of the ground, with nothing on it.",
  sentences(
    "BANANAS: the player can reach each one, and each one asks for something different: climb, dig, swim, find.",
    "Give each one a name that holds a hint.",
  ),
  "CHARACTERS: each one has a reason to be there, faces the path of the player, and says something that helps or amuses.",
  sentences(
    "TEXTS: write every line and every name in all 17 languages. Translate naturally, not word for word.",
    "The easiest way is export_texts, then import_texts, one element at a time.",
    "Never leave a language empty.",
  ),
  "MOOD: choose a preset of World mood that fits the theme, when there is one.",
  sentences(
    "NAMES: name everything as explicitly as possible.",
    "The user and the next AI must understand the map without opening each element.",
    "With set_block, say what a block is and where: \"Scaffold, level 2, side facing the tree\", never \"Cube Write\".",
    "With set_script, say what a script does: \"Statue rises when all bananas are taken\", never \"Script\".",
    "Name every region too.",
  ),
  sentences(
    "BEFORE YOU SAY THAT IT IS DONE: run describe_mod and check, and fix what the review says.",
    "Then tell the user plainly what is not finished, what you did not look at, and what was not tested in the game.",
  ),
];
