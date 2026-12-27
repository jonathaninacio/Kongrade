/**
 * How fast the view zooms and moves, with a small area to try the two speeds.
 *
 * The area holds a cube. The wheel and the mouse move it exactly as they move the 3D view.
 */

import { isometricCube } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { PAN_SPEED, wheelDistanceFactor, ZOOM_SPEED } from "../../viewer/settings/mouseMoves.ts";
import { text } from "../strings.ts";
import { settingRow, settingSlider } from "./settingControls.ts";
import type { ShownSettings } from "./settingsActions.ts";

/** The size of the cube at first, in pixels. */
const CUBE_SIZE = 48;
/** The nearest and the farthest that the cube can be, compared with its first distance. */
const NEAREST = 0.12;
const FARTHEST = 8;

export function viewSpeeds({ settings, actions }: ShownSettings): HTMLElement {
  const words = text.settingsPage;
  const cube = isometricCube(CUBE_SIZE);
  const area = makeElement("div", "", "zoom-test");
  area.title = words.speedTest;
  area.append(cube, makeElement("span", words.speedTest, "zoom-test-hint"));
  const trial = new SpeedTrial(area, cube);

  // The cube goes back to its first place each time a speed changes.
  const inWords = (speed: number): string => words.zoomSpeedValue(speed);
  const moved = (): void => trial.reset();
  const zoom = settingSlider({
    id: "zoom-speed",
    range: ZOOM_SPEED,
    value: settings.zoomSpeed,
    inWords,
    moved,
    choose: (zoomSpeed) => actions.change({ zoomSpeed }),
  });
  const pan = settingSlider({
    id: "pan-speed",
    range: PAN_SPEED,
    value: settings.panSpeed,
    inWords,
    moved,
    choose: (panSpeed) => actions.change({ panSpeed }),
  });
  trial.start(
    () => Number(zoom.input.value),
    () => Number(pan.input.value),
  );
  const sliders = makeElement("div", "", "view-speed-sliders");
  sliders.append(settingRow(words.zoomSpeed, zoom.line), settingRow(words.panSpeed, pan.line));
  const block = makeElement("div", "", "view-speeds");
  block.append(sliders, area);
  return block;
}

class SpeedTrial {
  readonly #area: HTMLElement;
  readonly #cube: SVGElement;
  /** How far the cube is, compared with its first distance. */
  #distance = 1;
  /** Where the cube is from the middle of the area, in pixels. */
  #x = 0;
  #y = 0;
  /** Where the mouse was at its last move, during a drag. */
  #last: { readonly x: number; readonly y: number } | null = null;

  constructor(area: HTMLElement, cube: SVGElement) {
    this.#area = area;
    this.#cube = cube;
  }

  start(zoomSpeed: () => number, panSpeed: () => number): void {
    const area = this.#area;
    area.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        this.#distance = Math.min(FARTHEST, Math.max(NEAREST, this.#distance * wheelDistanceFactor(event.deltaY, event.deltaMode, zoomSpeed())));
        this.#show();
      },
      { passive: false },
    );
    area.addEventListener("pointerdown", (event) => {
      this.#last = { x: event.clientX, y: event.clientY };
      area.setPointerCapture(event.pointerId);
      area.classList.add("dragging");
    });
    area.addEventListener("pointermove", (event) => this.#drag(event, panSpeed()));
    for (const end of ["pointerup", "pointercancel"] as const) {
      area.addEventListener(end, () => {
        this.#last = null;
        area.classList.remove("dragging");
      });
    }
  }

  reset(): void {
    this.#distance = 1;
    this.#x = 0;
    this.#y = 0;
    this.#show();
  }

  /** The cube follows the mouse, and stays inside the area. */
  #drag({ clientX, clientY }: PointerEvent, speed: number): void {
    if (this.#last === null) {
      return;
    }
    const inside = (value: number, side: number): number => Math.min(side / 2, Math.max(-side / 2, value));
    this.#x = inside(this.#x + (clientX - this.#last.x) * speed, this.#area.clientWidth);
    this.#y = inside(this.#y + (clientY - this.#last.y) * speed, this.#area.clientHeight);
    this.#last = { x: clientX, y: clientY };
    this.#show();
  }

  #show(): void {
    this.#cube.style.transform = `translate(${this.#x}px, ${this.#y}px) scale(${1 / this.#distance})`;
  }
}
