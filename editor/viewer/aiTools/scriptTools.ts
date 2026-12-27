/**
 * The tool for the scripts: chains of events that the player starts.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { withScriptChanged } from "../aiActions/changeScript.ts";
import type { AiHost } from "./aiHost.ts";
import {
  type AiTool,
  changeElement,
  choices,
  described,
  inputs,
  listOf,
  OBJECT,
  orNull,
  OTHERS_STAY,
  sentences,
  TEXT,
  YES_OR_NO,
} from "./aiTool.ts";

export const SCRIPT_TOOLS: readonly AiTool[] = [
  {
    name: "set_script",
    description: sentences(
      "Changes the Properties of a Script block. A script says: when this happens, do that.",
      OTHERS_STAY,
      "A script has the form steps or the form rules.",
      "Steps have one start, then things that happen one after the other.",
      "Rules are independent: each one waits for its own events.",
      "A script made in the Script environment has the form lanes. Here, you can only change its name, remembered, color and camera.",
      "An event is { kind, target }. target is the id of an element of the mod. The kinds of events are:",
      choices({
        taken: "a banana is taken",
        entered: "DK enters a Trigger area (card builtin:TriggerArea)",
        beaten: "an enemy is beaten",
        broken: "a Write block is broken",
        objectBroken: "an object of the game is broken, such as a rock. A crate or a barrel cannot start a script",
        talked: "a conversation with an NPC ends",
        bananas: "several bananas of the mod are taken, in any order and over any number of visits",
      }),
      "bananas has a count and no target: { kind: bananas, count }. Without count, it waits for all of them, even those added later.",
      "An action is { kind, target } too. The kinds of actions are:",
      choices({
        appear: "a copy, a Write block, a banana or an NPC appears. Some enemies are refused, because they can only be there from the start",
        disappear: "it disappears",
        break: "a Write block breaks",
        nextLine: "an NPC says its next line",
      }),
      "A target \"\" is not chosen yet. A wrong target is refused, and the answer lists the right ones.",
      "A list holds 32 items at most.",
    ),
    inputSchema: inputs(
      {
        id: TEXT,
        name: described(TEXT, "1 to 200 characters. Say what the script does."),
        remembered: described(
          YES_OR_NO,
          sentences(
            "true: the script plays only once, and what it did stays after a sublayer reload.",
            "false: at each visit, everything is as at the start, and the script can play again.",
          ),
        ),
        color: described(TEXT, "amber, red, blue, green, purple, pink, teal or white."),
        form: described(TEXT, "steps or rules. Both are kept, so nothing is lost when you change the form."),
        start: described(orNull("object"), "Form steps: the event that starts the script. null: none."),
        steps: described(
          listOf(OBJECT),
          "Form steps: the whole list of steps. A step is { wait, then }. wait is the seconds before it, 0 to 600. then is its list of actions.",
        ),
        rules: described(
          listOf(OBJECT),
          sentences(
            "Form rules: the whole list of rules. A rule is { id, when, events, wait, then }.",
            "Leave id out for a new rule.",
            "when is all to wait for every event of its list, or any to wait for one of them.",
            "wait and then are the same as in a step.",
            "The events of a rule have two more kinds:",
            choices({
              rule: "another rule of this script has played. target is its id",
              script: "another Script block has played to its end. target is its id",
            }),
          ),
        ),
        camera: described(
          orNull("object"),
          sentences(
            "What the player sees while the script plays. null: the view stays on DK.",
            "Use it for anything big or far that the player must not miss.",
            "It is { camera, back, later, time }. camera is the id of a Camera block.",
            "back says when the view comes back to DK.",
            "With script, it comes back some seconds after the end of the script: give them in later.",
            "With time, it comes back after some seconds in all: give them in time.",
            "later and time go from 1 to 60.",
            "When only the talk of an NPC starts the script, its conversation shows the camera.",
            "The dialogue of this NPC then becomes kind scene, with the same settings.",
          ),
        ),
      },
      ["id"],
    ),
    run: setScript,
  },
];

function setScript(host: AiHost, input: JsonObject): JsonObject {
  return changeElement(host, input, withScriptChanged(host.session.mod(), (placement) => host.game.assetOf(placement), input["id"], input));
}
