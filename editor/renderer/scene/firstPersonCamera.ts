/**
 * The first person camera, to visit a map. The mouse turns the view and the keys move it. It flies: it has no weight
 * and goes through everything.
 * A key is known by its place on the keyboard. So W A S D on one keyboard are Z Q S D on another one.
 * The view holds the mouse during the visit. Escape frees it, and a click in the view takes it again.
 */

import * as THREE from "three";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";

/** The speed, in metres per second. Space or Shift makes the camera faster. */
const SPEED = 15;
const FAST = 4;

const MOVES: Readonly<Record<string, readonly [number, number, number]>> = {
  KeyW: [0, 0, 1],
  KeyS: [0, 0, -1],
  KeyA: [-1, 0, 0],
  KeyD: [1, 0, 0],
  KeyE: [0, 1, 0],
  KeyC: [0, -1, 0],
};
const FASTER = ["Space", "ShiftLeft", "ShiftRight"];

/** The part of the browser's keyboard API that this file reads. */
interface KeyboardNames {
  getLayoutMap(): Promise<ReadonlyMap<string, string>>;
}

/**
 * The letter that the keyboard of the user has at the place of a key. An American keyboard is used when it is not
 * known.
 */
export async function keyNames(): Promise<(code: string) => string> {
  // ⚠️ TypeScript does not know this part of the browser. An older browser does not have it.
  const { keyboard } = navigator as { readonly keyboard?: KeyboardNames };
  const layout = await keyboard?.getLayoutMap().catch(() => undefined);
  return (code) => (layout?.get(code) ?? code.replace(/^Key/, "")).toUpperCase();
}

export class FirstPersonCamera {
  readonly #look: PointerLockControls;
  readonly #held = new Set<string>();
  #active = false;
  readonly #camera: THREE.PerspectiveCamera;

  constructor(camera: THREE.PerspectiveCamera, canvas: HTMLCanvasElement) {
    this.#camera = camera;
    this.#look = new PointerLockControls(camera, canvas);
    canvas.addEventListener("click", () => {
      if (this.#active && !this.#look.isLocked) {
        this.#look.lock();
      }
    });
    document.addEventListener("keydown", (event) => {
      // The mouse is free, and the user can type in a field of the window. These keys do not move the camera.
      const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement;
      if (this.#active && !typing && (event.code in MOVES || FASTER.includes(event.code))) {
        this.#held.add(event.code);
        event.preventDefault();
      }
    });
    document.addEventListener("keyup", (event) => {
      this.#held.delete(event.code);
    });
    window.addEventListener("blur", () => this.#held.clear());
  }

  get isActive(): boolean {
    return this.#active;
  }

  /**
   * Starts the visit where the camera is. Only a click can call it, because a page can hold the mouse only after a
   * click.
   */
  enter(): void {
    this.#active = true;
    // The camera never leans to a side.
    const direction = this.#camera.getWorldDirection(new THREE.Vector3());
    this.#camera.up.set(0, 1, 0);
    this.#camera.lookAt(this.#camera.position.clone().add(direction));
    this.#look.lock();
  }

  leave(): void {
    this.#active = false;
    this.#held.clear();
    this.#look.unlock();
  }

  /** Moves the camera with the keys that are held. `seconds` is the time since the last picture. */
  update(seconds: number): void {
    if (!this.#active) {
      return;
    }
    const step = new THREE.Vector3();
    for (const code of this.#held) {
      const move = MOVES[code];
      if (move !== undefined) {
        step.add(new THREE.Vector3(...move));
      }
    }
    if (step.lengthSq() === 0) {
      return;
    }
    const distance = SPEED * (FASTER.some((code) => this.#held.has(code)) ? FAST : 1) * Math.min(seconds, 0.1);
    step.normalize().multiplyScalar(distance);
    // Forward goes where the camera looks, up and down too. Sideways stays level, and up is the vertical of the
    // map.
    const forward = this.#camera.getWorldDirection(new THREE.Vector3());
    const right = new THREE.Vector3().crossVectors(forward, this.#camera.up).normalize();
    this.#camera.position.addScaledVector(forward, step.z).addScaledVector(right, step.x).addScaledVector(this.#camera.up, step.y);
  }
}
