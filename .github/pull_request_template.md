<!-- Thank you for your help! Please keep one subject in each pull request. CONTRIBUTING.md says how to send code. -->

<!-- Start here with a description for the players, in about 200 characters and without a title. The release shows it. -->

## What changes

<!-- In a few short sentences: what will a player, a map maker or a developer see? If there is an issue, write its number. -->

## Why

<!-- What was wrong, or missing? -->

## How to try it

<!-- The steps to see the change in the editor, in the patcher or in the game. Add a picture if the screen changes. -->

## Before you send

- [ ] This pull request has one subject.
- [ ] `npm run check` passes on my computer.
- [ ] I tried the change in the app.
- [ ] New code has tests. For a bug, a test fails without the repair.
- [ ] The code is easy to read: real types, short functions, clear names, and comments that everybody can understand.
- [ ] The developer guide says what changed.
- [ ] The user guide explains every new thing that a player or a map maker can do.
- [ ] There is no file of the game here: no map, model, picture, sound or text.

## Before we merge

<!-- For the person who reads the pull request. If you send it, please leave these boxes empty. -->

- [ ] **One subject.** It only changes what needs to be changed: no other repair, and no file moved or rewritten for nothing.
- [ ] **Clean code.** Functions and files are short, names are clear, nothing is written twice, and no unused code is left.
- [ ] **Real types.** No `any`, and no cast to hide an error. `unknown` is only for data that comes from outside.
- [ ] **Well documented.** Comments say why, in short sentences that everybody can understand. Both guides are up to date.
- [ ] **Tested.** `npm run check` also passes for the person who merges, and they tried the change in the app.
- [ ] **Nothing else breaks.** Older sessions and older mods still work.
- [ ] **Same look, same powers.** The screen follows the design charter, and an AI app can do every new action of the editor.
- [ ] **Nothing private.** No file of the game, no password, no key, and no personal folder name.
- [ ] **Right title.** It starts with its kind, such as `[fix]`. The kind says which number of the version goes up.
- [ ] **Right versions.** The version of the apps was not changed by hand. A mod that changed has a higher version.
