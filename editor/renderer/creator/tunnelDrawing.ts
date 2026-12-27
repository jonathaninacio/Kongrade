/**
 * The drawing of a tunnel: the ring of its mouth, the start of its tube, and an arrow for its direction.
 */

import * as THREE from "three";
import { DEGREES } from "../../../core/geometry/angles.ts";
import type { Tunnel, TunnelName } from "../../viewer/document/modDocument.ts";
import { ownGeometry } from "../scene/geometries.ts";
import { THEME_3D } from "../theme.ts";

/**
 * The ring stands around the hole and hangs under its top. These are the sizes of the tunnel's wall in the game, in
 * metres.
 */
const RING_WALL = 3;
const RING_HEIGHT = 4;
/** The tube only shows where the tunnel goes. The game stretches it to the next floor. */
const TUBE_LENGTH = 60;
const TUBE_OPACITY = 0.18;
/** The length of the arrow, compared with the radius of the tunnel. */
const ARROW_LENGTH = 1.2;
/** How far the arrow stands from the ring, in metres, so that the ring never hides it. */
const ARROW_GAP = 0.15;

export class TunnelLook {
  readonly #ring = new THREE.MeshStandardMaterial({ color: THEME_3D.mod, roughness: 0.7 });
  /** The arrow is flat, so both its sides are drawn. */
  readonly #arrow = new THREE.MeshStandardMaterial({ color: THEME_3D.mod, roughness: 0.7, side: THREE.DoubleSide });
  /** It writes no depth, so what stands behind the tube still shows. */
  readonly #tube = new THREE.MeshStandardMaterial({
    color: THEME_3D.mod,
    roughness: 0.7,
    transparent: true,
    opacity: TUBE_OPACITY,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  /** The ring at its place, with its arrow above an exit, or under an arrival. */
  ring(name: TunnelName, tunnel: Tunnel): THREE.Mesh {
    const arrow = new THREE.Mesh(arrowGeometry(tunnel.radius, name === "exit" ? ARROW_GAP : -RING_HEIGHT - ARROW_GAP), this.#arrow);
    arrow.name = `arrow-${name}`;
    const ring = new THREE.Mesh(ringGeometry(tunnel.radius), this.#ring);
    ring.position.set(...tunnel.position);
    ring.rotation.y = tunnel.direction * DEGREES;
    ring.add(arrow);
    return ring;
  }

  /** The tube goes up from an arrival, where DK comes from, and down from an exit. */
  tube(name: TunnelName, { radius }: Tunnel): THREE.Mesh {
    return new THREE.Mesh(tubeGeometry(radius, name === "arrival"), this.#tube);
  }
}

/** The top of the ring is at the height of the tunnel, where its tube opens in the game. */
function ringGeometry(radius: number): THREE.BufferGeometry {
  const outline = new THREE.Shape().absarc(0, 0, radius + RING_WALL, 0, Math.PI * 2, false);
  outline.holes.push(new THREE.Path().absarc(0, 0, radius, 0, Math.PI * 2, true));
  const geometry = new THREE.ExtrudeGeometry(outline, { depth: RING_HEIGHT, bevelEnabled: false, curveSegments: 48 });
  // The shape is drawn standing. Laid flat, it goes down from its top.
  return ownGeometry(geometry.rotateX(Math.PI / 2));
}

/** A flat arrow across the ring. It points along +Z, the direction of a tunnel that is not turned. */
function arrowGeometry(radius: number, height: number): THREE.BufferGeometry {
  const length = radius * ARROW_LENGTH;
  const half = length / 2;
  const shaft = length * 0.12;
  const head = length * 0.3;
  const headLength = length * 0.4;
  const outline = new THREE.Shape()
    .moveTo(-shaft, -half)
    .lineTo(shaft, -half)
    .lineTo(shaft, half - headLength)
    .lineTo(head, half - headLength)
    .lineTo(0, half)
    .lineTo(-head, half - headLength)
    .lineTo(-shaft, half - headLength)
    .closePath();
  // The arrow is drawn standing, its point up. Laid flat, it points along +Z.
  return ownGeometry(new THREE.ShapeGeometry(outline).rotateX(Math.PI / 2).translate(0, height, 0));
}

function tubeGeometry(radius: number, isUpward: boolean): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(radius, radius, TUBE_LENGTH, 48, 1, true);
  return ownGeometry(geometry.translate(0, isUpward ? TUBE_LENGTH / 2 : -RING_HEIGHT - TUBE_LENGTH / 2, 0));
}
