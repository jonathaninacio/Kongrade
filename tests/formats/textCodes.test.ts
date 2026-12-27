/**
 * The codes of a text (core/formats/texts/gameTextCodes.ts). A text can only have the codes of the game, and each one
 * has its own form.
 * What is between "[[" and "]]" in a dialogue or in a name can never become anything else in the game.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { msbtTextUnits } from "../../core/formats/texts/addMsbtMessage.ts";
import { textCodeProblem } from "../../core/formats/texts/gameTextCodes.ts";
import { withoutTextCodes } from "../../core/formats/texts/textCodes.ts";
import { unsafeCharacter, unsafeNameCharacter, withoutUnsafeCharacters, withoutUnsafeNameCharacters } from "../../core/formats/unsafeCharacters.ts";

/** A text inside a code, in hexadecimal: its length in bytes, then its characters. */
const word = (text: string): string => [text.length * 2, ...[...text].map((letter) => letter.charCodeAt(0))].map((unit) =>
  unit.toString(16).padStart(4, "0")).join("");

test("the game's codes are taken: colour, size, pause, page, icon, number, reading", () => {
  for (const text of [
    "Plain text, [one] bracket and [[ alone.",
    "[[0.3:0001]]Red[[0.3:ffff]] [[0.2:0050]]small[[0.2:0064]] [[1.4:cd0a]]then[[0.4]]next",
    "[[12.4:e0e4]] and [[12.39:E203]]",
    `[[10.0:${word("Num")}0001]] bananas`,
    `[[11.7:${word("LevelName")}${word("0")}${word("0")}]]`,
    `[[0.0:0004${word("ab")}]]XY`,
  ]) {
    assert.equal(textCodeProblem(text), null, text);
  }
});

test("any other code is refused, and so is a code of the game in another shape", () => {
  for (const text of [
    "[[999.7:ffffffff]]", // a group the game does not have
    "[[65536.3:0001]]", // would become group 0 once cut to 16 bits
    "[[0.3]]", "[[0.3:00010001]]", "[[0.3:0009]]", "[[0.3:001]]", "[[0.3:]]",
    "[[/0.3]]", // a closing code: the game has none
    "[[0.2:ffff]]", "[[1.4:0a00]]", "[[12.4:0041]]", "[[12.16:e0e4]]",
    "[[10.0:00ff004e0075006d0001]]", // says its name is 255 bytes long: the game would read past the end
    `[[10.0:${word("Num")}]]`, "[[10.0:00030041]]",
    `[[11.7:${word("LevelName")}]]`,
    `[[0.0:0004${word("ab")}]]X`, // covers two characters, one is left
    `[[0.0:0002${word("ab")}]]\nX`, `[[0.0:0003${word("ab")}]]XY`,
    `[[0.0:0002${"0041".repeat(32_769)}]]X`, // longer than its size can say
    "[[hello]]", "[[<script>alert(1)</script>]]", "[[]]",
  ]) {
    assert.match(textCodeProblem(text) ?? "accepted", /is not a code of the game's texts|covers more characters/, text.slice(0, 60));
    assert.throws(() => msbtTextUnits(text), /cannot be given to the game/, text.slice(0, 60));
  }
});

test("a text never writes a control character by itself", () => {
  for (const text of ["\u000e\u0000\u0003", "a\u000fb", "a\u0000b"]) {
    assert.throws(() => msbtTextUnits(text), /cannot be given to the game/);
  }
  assert.deepEqual([...msbtTextUnits("a\nb\n\nc")], [0x61, 10, 0x62, 0x0e, 0, 4, 0, 0x63]);
});

test("a text of brackets is read in one pass, however long", () => {
  const started = performance.now();
  for (const text of ["[".repeat(2_000_000), "[[".repeat(1_000_000), "[[a".repeat(700_000), `[[${"a".repeat(2_000_000)}`]) {
    assert.equal(withoutTextCodes(text), text);
    assert.equal(textCodeProblem(text), null);
  }
  assert.ok(performance.now() - started < 5000, "it took more than 5 s (it was minutes before)");
});

test("the characters that hide or deceive are found and taken out", () => {
  assert.equal(unsafeCharacter("Ligne 1\nÉté\t日本語 ไทย 한국어 🍌 👨‍👩‍👧 مرحبا"), null);
  assert.equal(unsafeCharacter("Red\u202eXmas"), "U+202E");
  assert.equal(unsafeCharacter("Hi\u{e0041}"), "U+E0041");
  assert.equal(unsafeCharacter("half \ud83c"), "U+D83C");
  assert.equal(unsafeNameCharacter("Red Xmas 🍌"), null);
  assert.equal(unsafeNameCharacter("Red\u200bXmas"), "U+200B");
  assert.equal(unsafeNameCharacter("Red\nXmas"), "U+000A");
  assert.equal(withoutUnsafeCharacters("a\u202eb\u0007c\u{e0041}d\ud83c e\nf"), "abcd e\nf");
  assert.equal(withoutUnsafeNameCharacters("a\u200bb\r\nc"), "ab c");
});
