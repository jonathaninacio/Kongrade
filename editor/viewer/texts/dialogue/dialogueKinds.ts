/**
 * The ways in which a character of a mod can talk.
 *
 * About 1,000 of the 1,797 characters of the game say one, two or three simple balloons. In a conversation, the
 * character turns to the camera and the player reads pages of text. A conversation can also show a scene, or end with a
 * banana.
 */

import { OWN_DIALOGUE_ACTOR } from "../../../../core/bnzon/bananaGivers.ts";
import type { CatalogueAsset } from "../../catalogue/capturedAsset.ts";
import type { ModDocument } from "../../document/modDocument.ts";

export const DIALOGUE_KINDS = ["balloon", "balloon2", "balloon3", "conversation", "scene", "banana"] as const;
export type DialogueKind = (typeof DIALOGUE_KINDS)[number];

/**
 * The event file of the game that plays each kind. The setting "EventFileParamPath" of the character names it. A scene
 * and a banana have none: the patcher makes a new event file for them.
 */
export const DIALOGUE_EVENT_FILES: Readonly<Record<DialogueKind, string | null>> = {
  balloon: "SimpleBalloon_Balloon",
  balloon2: "SimpleBalloon_2Balloon",
  balloon3: "SimpleBalloon_3Balloon",
  conversation: "SimpleLookCameraTalk_LookCameraTalk",
  scene: null,
  banana: null,
};

/** A card of the catalogue, as much as a dialogue needs it. */
type TalkingAsset = Pick<CatalogueAsset, "element" | "leftOutLinks">;

/** What the Dialogue tab offers for a character. */
export interface DialogueOffer {
  /** How the character talks in the game. Null when it is in a way of its own, as Cranky does. */
  readonly own: DialogueKind | null;
  readonly kinds: readonly DialogueKind[];
}

/**
 * How a character talks in the game. Null when the editor does not know this way.
 *
 * Some characters talk in a way of their own, but the game links them to parts of its story that a mod leaves out. They
 * start with one balloon.
 */
export function dialogueKindOfAsset({ element, leftOutLinks }: TalkingAsset): DialogueKind | null {
  if (!element.className.startsWith("Npc")) {
    return null;
  }
  const eventFile = element.fields["EventFileParamPath"];
  const known = typeof eventFile === "string" ? DIALOGUE_KINDS.find((kind) => DIALOGUE_EVENT_FILES[kind] === eventFile) : undefined;
  return known ?? (leftOutLinks === undefined ? null : "balloon");
}

/**
 * Whether a character can take a dialogue that the patcher makes: a scene or a banana. The Grumpy of the building sites
 * cannot, because it always plays its own.
 */
export function takesNewDialogue({ unitName, className }: Pick<CatalogueAsset["element"], "unitName" | "className">): boolean {
  return !OWN_DIALOGUE_ACTOR.test(unitName) && !OWN_DIALOGUE_ACTOR.test(className);
}

/**
 * Whether a character can give a banana. The game counts the bananas by floor, so only a sublayer can hold one more.
 */
function canGiveBanana({ element }: TalkingAsset, documentKind: ModDocument["kind"]): boolean {
  return documentKind === "sublayer" && takesNewDialogue(element);
}

/**
 * The kinds that a character can take, with its own first. Two or three balloons are only for a character that already
 * has them, because its switches come with it.
 */
function dialogueKindsFor(own: DialogueKind, more: readonly DialogueKind[] = []): DialogueKind[] {
  return [...new Set<DialogueKind>([own, "balloon", "conversation", ...more])];
}

/** What the Dialogue tab offers for a card of the catalogue. Null when it has no Dialogue tab. */
export function dialogueOffer(asset: TalkingAsset | undefined, documentKind: ModDocument["kind"]): DialogueOffer | null {
  if (asset === undefined) {
    return null;
  }
  const own = dialogueKindOfAsset(asset);
  const bananas: readonly DialogueKind[] = canGiveBanana(asset, documentKind) ? ["banana"] : [];
  if (own !== null) {
    const scenes: readonly DialogueKind[] = takesNewDialogue(asset.element) ? ["scene"] : [];
    return { own, kinds: dialogueKindsFor(own, [...scenes, ...bananas]) };
  }
  return talks(asset) && bananas.length > 0 ? { own: null, kinds: bananas } : null;
}

function talks({ element }: TalkingAsset): boolean {
  const eventFile = element.fields["EventFileParamPath"];
  return element.className.startsWith("Npc") && typeof eventFile === "string" && eventFile !== "";
}
