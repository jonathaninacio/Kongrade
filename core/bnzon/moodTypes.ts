/**
 * The moods and the effects that a patch takes from the levels of the game, after they have been read and checked.
 */

/** The value of a setting: a number, a boolean, or the numbers of a colour or of a direction. */
export type EnvironmentSettingValue = number | boolean | readonly number[];

/**
 * Changes to the settings of a mood. The first key is the kind of the file ("bprojgfxbase"). The second one is the name
 * of the setting, as the file keeps it: a number written with 8 hexadecimal digits.
 */
export type EnvironmentSettings = Readonly<Record<string, Readonly<Record<string, EnvironmentSettingValue>>>>;

/** What a mood changes in the files that it takes. */
export interface MoodChanges {
  /** The kinds of the files to take. Absent: all of them. */
  readonly kinds?: readonly string[] | undefined;
  readonly settings?: EnvironmentSettings | undefined;
  /** True: nothing glows. The mood takes the file of `NO_GLOW_BLOOM`. */
  readonly noGlow?: true | undefined;
  /**
   * True: the mood keeps the colour settings of the level itself. Each level puts these settings in its own order, so a
   * setting such as the brightness has a known name only in the level's own file.
   */
  readonly levelGrading?: true | undefined;
}

/**
 * Adds a mood called `name` to the moods of a level. It is the default mood of that level, with files of another mood
 * of the game. An area shows it with its "GraphicsEnvName".
 */
export interface UseEnvironmentProfileOperation extends MoodChanges {
  readonly operation: "useEnvironmentProfile";
  /** The level that gets the mood. Its moods are in "Env/<environment>…genvb". */
  readonly environment: string;
  readonly name: string;
  /** The level and the mood that the files come from. */
  readonly fromEnvironment: string;
  readonly profile: string;
}

/** The mood of a sublayer: files that it takes from the mood `profile` of the level `from`. */
export interface PatchEnvironment extends MoodChanges {
  readonly from: string;
  readonly profile: string;
}

/** The mood of the desert whose file makes nothing glow. */
export const NO_GLOW_BLOOM = { environment: "DesertLevel", profile: "DesertLevel01Black", kind: "baglblm" } as const;

/** Makes a level load an ambient effect of the game, such as falling snow or confetti. An area can then show it. */
export interface UseEnvEffectOperation {
  readonly operation: "useEnvEffect";
  readonly map: string;
  /** Its name in the game, such as "EnvEffectIceLevelBlizzard". */
  readonly effect: string;
}

/** The ambient effect of a sublayer. "none" takes away the one of the level. */
export type PatchEnvEffect = "none" | string;

/**
 * Adds the body of a voxel character of DK Island ("VoxelBodyDodgeBoy") to the bodies that every other map has.
 *
 * A copy of such a character needs it: without it, the game stops while it loads the map. The bodies that are already
 * there do not change.
 */
export interface AddVoxelNpcShapeOperation {
  readonly operation: "addVoxelNpcShape";
  readonly shape: string;
}
