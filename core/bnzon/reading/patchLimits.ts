/**
 * The limits of a patch: how many operations it holds, how long its texts are, how large its numbers are.
 *
 * They are far above what a mod needs: the largest one made so far has about 5,000 operations. They exist because a
 * patch can come from anyone. A small file must never make the apps work without end, or fill the memory of the
 * computer.
 */

export const OPERATIONS_MAX = 100_000;
export const TEXT_LENGTH_MAX = 20_000;
/** The longest text that goes in the data of the game. The longest one of its own maps has 73 characters. */
export const DATA_TEXT_MAX = 512;
export const KEY_LENGTH_MAX = 1000;
/** How deep a value can be inside the others. */
export const DEPTH_MAX = 64;
/** The longest line or conversation of a character, with its codes. */
export const GAME_TEXT_MAX = 20_000;
/** The farthest place, the largest size, the longest time: in metres, in degrees, in frames… */
export const NUMBER_MAX = 1_000_000;
/** How many drops the rains of a piece can let fall, and the smallest distance between two of them, in metres. */
export const RAIN_DROPS_MAX = 20_000_000;
export const RAIN_INTERVAL_MIN = 0.1;
export const RAINS_MAX = 1000;
/** How many 3D models, and how many blocks, a piece can be made of. */
export const MODELS_MAX = 64;
export const SOLIDS_MAX = 256;
/** The smallest and the largest cell of a piece, in metres. */
export const CELL_SIZE_LIMITS = [0.25, 4] as const;
