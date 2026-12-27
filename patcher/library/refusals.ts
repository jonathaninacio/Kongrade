/**
 * Why the patcher refuses to import or to install a mod. The user reads these sentences.
 */

/** A sublayer mod after a mod that has no tunnel OUT: DK could not go down to it. */
export function noStackRefusal(name: string, noStack: string): string {
  return `"${name}" cannot go under "${noStack}", which has no exit tunnel. Move "${name}" before it in the list, or remove it.`;
}

/** A risky mod, while the risky mode is off. */
export function riskyRefusal(name: string): string {
  return `"${name}" is a risky mod: it changes what the game already has, and can break the game's progression. Turn on the risky mode in Parameters, at About, to import and install it.`;
}

/** A mod of the list that this version of the patcher cannot read. */
export function unreadableRefusal(name: string, problem: string): string {
  return `"${name}" cannot be read by this version of Kongrade Patcher, so nothing can be installed. Remove it from the list with the bin on its card, or import a newer version of it. (${problem})`;
}

/** A sublayer mod, when the mandatory mod is left out: no tunnel leads to it. */
export function noExitRefusal(name: string): string {
  return `"${name}" is a sublayer mod: it goes under the mandatory mod's exit. Activate the mandatory mod again, or remove the sublayer mods.`;
}
