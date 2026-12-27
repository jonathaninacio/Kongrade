/**
 * The lines between an object of the map and the objects that it is linked to, and what their colours mean.
 */

import * as THREE from "three";
import { makeElement } from "../../../ui/makeElement.ts";
import type { SceneLink, SceneObject } from "../../viewer/gameMap/mapTypes.ts";
import { clearGroup } from "../scene/drawnElements.ts";
import { linkGroup } from "../scene/scene3d.ts";
import { text } from "../strings.ts";
import { THEME_3D } from "../theme.ts";
import { mapState } from "./mapState.ts";

const LINK_COLORS = THEME_3D.links;
/** "Write" and "Read" are for the objects that use the same switch: one turns it on, the other waits for it. */
const LINK_KINDS = ["Normal", "Write", "Read"] as const;
type LinkKind = (typeof LINK_KINDS)[number];
/** The lines are drawn after everything else. So a see-through box never covers them. */
const DRAWN_LAST = 1000;

interface LinkLine {
  readonly kind: LinkKind;
  readonly target: SceneObject;
}

/** The small card at the bottom of the view that names the colours. */
export const linkLegend = makeElement("div", "", "link-legend");
linkLegend.id = "link-legend";
linkLegend.hidden = true;

/** Runs once, when the window opens. */
export function setUpLinkLines(): void {
  document.body.append(linkLegend);
}

/** Draws the links of an object. Null: takes the lines away. */
export function showLinksOf(object: SceneObject | null): void {
  clearGroup(linkGroup);
  const lines = object === null ? [] : object.links.flatMap((link) => linesOf(object, link));
  if (object !== null) {
    lines.forEach(({ kind, target }) => linkGroup.add(drawLine(object, target, LINK_COLORS[kind])));
  }
  showLegend(LINK_KINDS.filter((kind) => lines.some((line) => line.kind === kind)));
}

/**
 * A link goes to an object, or to a switch. A switch has no place, so the lines go to the other objects that use it.
 */
function linesOf(object: SceneObject, { targetId, linkType }: SceneLink): readonly LinkLine[] {
  const linked = mapState.objectsById.get(targetId);
  const usedSwitch = mapState.switchesById.get(targetId);
  const users = [...(usedSwitch?.writers ?? []), ...(usedSwitch?.readers ?? [])].flatMap((id) => mapState.objectsById.get(id) ?? []);
  const kind = linkType === "Write" ? "Write" : "Read";
  return [
    ...(linked === undefined ? [] : [{ kind: "Normal" as const, target: linked }]),
    ...users.filter((user) => user !== object).map((target) => ({ kind, target }) as const),
  ];
}

function drawLine(from: SceneObject, to: SceneObject, color: number): THREE.LineSegments {
  const points = [new THREE.Vector3(...from.position), new THREE.Vector3(...to.position)];
  const material = new THREE.LineBasicMaterial({ color, depthTest: false, depthWrite: false, transparent: true });
  const line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), material);
  line.renderOrder = DRAWN_LAST;
  return line;
}

function showLegend(kinds: readonly LinkKind[]): void {
  linkLegend.replaceChildren(
    ...kinds.map((kind) => {
      const row = makeElement("div", "", "link-legend-row");
      const line = makeElement("span", "", "link-legend-line");
      line.style.background = `#${new THREE.Color(LINK_COLORS[kind]).getHexString()}`;
      row.append(line, makeElement("span", text.linkLegend[kind]));
      return row;
    }),
  );
  linkLegend.hidden = kinds.length === 0;
}
