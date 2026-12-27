/**
 * The properties of the tunnels, and of the cannon that sends DK back up.
 */

import { shownNumbers } from "../../../core/formats/numbers.ts";
import { makeElement } from "../../../ui/makeElement.ts";
import { isReturnCannon } from "../../viewer/blocks/sublayer/sublayerParts.ts";
import { placementTunnel, tunnelOfPlacement, withTunnelMoved } from "../../viewer/blocks/sublayer/tunnels.ts";
import type { ModPlacement, Tunnel, TunnelName } from "../../viewer/document/modDocument.ts";
import { withPlacementTransformed } from "../../viewer/document/movePlacements.ts";
import { changeMod } from "../create/changeMod.ts";
import { text } from "../strings.ts";
import { createDetails } from "../window/pageElements.ts";
import { type Fact, factList, mutedText } from "./controls.ts";
import { directionField } from "./fields.ts";

/** One of the two tunnels that every sublayer has. */
export function showSublayerTunnel(name: TunnelName, tunnel: Tunnel): void {
  const words = text.createInfo;
  const direction = directionField(tunnel.direction, words.directionHelp, (degrees) => changeMod((mod) => withTunnelMoved(mod, name, { direction: degrees })));
  createDetails.replaceChildren(makeElement("h2", words[name]), mutedText(words.tunnelHelp), factList(tunnelFacts(tunnel, direction)));
}

/** A tunnel placed from the catalogue, or a return cannon. A cannon has no radius. */
export function showTunnelPlacementDetails(placement: ModPlacement): void {
  const words = text.createInfo;
  const isCannon = isReturnCannon(placement);
  const tunnel = placementTunnel(placement);
  const turn = (degrees: number): void => changeMod((mod) => withPlacementTransformed(mod, placement.id, { rotation: [0, degrees, 0] }));
  const direction = directionField(tunnel.direction, isCannon ? words.cannonDirectionHelp : words.directionHelp, turn);
  if (isCannon) {
    createDetails.append(mutedText(words.returnCannonHelp), factList(placeAndDirection(tunnel, direction)));
    return;
  }
  const what = tunnelOfPlacement(placement) === "arrival" ? text.builtIns.tunnelIn : text.builtIns.tunnelOut;
  createDetails.append(mutedText(`${what}. ${words.tunnelPlacementHelp}`), factList(tunnelFacts(tunnel, direction)));
}

function tunnelFacts(tunnel: Tunnel, direction: HTMLElement): Fact[] {
  return [...placeAndDirection(tunnel, direction), [text.createInfo.radius, String(tunnel.radius)]];
}

function placeAndDirection({ position }: Tunnel, direction: HTMLElement): Fact[] {
  return [
    [text.position, shownNumbers(position)],
    [text.createInfo.direction, direction],
  ];
}
