/**
 * The sinkholes of a map.
 *
 * The game digs a sinkhole only when DK breaks the peg above it. So the ground of the map does not show it, and the
 * editor draws a see-through shaft in its place.
 */

import * as THREE from "three";
import { track } from "../scene/looks.ts";
import { modeGroups } from "../scene/scene3d.ts";
import { THEME_3D } from "../theme.ts";
import { api } from "../window/viewerApi.ts";
import { mapState } from "./mapState.ts";

/** The game digs 5 m for each unit of the size of the sinkhole: its radius, and its depth. */
const METRES_PER_UNIT = 5;
const SHAFT_SIDES = 40;
const EDGE_ANGLE = 20;

export async function loadSinkholes(loadNumber: number): Promise<void> {
  const sinkholes = await api.sinkholes();
  if (loadNumber !== mapState.loadNumber) {
    return;
  }
  for (const { position, scale } of sinkholes) {
    const shaft = drawShaft(metres(Math.max(Math.abs(scale[0]), Math.abs(scale[2]))), metres(Math.abs(scale[1])));
    shaft.position.set(...position);
    modeGroups.scene.add(shaft);
  }
}

function metres(size: number): number {
  return Math.max(1, size * METRES_PER_UNIT);
}

/** The top of the shaft is at the place of the sinkhole. */
function drawShaft(radius: number, depth: number): THREE.Group {
  const walls = new THREE.CylinderGeometry(radius, radius, depth, SHAFT_SIDES, 1, true).translate(0, -depth / 2, 0);
  const fill = track(new THREE.MeshBasicMaterial({ color: THEME_3D.shaft, side: THREE.DoubleSide }), "boxFill", "scene", { isBox: true });
  const line = track(new THREE.LineBasicMaterial({ color: THEME_3D.shaft }), "boxEdge", "scene", { isBox: true });
  return new THREE.Group().add(new THREE.Mesh(walls, fill), new THREE.LineSegments(new THREE.EdgesGeometry(walls, EDGE_ANGLE), line));
}
