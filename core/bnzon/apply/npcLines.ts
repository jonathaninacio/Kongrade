/**
 * The lines that a character says: which text of the game each one takes its settings from, and its label.
 */

import { type AddTalkingNpcOperation, type SpokenText, type TalkKind, THIRD_LINE_SUFFIX } from "../characterTypes.ts";
import { addMessageEverywhere, findLine, findLineLike, LINE_ENDINGS, type MessagePlace, requireLine, simpleNpcGroup } from "./messages.ts";
import type { PatchRun } from "./patchRun.ts";

interface NpcLineToAdd {
  /** The end of its label. The start is the identifier of the character. */
  readonly ending: string;
  readonly text: SpokenText;
  /** The label of the text that it takes its settings from. */
  readonly model: string;
}

/** All the lines of a character. They go in one group. */
export interface NpcLines {
  readonly group: string;
  readonly lines: readonly NpcLineToAdd[];
}

export function linesOf(run: PatchRun, operation: AddTalkingNpcOperation): NpcLines {
  const { talk, afterSwitch, thirdLine, moreBalloons } = operation;
  const { group, label: model } = lineModel(run, operation, operation.messageModel, talk);
  const lines: NpcLineToAdd[] = [{ ending: LINE_ENDINGS[talk], text: operation, model }];
  if (afterSwitch !== null) {
    const after = lineModel(run, operation, afterSwitch.messageModel ?? (operation.givesBanana ? model : null), afterSwitch.talk);
    if (after.group !== group) {
      throw new Error(
        `the two lines of character "${operation.idSeed}" would go to different message files ("${group}", ` +
          `"${after.group}"); choose models of the same file.`,
      );
    }
    lines.push({ ending: `${LINE_ENDINGS[afterSwitch.talk]}_SwitchOn`, text: afterSwitch, model: after.label });
  }
  if (thirdLine !== null) {
    lines.push({ ending: `_${THIRD_LINE_SUFFIX}`, text: thirdLine, model });
  }
  lines.push(...moreBalloons.map((balloon) => ({ ending: `${LINE_ENDINGS.balloon}_${balloon.key}`, text: balloon, model })));
  return { group, lines };
}

/** Adds the lines in each language. Gives the number of the languages. */
export function addLines(run: PatchRun, { group, lines }: NpcLines, objectId: string): number {
  const archives = lines.map(({ ending, text, model }) => addMessageEverywhere(run, group, `${objectId}${ending}`, text, model));
  return archives[0]?.length ?? 0;
}

/**
 * The text that a line takes its settings from. The line goes to the group of this text. `named` is the label that the
 * patch asks for.
 */
function lineModel(run: PatchRun, operation: AddTalkingNpcOperation, named: string | null, talk: TalkKind): MessagePlace {
  const { map, copyOf, scene = null } = operation;
  if (operation.givesBanana || scene !== null) {
    return ownDialogueLineModel(run, map, named);
  }
  if (named !== null) {
    return requireLine(run, map, named);
  }
  const ending = LINE_ENDINGS[talk];
  const comesFromThisMap = (operation.fromMap ?? map) === map;
  // The copied character may not have a line of this kind: a copy can talk in another way.
  const ownLine = comesFromThisMap ? findLine(run, map, `${copyOf}${ending}`) : null;
  return ownLine ?? findLineLike(run, map, ending);
}

/**
 * The same for a character that has a dialogue of the mod. ⚠️ Such a dialogue only reads its lines in the group of the
 * simple characters. With its lines in another group, the character says "LabelNotFound".
 */
function ownDialogueLineModel(run: PatchRun, map: string, named: string | null): MessagePlace {
  const model = named === null ? findLineLike(run, map, LINE_ENDINGS.message) : requireLine(run, map, named);
  const group = simpleNpcGroup(map);
  if (model.group !== group) {
    throw new Error(
      `a banana giver's lines go to the simple NPCs' message file "${group}", where its dialogue reads ` +
        `them; the message model "${model.label}" is in "${model.group}".`,
    );
  }
  return model;
}
