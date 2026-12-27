/**
 * The tools for the Properties of the blocks that the editor makes itself.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { withBarrelChanged } from "../aiActions/changeBarrel.ts";
import { withCameraChanged } from "../aiActions/changeCamera.ts";
import { withRainChanged } from "../aiActions/changeRain.ts";
import { withSolidChanged } from "../aiActions/changeSolid.ts";
import { rainTargets } from "../blocks/customRain.ts";
import { isBuiltInCard } from "../catalogue/placeCard.ts";
import type { AiHost } from "./aiHost.ts";
import {
  type AiTool,
  changeElement,
  choices,
  described,
  inputs,
  NUMBER,
  orNull,
  OTHERS_STAY,
  POINT,
  sentences,
  TEXT,
  WHOLE_NUMBER,
  YES_OR_NO,
} from "./aiTool.ts";

export const BLOCK_TOOLS: readonly AiTool[] = [
  {
    name: "set_block",
    description: sentences(
      "Changes the Properties of a Write, Erase or Dig block.",
      OTHERS_STAY,
      "To choose the material of a Write block, use set_material.",
    ),
    inputSchema: inputs(
      {
        id: TEXT,
        name: described(
          TEXT,
          "Its name in the Element list and on the script cards, up to 60 characters. \"\" gives back its automatic name, such as \"Cube Write\".",
        ),
        form: described(
          TEXT,
          sentences(
            "cube, sphere, cylinder, cone, pyramid, wedge, ring or model.",
            "A wedge is a ramp that climbs towards its own -Z.",
            "A ring is flat, and its hole takes 60 % of its width. Use it for a well, a pipe or a rim.",
            "model gives the block the form of a 3D model that the user made in Voxelize.",
          ),
        ),
        model: described(
          TEXT,
          sentences(
            "With form model: the id of one of the models of describe_mod, or the key of a card of list_catalogue that is from My models.",
            "At scale 1, the block has the size of the model.",
          ),
        ),
        effect: described(TEXT, "write adds matter. erase takes every material away. dig takes one material away."),
        sides: described(orNull("integer"), "The number of sides of a cylinder, from 3 to 12. null makes it round."),
        rounding: described(NUMBER, "How round the edges of a cube, a cylinder or a ring are, in metres: 0 to 10, by steps of 0.25."),
        relief: described(
          inputs({
            noise: described(TEXT, "value for soft, round bumps. perlin for rolling waves. worley for broken stone."),
            strength: described(NUMBER, "How high the bumps are, in metres: 0, 1, 2, 4 or 8. 0 makes the block smooth."),
            size: described(NUMBER, "How wide the biggest bumps are, in metres: 4, 5, 6, 8, 10, 13, 16, 20, 25 or 32."),
            seed: described(WHOLE_NUMBER, "0 to 9999. Another number gives another pattern."),
            lowerHalf: described(YES_OR_NO, "true keeps the top smooth. The relief then grows from the middle down to the bottom."),
          }),
          "The bumps on the surface. A block with the form of a model has none.",
        ),
        reliefOn: described(YES_OR_NO, "false makes the block smooth, but keeps the settings of its relief. true shows the relief again."),
        cellSize: described(
          NUMBER,
          "For a Write block: the size of its cells, in metres. It is 0.5, 0.8, 1, 1.2 or 1.5. Small cells show finer details, but make the mod heavier.",
        ),
        material: described(
          TEXT,
          "For a Dig block: the material that it takes away. It is one of the material slots that the Write blocks of the mod use.",
        ),
      },
      ["id"],
    ),
    run: async (host, input) => {
      const offered = (await host.cards()).flatMap((card) => (isBuiltInCard(card) && card.model !== undefined ? [{ key: card.key, model: card.model }] : []));
      return changeElement(host, input, withSolidChanged(host.session.mod(), input["id"], input, offered));
    },
  },
  {
    name: "set_rain",
    description: sentences(
      "Changes the Properties of a custom rain.",
      "Its drops fall from the top of its area, and each one leaves some material on the pieces of the mod.",
      OTHERS_STAY,
      "To choose the material that the rain leaves, use set_material.",
    ),
    inputSchema: inputs(
      {
        id: TEXT,
        shape: described(
          TEXT,
          sentences(
            "The shape of its area: box or cylinder.",
            "The place of a box is its centre. The place of a cylinder is the middle of its base.",
            "When you change the shape, the area stays where it is, so the place changes.",
          ),
        ),
        interval: described(NUMBER, "The distance between two drops, in metres: 0.25 to 20, by steps of 0.25."),
        intervalJitter: described(NUMBER, "How far a drop can fall from its place, at random, in metres: 0 to 20, by steps of 0.25."),
        width: described(NUMBER, "How wide the shape that a drop leaves is, in metres: 0.25 to 20, by steps of 0.25."),
        widthJitter: described(NUMBER, "How much this width changes at random, in metres: 0 to 20, by steps of 0.25."),
        height: described(NUMBER, "How thick the shape that a drop leaves is, in metres, measured across the surface: 0.1 to 10, by steps of 0.1."),
        heightJitter: described(NUMBER, "How much this thickness changes at random, in metres: 0 to 10, by steps of 0.1."),
        slopeLimit: described(
          NUMBER,
          "The steepest surface that gets the drops, in degrees: 0 to 180, by steps of 5. With 90, the walls get them too. With 180, the ceilings too.",
        ),
        seed: described(WHOLE_NUMBER, "0 to 999999. Another number makes the drops fall in other places."),
        behaviour: described(
          TEXT,
          sentences(
            "What the drops do:",
            choices({
              paint: "the surface takes the material",
              onTop: "the material is laid on the surface, as a coat",
              dig: "the drops dig the surface, and cover the hollow with the material",
            }),
          ),
        ),
        digDepth: described(NUMBER, "With behaviour dig: how deep the rain digs, in metres. It is 0.05 to 10, by steps of 0.05."),
        target: described(
          orNull("string"),
          sentences(
            "The only material that the rain falls on, as a material slot. null means any material.",
            "It must be a slot that the pieces or the rains of the mod use.",
            "Another slot is refused, and the answer lists the right ones.",
          ),
        ),
        priority: described(WHOLE_NUMBER, "-100 to 100. The rain with the lowest number is painted first."),
      },
      ["id"],
    ),
    run: setRain,
  },
  {
    name: "set_barrel",
    description: sentences(
      "Changes the Properties of a Barrel (card builtin:Barrel). It shoots DK to a landing point.",
      OTHERS_STAY,
      "transform_element moves the barrel, and its landing stays where it is.",
      "A barrel always faces its landing, so it cannot be turned or stretched.",
      "There are two kinds of barrels: a barrel with its base, and a barrel alone.",
      "A barrel with its base always waits for the player and shoots in a straight line.",
      "It leans 45 degrees at most. So a landing that is too low is raised, and a next barrel that is too low is refused.",
    ),
    inputSchema: inputs(
      {
        id: TEXT,
        landing: described(
          POINT,
          sentences(
            "The place where DK lands, in the frame of the mod. Put it on ground that he can stand on.",
            "Without shootTo, the barrel then shoots to this place.",
          ),
        ),
        arcHeight: described(
          NUMBER,
          sentences(
            "For a barrel alone: how high DK goes, in metres, from 0 to 200.",
            "It is counted from the barrel or from the landing, whichever is higher.",
            "The barrels of the game use 5 to 60.",
            "At the top, DK is almost over the landing. Then he drops to it.",
            "When the landing is lower than the barrel by more than this height, DK goes straight.",
          ),
        ),
        fast: described(YES_OR_NO, "true: DK flies the same way, but quicker."),
        straight: described(YES_OR_NO, "For a barrel alone. true: DK flies in a straight line, however far the landing is."),
        slow: described(
          YES_OR_NO,
          sentences(
            "true: DK slows down at the top of the flight, so the player can choose where to land.",
            "The game only uses it on barrels that shoot upward.",
          ),
        ),
        alone: described(
          YES_OR_NO,
          sentences(
            "true: the barrel is alone and floats in the air. Put it where DK can jump into it.",
            "false: it stands on the ground, and DK climbs on its base to start it.",
          ),
        ),
        shootTo: described(
          orNull("string"),
          sentences(
            "The id of what the barrel shoots to, instead of a place.",
            "It can be another barrel, when that one is alone. DK flies into it, and it shoots him on.",
            "A chain of barrels that comes back to its start is refused.",
            "It can also be an element that DK can land on: a Write block, a model or an element of the game.",
            "He then lands on top of it, over its middle. To choose another point of it, give landing too.",
            "When you move the barrel or the element, the landing follows it.",
            "null goes back to a place, which is where DK lands now.",
          ),
        ),
        nextVisible: described(
          YES_OR_NO,
          sentences(
            "When shootTo is a barrel.",
            "true: this next barrel is there from the start, and DK can also take it on its own.",
            "false: the game hides it until DK gets into the first barrel. This is the default.",
          ),
        ),
        shootsByItself: described(
          YES_OR_NO,
          "For a barrel alone. true: it shoots as soon as DK is inside. false: it waits until the player presses the button.",
        ),
      },
      ["id"],
    ),
    run: setBarrel,
  },
  {
    name: "set_camera",
    description: sentences(
      "Changes the Properties of a camera.",
      OTHERS_STAY,
      "There are three kinds of cameras.",
      "A Camera block (card builtin:Camera) is what the player sees while a script or a conversation shows it.",
      "add_element puts it 25 m away from the point that you give, and it looks at this point.",
      "To show it, use camera in set_script, or kind scene in set_npc_texts. If nothing shows it, it is not exported.",
      "The intro camera of a sublayer has two views, start and end. The game goes from one to the other when DK arrives.",
      "The return camera does the same when a save starts again at the checkpoint of the sublayer.",
      "The picture is 45 degrees high, in 16:9.",
      "Keep everything that the player must see in front of the camera, with nothing between.",
    ),
    inputSchema: inputs(
      {
        id: TEXT,
        view: described(TEXT, "For the intro and return cameras: the view to change, start or end."),
        position: described(
          POINT,
          sentences(
            "The place where the camera stands, in the frame of the mod.",
            "describe_mod gives it, with the distance to what it looks at and how many degrees it looks down.",
          ),
        ),
        looksAt: described(POINT, "The point in the middle of the picture. It is 1 to 1000 m away from the camera."),
        duration: described(WHOLE_NUMBER, "For the intro and return cameras: how long they go from start to end, from 30 to 3600 steps of the game."),
        sameAsIntro: described(
          YES_OR_NO,
          sentences(
            "For the return camera.",
            "true: it shows the view of the intro camera. This is the default.",
            "false: it has a view of its own, which starts as a copy of the intro's.",
          ),
        ),
        name: described(TEXT, "Up to 60 characters. \"\" gives back its automatic name."),
      },
      ["id"],
    ),
    run: (host, input) => changeElement(host, input, withCameraChanged(host.session.mod(), input["id"], input)),
  },
];

function setRain(host: AiHost, input: JsonObject): JsonObject {
  const mod = host.session.mod();
  const targets = rainTargets(mod, (placement) => host.game.pieceSlotsOf(placement));
  return changeElement(host, input, withRainChanged(mod, input["id"], input, targets));
}

function setBarrel(host: AiHost, input: JsonObject): JsonObject {
  return changeElement(host, input, withBarrelChanged(host.session.mod(), input["id"], input, (element) => host.game.topOf(element)));
}
