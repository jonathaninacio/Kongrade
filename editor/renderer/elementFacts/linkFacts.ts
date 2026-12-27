/**
 * The links of an element with the others of its map, and its raw fields.
 */

import type { JsonObject } from "../../../core/formats/json.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import type { CapturedElement } from "../../viewer/catalogue/capturedAsset.ts";
import type { SceneObject, SceneSwitch } from "../../viewer/gameMap/mapTypes.ts";
import { mapState } from "../map/mapState.ts";
import { text } from "../strings.ts";
import { objectLink } from "../window/objectLink.ts";

/** The links of an element of the map shown. A click on an element that it names selects this element. */
export function mapLinks({ id, links }: SceneObject): HTMLElement[] {
  return linkSection(links.flatMap((link) => mapLinkLines(link, id)));
}

/** The links of a copied element. The elements that it was linked with are not in the mod, so they are only named. */
export function capturedLinks({ links }: CapturedElement): HTMLElement[] {
  return linkSection(links.map(linkLine));
}

function linkSection(lines: readonly HTMLElement[]): HTMLElement[] {
  return [makeElement("h3", text.links), ...(lines.length === 0 ? [makeElement("div", text.noLinks, "muted")] : lines)];
}

interface NamedLink {
  readonly name: string;
  readonly linkType: string;
  readonly targetLabel: string;
}

function linkLine({ name, linkType, targetLabel }: NamedLink): HTMLElement {
  return makeElement("div", `${name} ${linkVerb(linkType)} « ${targetLabel} »`);
}

function linkVerb(linkType: string): string {
  if (linkType === "Write") {
    return text.turnsOn;
  }
  return linkType === "Read" ? text.uses : "→";
}

function mapLinkLines(link: SceneObject["links"][number], id: string): HTMLElement[] {
  const target = mapState.objectsById.get(link.targetId);
  if (link.targetKind === "object" && target !== undefined) {
    return [objectLink(target, `${link.name} ${linkVerb(link.linkType)} `)];
  }
  const line = linkLine(link);
  const linkSwitch = link.targetKind === "switch" ? mapState.switchesById.get(link.targetId) : undefined;
  if (linkSwitch === undefined) {
    return [line];
  }
  if (linkSwitch.saved) {
    line.append(` (${text.saved})`);
  }
  return [line, switchUses(linkSwitch, id)];
}

/** The other elements that turn a switch on, then those that use it. */
function switchUses({ writers, readers }: SceneSwitch, id: string): HTMLElement {
  const block = makeElement("div", "", "switch");
  block.append(...switchUsers(text.switchWriters, writers, id), ...switchUsers(text.switchReaders, readers, id));
  return block;
}

function switchUsers(title: string, ids: readonly string[], id: string): HTMLElement[] {
  const others = ids.filter((other) => other !== id);
  const rows = others.flatMap((other) => {
    const object = mapState.objectsById.get(other);
    return object === undefined ? [] : [objectLink(object, "· ")];
  });
  return others.length === 0 ? [] : [makeElement("div", title, "muted"), ...rows];
}

/** All the fields of an element, as the game's file holds them. An empty title keeps them out of the section above. */
export function rawFields(fields: JsonObject): HTMLElement[] {
  const all = makeElement("details");
  all.append(makeElement("summary", text.fields), makeElement("pre", JSON.stringify(fields, null, 1)));
  return [makeElement("h3"), all];
}
