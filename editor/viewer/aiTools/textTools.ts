/**
 * The tools for the texts that the player reads: what the characters say, and the names of bananas and checkpoints.
 */

import { GAME_LANGUAGES } from "../../../core/bnzon/gameLanguages.ts";
import type { JsonObject } from "../../../core/formats/json.ts";
import { withDialogueChanged } from "../aiActions/changeDialogue.ts";
import { withNameChanged } from "../aiActions/changeName.ts";
import { textsFileForAi } from "../aiActions/shownTexts.ts";
import { BANANA_NAME } from "../texts/bananaName.ts";
import { CHECKPOINT_NAME } from "../texts/checkpointName.ts";
import { dialogueOffer } from "../texts/dialogue/dialogueKinds.ts";
import { newDialogue } from "../texts/dialogue/npcDialogue.ts";
import { withTextsFileImported } from "../texts/elementTexts.ts";
import { type GameNameKind, newGameName } from "../texts/gameName.ts";
import { nameKindOfAsset } from "../texts/gameNameKinds.ts";
import type { AiHost } from "./aiHost.ts";
import {
  type AiTool,
  changeElement,
  choices,
  described,
  inputs,
  OBJECT,
  oneOf,
  sentences,
  TEXT,
  YES_OR_NO,
} from "./aiTool.ts";

/** Said by the tools that write a text of the game. */
const CODES_NOT_COUNTED = "The [[…]] marks are codes of the game: they do not count as characters.";
const LANGUAGE = described(oneOf(GAME_LANGUAGES), "The language of the texts that you give.");
const CLEAR_NAME = described(YES_OR_NO, "true first empties the name in every language, as Clear all does.");

function nameUpTo(limit: string): JsonObject {
  return described(
    TEXT,
    sentences(
      `One line. Its limit depends on the language, such as ${limit}.`,
      "A longer name is refused, and the answer gives the limit.",
      CODES_NOT_COUNTED,
      "\"\" empties the name.",
    ),
  );
}

export const TEXT_TOOLS: readonly AiTool[] = [
  {
    name: "set_npc_texts",
    description: sentences(
      "Changes what an NPC says, as the Dialogue tab of Create does.",
      "It works on a copy of a game NPC that talks. describe_mod shows its dialogue, and the kinds that it can have.",
      "Before the first change, its lines are those of the game.",
      "One call changes the texts of one language. kind and clear are done first, then lines and bananaName.",
      "A balloon has 2 lines at most, with a line break between them.",
      "A conversation has pages, with an empty line between two pages.",
      "A line that is too long for its language is refused, and the answer gives the limit.",
      CODES_NOT_COUNTED,
      "To make the NPC say its next line, use the action nextLine in set_script.",
    ),
    inputSchema: inputs(
      {
        id: TEXT,
        clear: described(YES_OR_NO, "true empties every text in every language, even those of the game, as Clear all does."),
        kind: described(
          TEXT,
          sentences(
            "How the NPC talks:",
            choices({
              balloon: "a balloon over it. It changes once its switch is on",
              balloon2: "a balloon that changes with two switches. Only for an NPC that talks this way in the game",
              balloon3: "a balloon that changes once DK has hit the NPC, then with a switch. Only for an NPC that talks this way in the game",
              conversation: "pages of text on the screen",
              scene: "a conversation. Then the view goes to a camera while the scripts that start at its end play, and comes back to DK",
              banana: "it gives a banana",
            }),
            "The texts that do not fit the new kind are left out. dropped counts them.",
          ),
        ),
        language: LANGUAGE,
        lines: described(
          { ...OBJECT, additionalProperties: TEXT },
          sentences(
            "The texts, as { line key: text }. \"\" empties a text. The keys depend on the kind:",
            choices({
              balloon: "TalkBalloon, then TalkBalloon_SwitchOn",
              balloon2: "TalkBalloon, TalkBalloon_SwitchLow, then TalkBalloon_SwitchHigh",
              balloon3: "TalkBalloon, TalkBalloon_BreakOn, then TalkBalloon_SwitchOn",
              conversation: "TalkMessage, then TalkMessage_SwitchOn",
              scene: "the same as a conversation",
              banana: "BananaOffer, BananaGiving, then BananaAlreadyGiven",
            }),
          ),
        ),
        bananaName: described(TEXT, "With kind banana: the name of the banana that it gives."),
        scene: described(OBJECT, "With kind scene: { camera, back, later, time }, as camera in set_script."),
      },
      ["id"],
    ),
    run: setNpcTexts,
  },
  {
    name: "set_banana_name",
    description: sentences(
      "Changes the name of a banana, as the Name tab of Create does. The banana collection of the game shows this name.",
      "It works on a copy of a game banana. describe_mod shows its names.",
      "Before the first change, its names are those of the game.",
      "One call changes the name in one language.",
      "For the banana that an NPC gives, use bananaName in set_npc_texts.",
    ),
    inputSchema: inputs({
      id: TEXT,
      clear: CLEAR_NAME,
      language: LANGUAGE,
      name: nameUpTo("35 characters in USen"),
    }, ["id"]),
    run: (host, input) => setName(host, input, BANANA_NAME),
  },
  {
    name: "set_checkpoint_name",
    description: sentences(
      "Changes the name of a checkpoint, as the Name tab of Create does. The map of the game shows this name.",
      "It works on a copy of a game checkpoint. describe_mod shows its names, in checkpointName.",
      "Before the first change, its names are those of the game. So name every checkpoint after its place in the mod.",
      "One call changes the name in one language.",
    ),
    inputSchema: inputs({
      id: TEXT,
      clear: CLEAR_NAME,
      language: LANGUAGE,
      name: nameUpTo("36 characters in USen"),
    }, ["id"]),
    run: (host, input) => setName(host, input, CHECKPOINT_NAME),
  },
  {
    name: "export_texts",
    description: sentences(
      "Gives the texts of ONE element in every language, as a text file to translate. Export texts does the same in Create.",
      "The element is an NPC, a banana or a checkpoint. Each one has its own file.",
      "The guide at the top of the file says how to fill it.",
      "Translate the source language into the empty ones. Keep every marker line, and respect the limits written on it.",
      "The Japanese texts of the game (JPja) are never shown to you, so they look empty here.",
      "Only fill JPja for the texts that you wrote, because an import replaces those of the game.",
      "Then give the whole file to import_texts, with the same id.",
      "To write every language again from nothing, first use clear: true in set_npc_texts, set_banana_name or set_checkpoint_name.",
    ),
    inputSchema: inputs({
      id: TEXT,
      source: described(LANGUAGE, "The language to translate from. Without it, the language of the editor."),
    }, ["id"]),
    run: exportTexts,
  },
  {
    name: "import_texts",
    description: sentences(
      "Puts the filled file of export_texts back into its element. The file of another element is refused.",
      "The empty texts of the file change nothing.",
      "A text over its limits is refused, and the others are still read.",
      "The answer says how many texts changed and how many were refused.",
    ),
    inputSchema: inputs({ id: TEXT, file: described(TEXT, "The whole text of the file.") }, ["id", "file"]),
    run: importTexts,
  },
];

