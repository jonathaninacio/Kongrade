/**
 * Scrolls the plane of the Script page when the user drags it with the mouse.
 */

/** The mouse can move by this many pixels during a simple click. */
const CLICK_DISTANCE = 4;

/** What the user can press without dragging the plane. */
const NOT_PLANE = "button, select, input, .script-menu";

interface Drag {
  readonly x: number;
  readonly y: number;
  readonly scrollLeft: number;
  readonly scrollTop: number;
  hasMoved: boolean;
}

export class PlaneDrag {
  readonly #plane: HTMLElement;
  #drag: Drag | null = null;
  #wasDrag = false;

  constructor(plane: HTMLElement) {
    this.#plane = plane;
    plane.addEventListener("pointerdown", (event) => this.#start(event));
    window.addEventListener("pointermove", (event) => this.#follow(event));
    window.addEventListener("pointerup", () => this.#end());
  }

  /** Whether the click that just came is the end of a drag. The browser sends a click after each drag. */
  takesClick(): boolean {
    const wasDrag = this.#wasDrag;
    this.#wasDrag = false;
    return wasDrag;
  }

  #start({ button, target, clientX, clientY }: PointerEvent): void {
    const isOnPlane = !(target instanceof Element) || target.closest(NOT_PLANE) === null;
    if (button !== 0 || !isOnPlane) {
      return;
    }
    const { scrollLeft, scrollTop } = this.#plane;
    this.#wasDrag = false;
    this.#drag = { x: clientX, y: clientY, scrollLeft, scrollTop, hasMoved: false };
  }

  #follow({ clientX, clientY }: PointerEvent): void {
    const drag = this.#drag;
    if (drag === null) {
      return;
    }
    const right = clientX - drag.x;
    const down = clientY - drag.y;
    drag.hasMoved ||= Math.hypot(right, down) >= CLICK_DISTANCE;
    if (drag.hasMoved) {
      this.#plane.classList.add("dragging");
      this.#plane.scrollLeft = drag.scrollLeft - right;
      this.#plane.scrollTop = drag.scrollTop - down;
    }
  }

  #end(): void {
    this.#wasDrag = this.#drag?.hasMoved === true;
    this.#drag = null;
    this.#plane.classList.remove("dragging");
  }
}
