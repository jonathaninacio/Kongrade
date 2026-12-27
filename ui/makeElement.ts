/**
 * Makes one element of a page, with its text and its class. Every page of the two apps is built with it.
 *
 * The text is always written as text, never as HTML: a name typed by someone else can never become code.
 */





export function makeElement<K extends keyof HTMLElementTagNameMap>(tag: K, content = "", className = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = content;
  if (className !== "") {
    node.className = className;
  }
  return node;
}

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/** Makes one choice of a menu. A disabled choice is shown, but nobody can choose it. */
export function makeOption(value: string, name: string, disabled = false): HTMLOptionElement {
  const option = makeElement("option", name);
  option.value = value;
  option.disabled = disabled;
  return option;
}

/** Makes one element of a drawing, with its attributes. */
export function makeSvgElement<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Readonly<Record<string, string | number>> = {},
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NAMESPACE, tag);
  for (const [name, value] of Object.entries(attributes)) {
    node.setAttribute(name, String(value));
  }
  return node;
}
