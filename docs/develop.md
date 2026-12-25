# Developing the plugin

How to check, test and release this plugin.

## Check and test

With Node 26.15.1 or later:

```sh
cp dev/package.json dev/package-lock.json .
npm ci --ignore-scripts
npm run format
npm run check
npm test
npm run test:page
```

`check` runs TypeScript, Biome and Pi Roam's own check of a plugin. `npm test` starts real Pi servers in temporary folders;
`test:page` draws the pages against stand-ins. Neither needs a browser, a model or your Pi.

The plugin has no dependency of its own, and no `package.json` at its top: with one, Pi runs `npm` to install the plugin,
and fails on a machine that has none. So it is kept in `dev/`, and Git ignores the copy you work with; copy a change to it
back to `dev/`. It pins `marked-cjk-friendly` to the version Pi Roam 1.10.0 ships, for
the tests only: 0.1.4 draws no bold text with the Markdown package Pi Roam uses. The server tests load a copy of the sources
(`test/plugin-copy.ts`), as a repository with Pi Roam in its `node_modules` can't be loaded itself.

## Try it in a Pi

```sh
pi-roam plugin install <this folder>
```

An edit waits until you press **Apply** on the Plugins page.

## Changing what is stored

A shipped table or kind never changes: `store.ts` evolves it with `evolveTable`, `contract.ts` with `.evolve`, and `server.ts`
says what holders of older versions get.

`test/stores/` holds what each version wrote, as readable files with invented posts. `test/upgrade.test.ts` opens every one
with the version you are working on.

```sh
npm run stores -- --check    # this version stores what the newest file says
npm run stores               # keeps this version's: when it stores something new, before its release
```

Name a new file in `VERSIONS` (`test/old-stores.ts`). The header of `test/stores/make.ts` says how to check a file against the
sources of its version.

## The names

The plugin is `hoan.blogs`. The name stands in every id: its tables, its kind, its tools. Pi finds your posts by it, so it can't
change with the repository's.
