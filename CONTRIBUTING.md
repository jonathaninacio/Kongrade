# How to send code

Thank you for your help! This page says how to change Kongrade, and how to send your change.

You can also help without code. [Open an issue](https://github.com/jonathaninacio/Kongrade/issues) to report a bug or to give an
idea. For a bug, say what you did, what you saw, and the versions that the apps show in Parameters, About.

## Before you start

For a small repair, go on. For something larger, such as a new feature or a new screen, open an issue first and talk about it. You
do not lose your time on something that cannot be accepted.

You need [Git](https://git-scm.com) and Node.js 24 or newer. You need the game with [DKB
Recomp](https://github.com/Lucas-blip-png/dkb-pc-recomp) to try the apps. Most of the tests work without it.

## Send a change, step by step

1. On GitHub, click **Fork**. You now have your own copy of the project.
2. Take your copy on your computer, and make a branch with a clear name:

   ```
   git clone https://github.com/<your name>/Kongrade.git
   cd Kongrade
   npm install
   git switch -c faster-map-loading
   ```

3. Make your change. [The developer guide](docs/DEVELOPER.md) says where each thing is, and the start of each file says what the
   file is for.
4. Check everything:

   ```
   npm run check
   ```

   This command checks the types and runs every test. It must pass. GitHub does not run it for you.
5. Try your change in the app, with `npm run editor` or `npm run patcher`.
6. Commit your change, and push your branch to your copy:

   ```
   git add <the files that you changed>
   git commit -m "[feature] faster map loading"
   git push -u origin faster-map-loading
   ```

7. On GitHub, click **Compare & pull request**. A form opens with a few questions. Answer them, then click **Create pull
   request**.

The author of the project reads your change, and goes through the list "Before we merge" of the pull request. They can ask you to
change something: push new commits to the same branch, and the pull request follows. When all is good, the author merges it.

All your commits then become one, with the title of the pull request. So they do not have to be tidy, but the title must be right.

## The title of a pull request

It starts with its kind between brackets, then says what changes in a few plain words: `[fix] map loading`. The pull request only
has changes of this kind.

| Kind | What it changes |
| --- | --- |
| `[fix]` | It repairs a bug. |
| `[feature]` | The user can do something new. |
| `[design]` | The look or the order of the screen. The user can do nothing new. |
| `[refacto]` | The code is written better. Nothing changes for the user. |
| `[epic]` | A major change of the project. |
| `[theme]` | A version that the author sees as finished. The title gives its name: `[theme] SnowFox`. |

The author of the project chooses when a change is an `[epic]` or a `[theme]`, because these two raise the version more.

## The description of a pull request

Its text starts with a description of about 200 characters, before the first title. It says to the players and to the map makers
what is new for them, in simple words. The notes of the next release show it under the title of the pull request.

## What makes a change easy to accept

### One subject

A pull request does one thing. If you find another problem on your way, send it in another pull request.

### Code that is easy to read

- **Types.** Everything has its real type. `unknown` and `JsonValue` are only for data that comes from outside, before it is
  checked. No `any`, and no cast to hide an error.
- **Short functions and short files.** One function does one thing, and one file has one subject.
- **Clear names.** Use full words: `pieceCount`, not `cnt`.
- **Comments that everybody can understand.** Use short sentences in simple English. Say why the code is like this. Each file
  starts with a few words that say what it is for.

### Tests

New code comes with tests, in `tests/`, in the same folder as the code that they check. When you repair a bug, add a test that
fails without your repair.

### Guides

Your change and its guides go together:

- [the developer guide](docs/DEVELOPER.md) says how the code works now;
- [the user guide](docs/USER_GUIDE.md) explains every new thing that a player or a map maker can do;
- [the glossary](docs/GLOSSARY.md) has each new word.

### The screen

Follow [the design charter](docs/DESIGN.md) for all that shows on the screen. A new action of the editor also gets its tool for
the AI apps, in `editor/viewer/aiTools/`.

### No file of the game

Never add a map, a model, a picture, a sound or a text of the game. The tests use small maps that they invent.

### Versions

Do not change the version of the apps: it goes up by itself after each merge, as the title says. If you change a mod that comes
with the project, give this mod a higher version, in its details.

## The licence

Kongrade is shared under the [Creative Commons BY-NC-SA 4.0](LICENSE) licence. When you send code, you agree to share it under the
same licence.
