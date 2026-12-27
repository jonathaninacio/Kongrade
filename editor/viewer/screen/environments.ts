/** The five pages of the editor. The menu at the top of the window goes from one to another. */
export const ENVIRONMENTS = ["view", "create", "script", "export", "voxelize"] as const;
export type Environment = (typeof ENVIRONMENTS)[number];
