/**
 * The table of "About", the same in both apps. The names are on the left, the values on the right. The last line is the
 * page of the project, a link that opens in the browser of the user.
 * Each window gives its own lines, because the files of `ui/` import nothing from the apps.
 */

import { makeElement } from "./makeElement.ts";

/** The page of the project: its name, its address, and what a click does. */
export interface AboutPage {
  readonly label: string;
  readonly address: string;
  readonly open: () => void;
}

export function aboutTable(rows: readonly { readonly label: string; readonly value: string }[], page: AboutPage): HTMLElement {
  const table = makeElement("div", "", "about-table");
  const addRow = (name: string, value: HTMLElement): void => {
    const label = makeElement("div", name, "about-label");
    table.append(label, value);
  };
  for (const row of rows) {
    const value = makeElement("div", row.value);
    addRow(row.label, value);
  }
  const link = makeElement("button", page.address.replace("https://", ""), "link-button");
  link.type = "button";
  link.title = "Open in your browser";
  link.addEventListener("click", page.open);
  addRow(page.label, link);
  return table;
}
