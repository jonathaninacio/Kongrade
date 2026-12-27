/**
 * The picture of a character that plays its animation in a loop. A drag turns the character, and a button stops it.
 */

import { DEGREES } from "../../../core/geometry/angles.ts";
import { icon } from "../../../ui/icons.ts";
import { makeElement, makeSvgElement } from "../../../ui/makeElement.ts";
import type { NpcPoseBone, NpcPoseData } from "../../viewer/gameModels/npcPoseData.ts";
import { text } from "../strings.ts";
import { drawSkeleton, PICTURE_HEIGHT, PICTURE_WIDTH, skeletonSpace, type SkeletonSpace } from "./skeletonPicture.ts";

/** The character is first seen from its front, and a little from its side. */
const FIRST_YAW = 30 * DEGREES;
/** How far the character turns for each pixel of a drag, in radians. */
const TURN_SPEED = 0.01;
/** The speed of the animations. It has not been measured in the game. */
const FRAMES_PER_SECOND = 30;

export class PosePlayer {
  readonly element = makeElement("figure");
  readonly #picture = makeSvgElement("svg", {
    viewBox: `0 0 ${PICTURE_WIDTH} ${PICTURE_HEIGHT}`,
    role: "img",
    "aria-label": text.npcPose.picture,
    class: "pose-picture",
  });
  readonly #controls = makeElement("div", "", "pose-controls");
  readonly #playButton = makeElement("button", "", "pose-play");
  readonly #frameNumber = makeElement("span", "", "pose-frame");
  #shown: { readonly pose: NpcPoseData; readonly space: SkeletonSpace } | null = null;
  #yaw = FIRST_YAW;
  #isPlaying = true;
  /** Where the animation is, in samples. Between two samples, this is not a whole number. */
  #position = 0;
  #lastTime: number | null = null;
  /** The next picture asked from the browser, or null while the animation is stopped. */
  #nextFrame: number | null = null;

  constructor() {
    this.#playButton.type = "button";
    this.#playButton.addEventListener("click", () => this.#playOrPause());
    this.#picture.addEventListener("pointerdown", (event) => this.#followDrag(event));
    this.#controls.append(this.#playButton, this.#frameNumber);
    this.element.append(this.#picture, this.#controls, makeElement("figcaption", text.npcPose.turnHelp));
  }

  /** Shows another animation from its start. */
  show(pose: NpcPoseData): void {
    this.#shown = { pose, space: skeletonSpace(pose) };
    this.#position = 0;
    this.#controls.hidden = pose.sampleCount <= 1;
    this.#showButton();
    this.#draw();
    this.#play();
  }

  #playOrPause(): void {
    this.#isPlaying = !this.#isPlaying;
    this.#showButton();
    if (this.#isPlaying) {
      this.#play();
    } else if (this.#nextFrame !== null) {
      cancelAnimationFrame(this.#nextFrame);
      this.#nextFrame = null;
    }
  }

  #showButton(): void {
    const name = this.#isPlaying ? text.npcPose.pause : text.npcPose.play;
    this.#playButton.replaceChildren(icon(this.#isPlaying ? "pause" : "play", 14));
    this.#playButton.title = name;
    this.#playButton.setAttribute("aria-label", name);
    this.#playButton.setAttribute("aria-pressed", String(this.#isPlaying));
  }

  #play(): void {
    if (this.#nextFrame === null && this.#isPlaying && this.#shown !== null && this.#shown.pose.sampleCount > 1) {
      this.#lastTime = null;
      this.#nextFrame = requestAnimationFrame((time) => this.#playFrame(time));
    }
  }

  /** The animation stops by itself once its picture is no longer in the page. */
  #playFrame(time: number): void {
    this.#nextFrame = null;
    if (!this.element.isConnected || this.#shown === null) {
      return;
    }
    const { sampleCount, framesPerSample } = this.#shown.pose;
    if (this.#lastTime !== null) {
      const seconds = (time - this.#lastTime) / 1000;
      this.#position = (this.#position + seconds * (FRAMES_PER_SECOND / framesPerSample)) % sampleCount;
    }
    this.#lastTime = time;
    this.#draw();
    this.#nextFrame = requestAnimationFrame((next) => this.#playFrame(next));
  }

  #draw(): void {
    if (this.#shown === null) {
      return;
    }
    const { pose, space } = this.#shown;
    const sample = pose.sampleCount === 0 ? 0 : Math.floor(this.#position) % pose.sampleCount;
    drawSkeleton(this.#picture, bonesAt(pose, sample), space, this.#yaw);
    const frameCount = pose.frameCount ?? 0;
    this.#frameNumber.textContent = frameCount > 0 ? text.npcPose.frame(Math.round(sample * pose.framesPerSample), frameCount) : "";
  }

  #followDrag(event: PointerEvent): void {
    const picture = this.#picture;
    const drag = new AbortController();
    let lastX = event.clientX;
    const turn = ({ clientX }: PointerEvent): void => {
      this.#yaw += (clientX - lastX) * TURN_SPEED;
      lastX = clientX;
      this.#draw();
    };
    picture.setPointerCapture(event.pointerId);
    picture.addEventListener("pointermove", turn, { signal: drag.signal });
    picture.addEventListener("pointerup", () => drag.abort(), { signal: drag.signal });
    picture.addEventListener("pointercancel", () => drag.abort(), { signal: drag.signal });
  }
}

/** The bones at one sample of the animation. Without an animation, the skeleton is at rest. */
function bonesAt({ bones, motion, sampleCount }: NpcPoseData, sample: number): readonly NpcPoseBone[] {
  if (sampleCount === 0) {
    return bones;
  }
  return bones.map((bone, index) => {
    const start = (sample * bones.length + index) * 3;
    return { ...bone, position: [motion[start] ?? 0, motion[start + 1] ?? 0, motion[start + 2] ?? 0] };
  });
}
