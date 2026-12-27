/**
 * The pose of a character, in the Properties of View and of Create: its skeleton plays the animation that it waits
 * with.
 *
 * A menu plays its other animations. In Create, another menu gives the copy another wait.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { wholeNumberOfField } from "../../../core/formats/plainFields.ts";
import { makeElement, makeOption } from "../../../ui/makeElement.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { withPlacementWaitAnim } from "../../viewer/document/placementSettings.ts";
import type { NpcPoseData } from "../../viewer/gameModels/npcPoseData.ts";
import { changeMod } from "../create/changeMod.ts";
import { type Fact, factList } from "../properties/controls.ts";
import { text } from "../strings.ts";
import { statusText } from "../window/pageElements.ts";
import { errorText } from "../window/statusLine.ts";
import { api } from "../window/viewerApi.ts";
import { PosePlayer } from "./posePlayer.ts";
import { WaitChoice } from "./waitChoice.ts";

/** Null in View, where nothing changes. In Create, gives the copy the wait chosen in the menu. */
type SaveWait = ((waitAnim: number) => void) | null;

/** `copy` is given in Create: it is the copy whose wait can be changed. */
export function poseSection(actor: string, fields: JsonObject, copy: ModPlacement | null = null): HTMLElement {
  const gameWait = wholeNumberOfField(fields, "WaitAnim");
  const saveWait: SaveWait =
    copy === null ? null : (chosen) => changeMod((mod) => withPlacementWaitAnim(mod, copy.id, chosen === gameWait ? null : chosen));
  return new NpcPose(actor, copy?.waitAnim ?? gameWait, saveWait).element;
}

class NpcPose {
  readonly element = makeElement("div", "", "npc-pose");
  readonly #actor: string;
  /** The wait that the character has now. */
  readonly #waitAnim: number | null;
  readonly #status = makeElement("p", text.npcPose.loading, "muted");
  readonly #player = new PosePlayer();
  readonly #waitChoice: WaitChoice | null;
  readonly #animations = makeElement("select", "", "pose-animation");
  readonly #note = makeElement("p", "", "muted");
  /** Counts the poses asked. An answer that comes after a newer question is not shown. */
  #asked = 0;

  constructor(actor: string, waitAnim: number | null, saveWait: SaveWait) {
    this.#actor = actor;
    this.#waitAnim = waitAnim;
    this.#waitChoice = saveWait === null ? null : new WaitChoice(() => this.#read(null), saveWait);
    this.#animations.addEventListener("change", () => {
      if (this.#animations.value !== "") {
        this.#read(this.#animations.value);
      }
    });
    this.element.append(makeElement("h3", text.npcPose.title), this.#status);
    this.#read(null);
  }

  /** Reads an animation. Null: the one of the wait. */
  #read(animation: string | null): void {
    this.#asked += 1;
    const asked = this.#asked;
    api.npcPose(this.#actor, this.#waitChoice?.tried ?? this.#waitAnim, animation).then(
      (pose) => {
        if (asked === this.#asked) {
          this.#show(pose);
        }
      },
      (error: unknown) => {
        if (asked === this.#asked) {
          this.#status.textContent = "";
          statusText.textContent = errorText(error);
        }
      },
    );
  }

  #show(pose: NpcPoseData): void {
    this.#waitChoice?.show(pose);
    const facts = factList(poseFacts(pose, this.#waitChoice !== null && pose.waitList !== null));
    this.#animations.replaceChildren(...animationOptions(pose));
    this.#animations.value = pose.shown ?? "";
    this.#animations.hidden = pose.animations.length === 0;
    this.#note.textContent = [pose.note, pose.sampleCount > 1 ? text.npcPose.speedNote : null].filter((part) => part !== null).join(" ");
    const waitRow = this.#waitChoice === null ? [] : [this.#waitChoice.element];
    this.element.replaceChildren(makeElement("h3", text.npcPose.title), this.#player.element, facts, ...waitRow, this.#animations, this.#note);
    this.#player.show(pose);
  }
}

/** The wait is not a fact when a menu already shows it. */
function poseFacts({ waitAnim, waitCommand, shown, frameCount, model }: NpcPoseData, isWaitInMenu: boolean): Fact[] {
  const words = text.npcPose;
  const animation = shown === null ? words.atRest : [shown, ...(frameCount === null ? [] : [words.frames(frameCount)])].join(" · ");
  return [
    ...(waitAnim === null || isWaitInMenu ? [] : [[words.wait, words.waitValue(waitAnim, waitCommand)] as const]),
    [words.animation, animation],
    ...(model === null ? [] : [[words.model, model] as const]),
  ];
}

/** The animations of the wait come first, then all the others. */
function animationOptions({ shown, waitAnimations, waitCommand, animations }: NpcPoseData): HTMLElement[] {
  const words = text.npcPose;
  const others = animations.filter((name) => !waitAnimations.includes(name));
  return [
    ...(shown === null ? [makeOption("", words.atRest)] : []),
    ...optionGroup(waitCommand ?? words.wait, waitAnimations),
    ...optionGroup(words.animation, others),
  ];
}

function optionGroup(name: string, animations: readonly string[]): HTMLElement[] {
  if (animations.length === 0) {
    return [];
  }
  const group = makeElement("optgroup");
  group.label = name;
  group.append(...animations.map((animation) => makeOption(animation, animation)));
  return [group];
}
