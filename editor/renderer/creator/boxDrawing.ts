/**
 * The drawing of the elements that are only a place: see-through boxes in their own colour, or the edges of a box.
 */

import * as THREE from "three";
import { AREA_METRES } from "../../../core/geometry/areaUnit.ts";
import { DEATH_ZONE_COLOR, isSurviveZone, SURVIVE_ZONE_COLOR, WORLD_WALL_COLOR } from "../../viewer/blocks/dangerZone.ts";
import { isRegion, REGION_COLORS, regionOf } from "../../viewer/blocks/region/regionBlock.ts";
import { isTriggerArea, TRIGGER_AREA_COLOR } from "../../viewer/blocks/triggerArea.ts";
import type { ModPlacement } from "../../viewer/document/modDocument.ts";
import { THEME_3D } from "../theme.ts";

/** A region is faint, because it is only a note for the user. */
const REGION_OPACITY = 0.1;
/** The areas of the mod are a little stronger. */
const AREA_OPACITY = 0.18;
/** The two boxes around a sublayer are so large that the whole level is seen through them. */
const DEATH_BOX_OPACITY = 0.08;
const WORLD_WALL_OPACITY = 0.05;

interface BoxMaterials {
  readonly faces: THREE.Material;
  readonly edges: THREE.Material;
}

interface BoxLook {
  readonly color: string;
  readonly opacity: number;
}

export class BoxDrawings {
  /** A box of 1 m. The scale of a region or of an area is its size in metres. */
  readonly #box = new THREE.BoxGeometry(1, 1, 1);
  readonly #boxEdges = new THREE.EdgesGeometry(this.#box);
  /** A box of 10 m: the areas of the game count their size in this unit. */
  readonly #gameBox = new THREE.BoxGeometry(AREA_METRES, AREA_METRES, AREA_METRES);
  readonly #gameBoxEdges = new THREE.EdgesGeometry(this.#gameBox);
  /** The edges of a cylinder that stands on its place, as the round areas of the game. */
  readonly #gameCylinderEdges = new THREE.EdgesGeometry(
    new THREE.CylinderGeometry(AREA_METRES / 2, AREA_METRES / 2, AREA_METRES, 32, 1).translate(0, AREA_METRES / 2, 0),
    1,
  );
  readonly #edges = new THREE.LineBasicMaterial({ color: THEME_3D.mod });
  /** The materials of each look, made once. */
  readonly #materials = new Map<string, BoxMaterials>();
  #areShown = true;

  /** The "Boxes" button of the menu shows or hides the faces and the edges of all the see-through boxes. */
  setShown(shown: boolean): void {
    this.#areShown = shown;
    for (const { faces, edges } of this.#materials.values()) {
      faces.visible = shown;
      edges.visible = shown;
    }
  }

  /** A region, a Trigger area, a Death zone or a Survive zone. */
  area(placement: ModPlacement): THREE.Mesh {
    return seeThroughBox(this.#box, this.#boxEdges, this.#materialsOf(areaLook(placement)));
  }

  /** One of the two boxes around a sublayer: the invisible wall, or the box outside of which DK dies. */
  worldLimit(name: "worldWall" | "deathZone"): THREE.Mesh {
    const look = name === "deathZone" ? { color: DEATH_ZONE_COLOR, opacity: DEATH_BOX_OPACITY } : { color: WORLD_WALL_COLOR, opacity: WORLD_WALL_OPACITY };
    return seeThroughBox(this.#gameBox, this.#gameBoxEdges, this.#materialsOf(look));
  }

  /** Only the edges, in the colour of the mods. */
  edges(form: "box" | "cylinder" = "box"): THREE.LineSegments {
    return new THREE.LineSegments(form === "box" ? this.#gameBoxEdges : this.#gameCylinderEdges, this.#edges);
  }

  #materialsOf({ color, opacity }: BoxLook): BoxMaterials {
    const key = `${color}/${opacity}`;
    const known = this.#materials.get(key);
    if (known !== undefined) {
      return known;
    }
    // Only the outer faces are drawn, so the view stays clear from inside.
    const made = {
      faces: new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }),
      edges: new THREE.LineBasicMaterial({ color }),
    };
    made.faces.visible = this.#areShown;
    made.edges.visible = this.#areShown;
    this.#materials.set(key, made);
    return made;
  }
}

function areaLook(placement: ModPlacement): BoxLook {
  if (isRegion(placement)) {
    return { color: REGION_COLORS[regionOf(placement).color], opacity: REGION_OPACITY };
  }
  if (isTriggerArea(placement)) {
    return { color: TRIGGER_AREA_COLOR, opacity: AREA_OPACITY };
  }
  return { color: isSurviveZone(placement) ? SURVIVE_ZONE_COLOR : DEATH_ZONE_COLOR, opacity: AREA_OPACITY };
}

function seeThroughBox(box: THREE.BufferGeometry, boxEdges: THREE.BufferGeometry, { faces, edges }: BoxMaterials): THREE.Mesh {
  const mesh = new THREE.Mesh(box, faces);
  mesh.add(new THREE.LineSegments(boxEdges, edges));
  return mesh;
}
