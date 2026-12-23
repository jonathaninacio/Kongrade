/**
 * The first person camera, to visit a map: the mouse turns the view (three's PointerLockControls: the pointer is held
 * by the view while visiting; Escape frees it, a click in the view takes it again), the keys move it, as a free
 * flight (no gravity, no collisions). The keys are read by their place on the keyboard (`KeyboardEvent.code`), so that
 * W A S D on a QWERTY keyboard are Z Q S D on an AZERTY one: forward, left, back, right; E goes up, C down, Space (or
 * Shift) goes faster.
 */

import * as THREE from "three";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";

/** Metres per second, and how much faster with Space or Shift. */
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

/** The part of the browser's keyboard API this file reads (TypeScript's own types do not have it). */
interface KeyboardNames {
  getLayoutMap(): Promise<ReadonlyMap<string, string>>;
}

/** What the user's keyboard has at a key's place ("KeyW": "W", or "Z" on an AZERTY one); a QWERTY's when it is not known. */
export async function keyNames(): Promise<(code: string) => string> {
  const { keyboard } = navigator as { readonly keyboard?: KeyboardNames };
  const layout = await keyboard?.getLayoutMap().catch(() => undefined);
  return (code) => (layout?.get(code) ?? code.replace(/^Key/, "")).toUpperCase();
}

export class FirstPersonCamera {
  private readonly look: PointerLockControls;
  private readonly held = new Set<string>();
  private active = false;
  private readonly camera: THREE.PerspectiveCamera;

  constructor(camera: THREE.PerspectiveCamera, canvas: HTMLCanvasElement) {
    this.camera = camera;
    this.look = new PointerLockControls(camera, canvas);
    canvas.addEventListener("click", () => {
      if (this.active && !this.look.isLocked) {
        this.look.lock();
      }
    });
    document.addEventListener("keydown", (event) => {
      // What is typed in a field of the window (the mouse freed) stays there.
      const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement;
      if (this.active && !typing && (event.code in MOVES || FASTER.includes(event.code))) {
        this.held.add(event.code);
        event.preventDefault();
      }
    });
    document.addEventListener("keyup", (event) => {
      this.held.delete(event.code);
    });
    window.addEventListener("blur", () => this.held.clear());
  }

  get isActive(): boolean {
    return this.active;
  }

  /** Starts visiting from where the camera is (called from a click, so that the pointer can be held at once). */
  enter(): void {
    this.active = true;
    // Level the view: the head stays upright.
    const direction = this.camera.getWorldDirection(new THREE.Vector3());
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.camera.position.clone().add(direction));
    this.look.lock();
  }

  leave(): void {
    this.active = false;
    this.held.clear();
    this.look.unlock();
  }

  /** Moves the camera by the keys held, for `seconds` since the last frame. */
  update(seconds: number): void {
    if (!this.active) {
      return;
    }
    const step = new THREE.Vector3();
    for (const code of this.held) {
      const move = MOVES[code];
      if (move !== undefined) {
        step.add(new THREE.Vector3(...move));
      }
    }
    if (step.lengthSq() === 0) {
      return;
    }
    const distance = SPEED * (FASTER.some((code) => this.held.has(code)) ? FAST : 1) * Math.min(seconds, 0.1);
    step.normalize().multiplyScalar(distance);
    // Forward follows the look (up and down too), sideways stays level, up is the world's up.
    const forward = this.camera.getWorldDirection(new THREE.Vector3());
    const right = new THREE.Vector3().crossVectors(forward, this.camera.up).normalize();
    this.camera.position.addScaledVector(forward, step.z).addScaledVector(right, step.x).addScaledVector(this.camera.up, step.y);
  }
}
