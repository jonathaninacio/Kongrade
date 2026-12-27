/**
 * The red plane that cuts the ground and the objects, and what it cuts.
 */

import * as THREE from "three";
import { icon } from "../../../ui/icons.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { labelLayer } from "../labels/labelLayer.ts";
import { outsideSublayer } from "../map/loadedSublayer.ts";
import { withDither } from "../scene/dither.ts";
import { camera, controls, mapRoot, renderer, scene } from "../scene/scene3d.ts";
import { text } from "../strings.ts";
import { SliceTool } from "./sliceTool.ts";

/** The buttons at the corners of the slice. A click on one selects the slice. */
function makeSliceTag(): HTMLButtonElement {
  const tag = makeElement("button");
  if (document.getElementById("slice-tag") === null) {
    tag.id = "slice-tag";
  }
  tag.className = "slice-tag";
  tag.title = text.slice;
  tag.append(icon("slice", 15));
  labelLayer.append(tag);
  return tag;
}

export const slice = new SliceTool(
  {
    scene,
    camera,
    canvas: renderer.domElement,
    orbit: controls,
  },
  makeSliceTag,
);
export const slicePlanes = [slice.plane];

/**
 * Counts, for each pixel, the back faces of the cut ground and takes away its front faces.
 *
 * When the count is not zero, the plane is inside the ground at that pixel. The hatched cap is drawn there. The pieces
 * of the ground go through each other, so no piece alone could tell what is inside.
 */
function stencilCounter(side: THREE.Side, operation: THREE.StencilOp): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    side,
    colorWrite: false,
    depthWrite: false,
    depthTest: false,
    stencilWrite: true,
    stencilFunc: THREE.AlwaysStencilFunc,
    stencilFail: operation,
    stencilZFail: operation,
    stencilZPass: operation,
    clippingPlanes: slicePlanes,
    visible: false,
  });
}
export const stencilBackFaces = stencilCounter(THREE.BackSide, THREE.IncrementWrapStencilOp);
export const stencilFrontFaces = stencilCounter(THREE.FrontSide, THREE.DecrementWrapStencilOp);

/** The two copies of a piece that do the counting. They are drawn before the cap. */
export function stencilCopiesOf(geometry: THREE.BufferGeometry): THREE.Mesh[] {
  return [stencilBackFaces, stencilFrontFaces].map((material) => {
    const copy = new THREE.Mesh(geometry, material);
    copy.raycast = () => {};
    copy.renderOrder = 1;
    return copy;
  });
}

export const capMaterial = withDither(
  new THREE.MeshBasicMaterial({
    side: THREE.DoubleSide,
    stencilWrite: true,
    stencilRef: 0,
    stencilFunc: THREE.NotEqualStencilFunc,
    stencilFail: THREE.KeepStencilOp,
    stencilZFail: THREE.KeepStencilOp,
    stencilZPass: THREE.KeepStencilOp,
  }),
  true,
);
export const cap = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), capMaterial);
cap.raycast = () => {};
cap.renderOrder = 2;
cap.visible = false;
// The next picture counts again.
cap.onAfterRender = (drawer) => drawer.clearStencil();

/** Puts the cap on the plane. It is much wider than the view. */
export function placeCap(): void {
  slice.plane.coplanarPoint(cap.position);
  cap.lookAt(cap.position.clone().add(slice.plane.normal));
  cap.scale.setScalar(camera.far * 2);
}

/** Whether the point that a click reached is not drawn, because the slice or the sublayer cuts it away. */
export function cutAway(hit: THREE.Intersection): boolean {
  if (outsideSublayer(hit.point)) {
    return true;
  }
  const { object, point } = hit;
  const materials = object instanceof THREE.Mesh || object instanceof THREE.LineSegments ? [object.material].flat() : [];
  return materials.some((material) => material instanceof THREE.Material && material.clippingPlanes !== null) && slice.hides(point);
}

/** Runs once, when the window opens. */
export function setUpSlicePlane(): void {
  mapRoot.add(cap);
}
