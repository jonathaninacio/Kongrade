/**
 * Which characters can give a banana with the dialogue that the patcher makes ("givesBanana" of "addTalkingNpc").
 *
 * The editor's window uses this file, so it imports nothing.
 */

/**
 * The characters of the game that always play their own dialogue, by actor or by class. They cannot give a banana this
 * way. The Grumpy of the building site is one of them. The Grumpy that talks is not: its copies talk and give a banana.
 */
export const OWN_DIALOGUE_ACTOR = /^Npc2KongConstructionBossKong/;