/** An element that has no text of its own yet starts from the texts of the game, as in its Dialogue tab. */
async function setNpcTexts({ session, game }: AiHost, input: JsonObject): Promise<JsonObject> {
  const mod = session.mod();
  const placement = mod.placements.find((candidate) => candidate.id === input["id"]);
  const asset = placement === undefined ? undefined : game.assetOf(placement);
  const offer = dialogueOffer(asset, mod.kind);
  const own = offer?.own ?? null;
  const startsFromGame = placement?.dialogue === undefined && own !== null && asset !== undefined;
  const gameDialogue = startsFromGame ? newDialogue(own, await game.npcTexts(asset), asset.element.links) : null;
  const made = withDialogueChanged(session.mod(), input["id"], input, { offer, gameDialogue });
  session.change(made.document);
  return { changed: input["id"], dropped: made.dropped };
}

/** The same for a name, in its Name tab. */
async function setName(host: AiHost, input: JsonObject, kind: GameNameKind): Promise<JsonObject> {
  const { session, game } = host;
  const placement = session.mod().placements.find((candidate) => candidate.id === input["id"]);
  const asset = placement === undefined ? undefined : game.assetOf(placement);
  const own = nameKindOfAsset(asset);
  const startsFromGame = placement?.[kind.field] === undefined && own === kind && asset !== undefined;
  const gameName = startsFromGame ? newGameName(kind, await game.gameNameTexts(asset, kind)) : null;
  return changeElement(host, input, withNameChanged(session.mod(), input["id"], input, kind, { kind: own, gameName }));
}

function exportTexts({ session, game }: AiHost, input: JsonObject): JsonObject {
  return { file: textsFileForAi(session.mod(), input["id"], input["source"] ?? game.textLanguage) };
}

function importTexts({ session }: AiHost, input: JsonObject): JsonObject {
  const { id, file } = input;
  if (typeof file !== "string") {
    throw new Error("file must be the file of texts, as text.");
  }
  const { document, changed, refused } = withTextsFileImported(session.mod(), String(id), file);
  session.change(document, { did: "importedTexts", changed, refused });
  return { changed, refused };
}
