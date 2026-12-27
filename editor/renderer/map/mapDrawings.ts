/**
 * The drawings of the elements of the open map.
 */

import type * as THREE from "three";
import type { SceneObject } from "../../viewer/gameMap/mapTypes.ts";

/** The see-through shapes of the zones and of the tools that shape the ground. */
export const toolGroups = new Map<SceneObject, THREE.Group>();

/** The drawings that follow their element when the user moves it. */
export const placedDrawings = new Map<SceneObject, THREE.Object3D>();
