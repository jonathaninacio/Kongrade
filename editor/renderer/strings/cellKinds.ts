/**
 * What each size of cells gives in the game. The size decides the type of the piece, and the type decides how finely
 * the game draws it.
 */
export const CELL_KINDS: Readonly<Record<string, string>> = {
  "0.5": "finest",
  "0.8": "fine",
  "1": "medium",
  "1.2": "coarse",
  "1.5": "coarsest",
};
