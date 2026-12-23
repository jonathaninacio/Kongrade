/**
 * The pose of a selected NPC, for its Properties (in View and in Create): its skeleton drawn as lines (each bone to its
 * parent) playing the animation it waits with, in a loop, the wait its row gives, and a menu to look at its other
 * animations. A drag across the picture turns the skeleton around the vertical; a button pauses it. In Create, a menu
 * also chooses the copy's wait (its "WaitAnim"). The colours come from the window's own (style.css).
 */

import type { NpcPoseBone, NpcPoseData } from "../viewer/npcPoseData.ts";
import { POSE_PITCH, projectBones } from "../viewer/poseProjection.ts";
import { icon } from "../../ui/icons.ts";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const WIDTH = 240;
const HEIGHT = 200;
const MARGIN = 12;
/** Seen from its front and a little to its side at first. */
const FIRST_YAW = (30 * Math.PI) / 180;
/** Radians per pixel dragged. */
const TURN_SPEED = 0.01;
/** The animations' frames per second (not checked in the game). */
const FRAMES_PER_SECOND = 30;

export interface NpcPoseWords {
  readonly title: string;
  readonly loading: string;
  readonly picture: string;
  readonly turnHelp: string;
  readonly play: string;
  readonly pause: string;
  readonly frame: (frame: number, count: number) => string;
  readonly wait: string;
  readonly waitValue: (waitAnim: number, command: string | null) => string;
  readonly waitChoice: (place: number, command: string) => string;
  readonly waitHelp: string;
  readonly saveWait: string;
  readonly saveWaitHelp: string;
  readonly animation: string;
  readonly atRest: string;
  readonly frames: (count: number) => string;
  readonly model: string;
  readonly speedNote: string;
}

/** In Create: how to give the copy the wait chosen in the menu (once its button is pressed). */
export interface NpcWaitChoice {
  readonly save: (waitAnim: number) => void;
}

function svg(tag: string, attributes: Record<string, string | number>): SVGElement {
  const element = document.createElementNS(SVG_NAMESPACE, tag);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, String(value));
  }
  return element;
}

/** How the picture holds the skeleton: one size and middle for the whole animation, so it neither zooms nor drifts. */
interface Fit {
  readonly middleX: number;
  readonly middleZ: number;
  readonly lowest: number;
  readonly highest: number;
  readonly reach: number;
}

function fitOf(motion: Float32Array): Fit {
  let count = 0;
  let sumX = 0;
  let sumZ = 0;
  let lowest = 0;
  let highest = -Infinity;
  for (let at = 0; at + 2 < motion.length; at += 3) {
    sumX += motion[at] ?? 0;
    sumZ += motion[at + 2] ?? 0;
    lowest = Math.min(lowest, motion[at + 1] ?? 0);
    highest = Math.max(highest, motion[at + 1] ?? 0);
    count++;
  }
  const middleX = count === 0 ? 0 : sumX / count;
  const middleZ = count === 0 ? 0 : sumZ / count;
  let reach = 1e-3;
  for (let at = 0; at + 2 < motion.length; at += 3) {
    reach = Math.max(reach, Math.hypot((motion[at] ?? 0) - middleX, (motion[at + 2] ?? 0) - middleZ));
  }
  return { middleX, middleZ, lowest, highest: Number.isFinite(highest) ? highest : 1, reach };
}

/** Draws the skeleton in `drawing`, fitted to it by `fit`. */
function drawSkeleton(drawing: SVGElement, bones: readonly NpcPoseBone[], fit: Fit, yaw: number): void {
  drawing.replaceChildren();
  if (bones.length === 0) {
    return;
  }
  const points = projectBones(bones, yaw);
  const { middleX, middleZ, lowest, highest, reach } = fit;
  const tall = Math.max(1e-3, (highest - lowest) * Math.cos(POSE_PITCH) + 2 * reach * Math.sin(POSE_PITCH));
  const scale = Math.min((WIDTH - 2 * MARGIN) / (2 * reach), (HEIGHT - 2 * MARGIN) / tall);
  const [centre, ground] = projectBones(
    [
      { name: "", parent: -1, position: [middleX, (lowest + highest) / 2, middleZ] },
      { name: "", parent: -1, position: [middleX, 0, middleZ] },
    ],
    yaw,
  );
  const at = (point: { x: number; y: number } | undefined): [number, number] =>
    point === undefined ? [0, 0] : [WIDTH / 2 + (point.x - (centre?.x ?? 0)) * scale, HEIGHT / 2 + (point.y - (centre?.y ?? 0)) * scale];
  // The ground (its height 0) under its middle.
  const groundY = Math.min(HEIGHT - 1, at(ground)[1]);
  drawing.append(svg("line", { x1: MARGIN, y1: groundY, x2: WIDTH - MARGIN, y2: groundY, class: "pose-ground" }));
  // The farthest bones first, so the near ones are drawn over them.
  const order = bones.map((_, index) => index).sort((a, b) => (points[a]?.depth ?? 0) - (points[b]?.depth ?? 0));
  for (const index of order) {
    const parent = bones[index]?.parent ?? -1;
    if (parent >= 0) {
      const [x1, y1] = at(points[parent]);
      const [x2, y2] = at(points[index]);
      drawing.append(svg("line", { x1, y1, x2, y2, class: "pose-bone" }));
    }
  }
}

