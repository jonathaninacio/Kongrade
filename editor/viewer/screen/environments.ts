/** The five pages of the editor. The menu at the top of the window goes from one to another. Export is the last one. */
export const ENVIRONMENTS = ["view", "create", "script", "voxelize", "export"] as const;
export type Environment = (typeof ENVIRONMENTS)[number];
