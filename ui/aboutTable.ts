/**
 * About's table, drawn the same in Kongrade Editor (Parameters, About) and Kongrade Patcher (Parameters, About): the
 * lines of core/about/about.ts (`aboutRows`, given by each window: the charter reaches only itself), names on the left,
 * values on the right, then the project's page, a link that opens in the user's browser.
 */

/** The project's page as About shows it: its name, its address, what a click does. */
export interface AboutPage {
  readonly label: string;
  readonly address: string;
  readonly open: () => void;
}

export function aboutTable(rows: readonly { readonly label: string; readonly value: string }[], page: AboutPage): HTMLElement {
  const table = document.createElement("div");
  table.className = "about-table";
  const addRow = (name: string, value: HTMLElement): void => {
    const label = document.createElement("div");
    label.className = "about-label";
    label.textContent = name;
    table.append(label, value);
  };
  for (const row of rows) {
    const value = document.createElement("div");
    value.textContent = row.value;
    addRow(row.label, value);
  }
  const link = document.createElement("button");
  link.type = "button";
  link.className = "link-button";
  link.textContent = page.address.replace("https://", "");
  link.title = "Open in your browser";
  link.addEventListener("click", page.open);
  addRow(page.label, link);
  return table;
}