/** The bones of a pose at one sample of its motion. */
function bonesAt(pose: NpcPoseData, sample: number): NpcPoseBone[] {
  const count = pose.bones.length;
  return pose.bones.map((bone, index) => {
    const at = (sample * count + index) * 3;
    return { ...bone, position: [pose.motion[at] ?? 0, pose.motion[at + 1] ?? 0, pose.motion[at + 2] ?? 0] };
  });
}

/**
 * The Pose block of an NPC: `load(animation, waitAnim)` gives its pose (animation null: the wait's; waitAnim null: the
 * wait its row gives). The block fills itself once the pose is read and plays it in a loop while it is in the page; a
 * choice in its menu reads that animation. With `waitChoice` (Create), a menu of the game's waits for it previews one,
 * and its button gives it to the copy.
 */
export function npcPoseSection(
  load: (animation: string | null, waitAnim: number | null) => Promise<NpcPoseData>,
  words: NpcPoseWords,
  onError: (error: unknown) => void,
  waitChoice: NpcWaitChoice | null = null,
): HTMLElement {
  const block = document.createElement("div");
  block.className = "npc-pose";
  const title = document.createElement("h3");
  title.textContent = words.title;
  const status = document.createElement("p");
  status.className = "muted";
  status.textContent = words.loading;
  block.append(title, status);
  let yaw = FIRST_YAW;
  let request = 0;

  const figure = document.createElement("figure");
  const drawing = svg("svg", { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, role: "img", "aria-label": words.picture, class: "pose-picture" });
  const controls = document.createElement("div");
  controls.className = "pose-controls";
  const play = document.createElement("button");
  play.type = "button";
  play.className = "pose-play";
  const frameText = document.createElement("span");
  frameText.className = "pose-frame";
  controls.append(play, frameText);
  const caption = document.createElement("figcaption");
  caption.textContent = words.turnHelp;
  figure.append(drawing, controls, caption);
  const facts = document.createElement("dl");
  const waitLabel = document.createElement("div");
  waitLabel.className = "pose-wait-row";
  waitLabel.title = words.waitHelp;
  const waitName = document.createElement("label");
  waitName.textContent = words.wait;
  const waitMenu = document.createElement("select");
  waitMenu.className = "pose-wait";
  waitMenu.id = "pose-wait";
  waitName.htmlFor = waitMenu.id;
  const saveWait = document.createElement("button");
  saveWait.type = "button";
  saveWait.className = "primary pose-save-wait";
  saveWait.textContent = words.saveWait;
  saveWait.title = words.saveWaitHelp;
  waitLabel.append(waitName, waitMenu, saveWait);
  // The copy's wait (as the first pose read gives it), and the one previewed in the menu (null: that one).
  let savedWait: number | null = null;
  let previewWait: number | null = null;
  const showSaveWait = (): void => {
    saveWait.disabled = previewWait === null || previewWait === savedWait;
  };
  const menu = document.createElement("select");
  menu.className = "pose-animation";
  const note = document.createElement("p");
  note.className = "muted";

  let pose: NpcPoseData | null = null;
  let fit: Fit = fitOf(new Float32Array(0));
  let playing = true;
  // Where it is in the animation, in samples (a fraction between two).
  let position = 0;
  let lastTime: number | null = null;
  let frameRequest: number | null = null;

  const sampleNow = (): number => (pose === null || pose.sampleCount === 0 ? 0 : Math.floor(position) % pose.sampleCount);
  const draw = (): void => {
    if (pose === null) {
      return;
    }
    drawSkeleton(drawing, pose.sampleCount === 0 ? pose.bones : bonesAt(pose, sampleNow()), fit, yaw);
    const frameCount = pose.frameCount ?? 0;
    frameText.textContent = frameCount > 0 ? words.frame(Math.round(sampleNow() * pose.framesPerSample), frameCount) : "";
  };
  const showPlaying = (): void => {
    play.replaceChildren(icon(playing ? "pause" : "play", 14));
    play.title = playing ? words.pause : words.play;
    play.setAttribute("aria-label", play.title);
    play.setAttribute("aria-pressed", String(playing));
  };
  const tick = (time: number): void => {
    frameRequest = null;
    if (!block.isConnected || pose === null) {
      lastTime = null;
      return;
    }
    if (lastTime !== null && pose.sampleCount > 1) {
      position = (position + ((time - lastTime) / 1000) * (FRAMES_PER_SECOND / pose.framesPerSample)) % pose.sampleCount;
    }
    lastTime = time;
    draw();
    if (playing) {
      frameRequest = requestAnimationFrame(tick);
    }
  };
  const start = (): void => {
    if (frameRequest === null && playing && pose !== null && pose.sampleCount > 1) {
      lastTime = null;
      frameRequest = requestAnimationFrame(tick);
    }
  };
  play.addEventListener("click", () => {
    playing = !playing;
    showPlaying();
    if (playing) {
      start();
    } else if (frameRequest !== null) {
      cancelAnimationFrame(frameRequest);
      frameRequest = null;
    }
  });

  drawing.addEventListener("pointerdown", (event) => {
    drawing.setPointerCapture(event.pointerId);
    let lastX = event.clientX;
    const move = (moved: PointerEvent): void => {
      yaw += (moved.clientX - lastX) * TURN_SPEED;
      lastX = moved.clientX;
      draw();
    };
    const end = (): void => {
      drawing.removeEventListener("pointermove", move);
      drawing.removeEventListener("pointerup", end);
      drawing.removeEventListener("pointercancel", end);
    };
    drawing.addEventListener("pointermove", move);
    drawing.addEventListener("pointerup", end);
    drawing.addEventListener("pointercancel", end);
  });

  const option = (value: string, label: string): HTMLOptionElement => {
    const made = document.createElement("option");
    made.value = value;
    made.textContent = label;
    return made;
  };

  const show = (shown: NpcPoseData): void => {
    pose = shown;
    if (previewWait === null) {
      savedWait = shown.waitAnim;
    }
    fit = fitOf(shown.motion.length > 0 ? shown.motion : new Float32Array(shown.bones.flatMap((bone) => [...bone.position])));
    position = 0;
    facts.replaceChildren();
    const row = (term: string, value: string): void => {
      const dt = document.createElement("dt");
      dt.textContent = term;
      const dd = document.createElement("dd");
      dd.textContent = value;
      facts.append(dt, dd);
    };
    if (shown.waitAnim !== null && (waitChoice === null || shown.waitList === null)) {
      row(words.wait, words.waitValue(shown.waitAnim, shown.waitCommand));
    }
    row(words.animation, shown.shown === null ? words.atRest : `${shown.shown}${shown.frameCount === null ? "" : ` · ${words.frames(shown.frameCount)}`}`);
    if (shown.model !== null) {
      row(words.model, shown.model);
    }
    // Create: the game's waits for this NPC, by their place in its list.
    waitMenu.replaceChildren(...(shown.waitList ?? []).map((command, place) => option(String(place), words.waitChoice(place, command))));
    waitMenu.value = shown.waitAnim === null ? "" : String(shown.waitAnim);
    waitLabel.hidden = waitChoice === null || shown.waitList === null;
    showSaveWait();
    menu.replaceChildren();
    if (shown.shown === null) {
      menu.append(option("", words.atRest));
    }
    // The wait's own animations first, then all the others.
    const waits = shown.waitAnimations;
    if (waits.length > 0) {
      const group = document.createElement("optgroup");
      group.label = shown.waitCommand ?? words.wait;
      group.append(...waits.map((name) => option(name, name)));
      menu.append(group);
    }
    const others = document.createElement("optgroup");
    others.label = words.animation;
    others.append(...shown.animations.filter((name) => !waits.includes(name)).map((name) => option(name, name)));
    if (others.childElementCount > 0) {
      menu.append(others);
    }
    menu.value = shown.shown ?? "";
    menu.hidden = shown.animations.length === 0;
    controls.hidden = shown.sampleCount <= 1;
    note.textContent = [shown.note, shown.sampleCount > 1 ? words.speedNote : null].filter((part) => part !== null).join(" ");
    status.remove();
    block.append(figure, facts, waitLabel, menu, note);
    showPlaying();
    draw();
    start();
  };

  const read = (animation: string | null): void => {
    const asked = ++request;
    load(animation, previewWait).then(
      (shown) => {
        if (asked === request) {
          show(shown);
        }
      },
      (error: unknown) => {
        if (asked === request) {
          status.textContent = "";
          onError(error);
        }
      },
    );
  };
  menu.addEventListener("change", () => {
    if (menu.value !== "") {
      read(menu.value);
    }
  });
  // Choosing a wait previews it (its animation plays); the button gives it to the copy.
  waitMenu.addEventListener("change", () => {
    const place = Number(waitMenu.value);
    if (waitMenu.value !== "" && Number.isInteger(place)) {
      previewWait = place === savedWait ? null : place;
      showSaveWait();
      read(null);
    }
  });
  saveWait.addEventListener("click", () => {
    if (waitChoice !== null && previewWait !== null) {
      waitChoice.save(previewWait);
    }
  });
  read(null);
  return block;
}
