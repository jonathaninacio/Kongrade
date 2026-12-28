/**
 * The links that the export adds to the elements of the mod, so that they turn switches on or react to them.
 */

import type { WrittenOperation } from "../../../core/bnzon/writtenOperations.ts";
import type { WrittenFields } from "../../../core/bnzon/writtenValues.ts";
import { bakedLeads } from "../bake/bakedGroups.ts";
import { voxelSolidOf } from "../blocks/voxelSolid.ts";
import type { ModPlacement, ModSwitch } from "../document/modDocument.ts";
import { AND_BLOCK_SLOTS, andInputLinks } from "../switches/andBlock.ts";
import { slotsOfCopy, type SwitchDirection, switchInSlot, type SwitchSlot, WRITE_BLOCK_SLOTS } from "../switches/switchSlots.ts";
import type { DialogueLine } from "../texts/dialogue/npcDialogue.ts";
import type { GameCopy } from "./copiesOfMod.ts";
import { andBlockSeed, copySeed, solidSeed } from "./exportNames.ts";
import type { PatchDraft } from "./patchDraft.ts";
import { secondLineLink } from "./scripts/playedScenes.ts";
import type { CompiledScripts } from "./scripts/scriptDraft.ts";
import { modSwitchLink } from "./switchOperations.ts";

/**
 * The link that makes a character say a line once a switch is on. With two switches, the "high" line has the link without
 * a number: the game says this line as soon as that link is on, whatever the other one is.
 */
const LINE_LINKS: Readonly<Partial<Record<DialogueLine["key"], (isSaved: boolean, hasSceneOnce: boolean) => string>>> = {
  TalkBalloon_SwitchOn: secondLineLink,
  TalkMessage_SwitchOn: secondLineLink,
  TalkBalloon_SwitchLow: (isSaved) => (isSaved ? "NewSwitchEventChange2Save" : "NewSwitchEventChange2"),
  TalkBalloon_SwitchHigh: (isSaved) => (isSaved ? "NewSwitchEventChangeSave" : "NewSwitchEventChange"),
};

/** The lines that a script can choose too. */
const NEXT_LINES: readonly DialogueLine["key"][] = ["TalkBalloon_SwitchOn", "TalkMessage_SwitchOn"];

export class AddedLinks {
  /** The ids of the switches of the mod that something uses. */
  readonly usedSwitches = new Set<string>();
  /** How many lines wait for a switch that the mod no longer has. */
  missingSwitches = 0;
  readonly #draft: PatchDraft;
  readonly #scripted: CompiledScripts;
  readonly #bySeed: Map<string, WrittenFields>;

  constructor(draft: PatchDraft, copies: readonly GameCopy[], scripted: CompiledScripts) {
    this.#draft = draft;
    this.#scripted = scripted;
    this.#bySeed = new Map(scripted.links);
    this.#addSolids();
    this.#addAndBlocks();
    for (const { placement, asset } of copies) {
      const seed = copySeed(placement, asset.element.id);
      this.#addSlots(seed, placement, slotsOfCopy(asset.element));
      this.#addLines(seed, placement);
    }
  }

  /** The operation with the links of its element. */
  addedTo(operation: WrittenOperation): WrittenOperation {
    if (!("idSeed" in operation) || operation.operation === "addReturnCannon") {
      return operation;
    }
    const links = this.#bySeed.get(operation.idSeed);
    const neverComesBack = this.#scripted.neverBack.has(operation.idSeed);
    if (links === undefined && !neverComesBack) {
      return operation;
    }
    return { ...operation, set: { ...operation.set, ...links, ...(neverComesBack ? { RecoverType: "Never" } : {}) } };
  }

  #add(seed: string, link: string, entry: ModSwitch, direction: SwitchDirection): void {
    this.#bySeed.set(seed, { ...this.#bySeed.get(seed), [`Links.${link}`]: modSwitchLink(entry, direction) });
    this.usedSwitches.add(entry.id);
  }

  #addSlots(seed: string, placement: ModPlacement, slots: readonly SwitchSlot[]): void {
    for (const slot of slots) {
      const entry = switchInSlot(this.#draft.document, placement, slot.key);
      if (entry !== null) {
        this.#add(seed, slot.linkName(entry.saved), entry, slot.direction);
      }
    }
  }

  #addSolids(): void {
    // The blocks baked together are one piece in the game: the links of all of them go to that piece.
    const leads = bakedLeads(this.#draft.document.placements);
    for (const placement of this.#draft.placements.solid.filter((block) => voxelSolidOf(block).effect === "write")) {
      this.#addSlots(solidSeed(leads.get(placement.id) ?? placement.id), placement, WRITE_BLOCK_SLOTS);
    }
  }

  #addAndBlocks(): void {
    for (const placement of this.#draft.placements.andBlock) {
      const seed = andBlockSeed(placement);
      for (const { linkName, entry } of andInputLinks(this.#draft.document, placement).links) {
        this.#add(seed, linkName, entry, "read");
      }
      this.#addSlots(seed, placement, AND_BLOCK_SLOTS.filter(({ direction }) => direction === "write"));
    }
  }

  /** The lines that a character says once a switch is on. */
  #addLines(seed: string, placement: ModPlacement): void {
    for (const line of placement.dialogue?.lines ?? []) {
      const link = LINE_LINKS[line.key];
      const isChosenByScript = NEXT_LINES.includes(line.key) && this.#scripted.nextLines.has(seed);
      // A switch of the game means nothing in a mod: the character of the game had it, and the copy goes without it.
      if (link === undefined || line.switch?.kind !== "mod" || isChosenByScript) {
        continue;
      }
      const id = line.switch.id;
      const entry = this.#draft.document.switches.find((candidate) => candidate.id === id);
      if (entry === undefined) {
        this.missingSwitches++;
      } else {
        this.#add(seed, link(entry.saved, this.#scripted.scenesOnce.has(seed)), entry, "read");
      }
    }
  }
}
