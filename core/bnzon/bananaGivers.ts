/**
 * Who can give a banana with the patcher's dialogue ("addTalkingNpc" with "givesBanana"): shared by the patcher
 * (core/bnzon/applyPatch.ts) and the editor's Dialogue tab (editor/viewer/npcDialogue.ts). No imports: the editor's
 * window reads it too.
 */

/**
 * The game characters that play their own dialogue whatever their placement names, by actor or class: they cannot give
 * a banana this way. The building-site Grumpy (`Npc2KongConstructionBossKong…`). The Grumpy
 * that talks (`Npc2KongTalkerBossKong`) is not one: the game gives it a simple balloon and a banana, and our copies of it talk
 * and give a banana (seen in game).
 */
export const OWN_DIALOGUE_ACTOR = /^Npc2KongConstructionBossKong/;
