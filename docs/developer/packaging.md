# Packaging

Users download one package with both apps: an installer for Windows, or an AppImage for Linux.

```bash
npm ci
npm ci --prefix packaging
npm run package
```

This makes the package of your own system in `dist/`, with its SHA-256 beside it. GitHub makes both
(`.github/workflows/package.yml`), and "Make a release" below says when.

## One program for two apps

Electron takes about 300 MB, so both apps share one program. `start/main.ts` opens the editor, or the patcher when it gets
`--patcher`. Each app has its own shortcut and its own icon. The first page of the installer lets the user choose the shortcuts
(`installer.nsh`).

## How the package is made (`packaging/`)

The tool is electron-builder. It has its own `package.json`, so it never goes in the apps. `make.ts` runs it in two steps, and
checks the program between them:

- `programFiles.ts` lists what can be in the program, and what must be. A draft or a personal file stops everything;
- `reachedFiles.ts` follows every import from the two pages and from the programs. A file that is missing stops everything.

`electron-builder.yml` is the recipe. It also locks the program: it only runs its own code, refuses it when it was changed, and
takes no option from outside. `runAsNode` must stay on, because an AI app starts the editor's server that way.

⚠️ A new kind of file, such as a sound, must be added in the recipe and in `programFiles.ts`.

**Its size.** On Windows, the program takes 300 MB, and 130 MB once Windows has compressed it at the end of the installation.

**It is not signed.** Windows says "unknown publisher", because a certificate has a yearly cost.

## The version

Both apps have the same version, in `package.json`. GitHub raises it when a pull request is merged
(`.github/workflows/version.yml`, `raiseVersion.ts`). So a pull request does not change it.

The kind at the start of the title says which number goes up. The numbers after it start again from 0:

| Title of the pull request | After 0.2.7 |
| --- | --- |
| `[epic] new map format` | 0.3.0 |
| `[theme] SnowFox` | 1.0.0 SnowFox |
| Every other title, such as `[fix] map loading` | 0.2.8 |

The name of a theme goes in the commit of the version and in the title of the release. The tag stays `v1.0.0`.

⚠️ GitHub reads the title that you confirm in "Squash and merge". Check it there: a version that is out cannot change.

Each version gets its tag at the same time: `v0.1.3` for 0.1.3.

The mods that come with the apps have their own versions, raised by hand in the pull request that changes them.

## The protected main branch

A rule of the project protects `main` (Settings → Rules → Rulesets). Every change comes from a pull request. The history cannot be
rewritten, and the branch cannot be deleted.

The version is the only exception: its workflow writes to `main` by itself. It uses a key that belongs to the project and to
nobody. To make this key, or to replace it:

1. Make the two halves of a key, with no password: `ssh-keygen -t ed25519 -f version-key`.
2. In Settings → Deploy keys, add the public half (`version-key.pub`), with write access.
3. In Settings → Secrets and variables → Actions, save the private half (`version-key`) as `VERSION_KEY`.
4. In the rule of `main`, add "Deploy keys" to the bypass list.
5. Delete both files.

⚠️ The private half can write to `main`. Never put it in the project, in a message or in an issue. Without the key, a merge still
works, but the version does not go up and there is no tag.

## Before a release

1. Use the latest Electron of the same line. It has the security fixes of Chromium: `npm view electron@44 version`.
2. Run `npm run check` on a computer that has the game. GitHub has no game, so it skips the tests that read it.
3. Try the package by hand: a first installation, one over the last version, then the removal.
4. Keep the lock files. They have the exact version and the fingerprint of every package.

## Make a release

1. GitHub prepares it: the packages of both systems, the maps to try, and the list of the pull requests since the last release.
   - After an `[epic]` or a `[theme]`, it starts by itself.
   - For another version, such as a repair that players need now, start it by hand. In the "Actions" page, click **Packages**,
     then **Run workflow**, and choose the tag of the version.
2. The release waits as a draft. Only the owners of the project see it. Download its package and try it.
3. Read the notes. Under each pull request, they have the description that its text starts with (`packaging/releaseChanges.ts`).
   Then click **Publish release**. Players can now download it.

⚠️ In "Run workflow", choose a tag. With a branch, GitHub makes the packages but no release.

## The page of the project (`docs/index.html`)

It is the README as a web page, for players. GitHub Pages serves the `docs/` folder. It has no script, and loads nothing from
another site before the user clicks on the video.

It must say the same as `README.md`, so change both together. The titles of the README are pictures. After a change, draw them
again with `node tools/makeReadmeTitles.ts`.
