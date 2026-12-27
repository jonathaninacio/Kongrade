/**
 * Shows a change of the AI to the user. The changed elements are selected, and the status bar says what was done, with
 * the same words as for the actions of the user.
 */

import type { AiNews } from "../../viewer/aiTools/aiHost.ts";
import type { ModDocument } from "../../viewer/document/modDocument.ts";
import { bakedApartText } from "../create/copyActions.ts";
import { selectCopies } from "../create/selectElement.ts";
import { text } from "../strings.ts";
import { statusText } from "../window/pageElements.ts";

export function tellNews(news: AiNews, changed: ModDocument): void {
  selectChanged(news);
  statusText.textContent = newsText(news, changed);
}

function selectChanged(news: AiNews): void {
  switch (news.did) {
    case "grouped":
    case "bakedTogether":
      selectCopies([...news.members]);
      break;
    case "pasted":
      selectCopies([...news.ids]);
      break;
    case "joinedGroup":
      selectCopies([...news.members], false);
      break;
  }
}

function newsText(news: AiNews, changed: ModDocument): string {
  switch (news.did) {
    case "placed":
      return text.placed(news.name, changed.placements.length);
    case "deleted":
      return text.placementDeleted(news.count, changed.placements.length);
    case "pasted":
      return text.copiesPasted(news.ids.length);
    case "renamed":
      return text.rename.done(news.from, news.name);
    case "grouped":
      return text.copiesGrouped(news.name, news.members.length);
    case "bakedTogether":
      return text.bakeTogether.done(news.name, news.members.length);
    case "bakedApart":
      return bakedApartText(changed, news);
    case "joinedGroup":
      return text.addedToGroup(news.name, news.added);
    case "ungrouped":
      return text.copiesUngrouped(news.name);
    case "importedTexts":
      return text.dialogue.imported(news.changed, news.refused);
  }
}
