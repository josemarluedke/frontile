# Design System folder producer

`build.mjs` turns a Frontile build into the folder a claude.ai
[Design System artifact](https://claude.ai/artifact/5M7UeXXcx16TP3vzVFNDzd) is published
from. It publishes nothing: publishing is a separate, interactive step. The output is
deterministic: the same inputs give the same bytes.

## Running it

It reads the prerendered docs site and bundles Frontile's dist, so it needs the full build
first:

```bash
pnpm build
pnpm --filter site build
pnpm --filter site design-system
```

The folder lands in `site/dist-design-system/project/` (not committed). Options:

| Option          | Default                   | What it does                                            |
| --------------- | ------------------------- | ------------------------------------------------------- |
| `--out`         | `site/dist-design-system` | Where to write; the folder is `<out>/project/`          |
| `--overlay`     | none                      | A folder merged in at assembly time (see Overlay)       |
| `--title`       | `Frontile`                | The system's name: index `title`, README heading, cover |
| `--commit`      | `git rev-parse HEAD`      | The commit stamped into `meta` and `lastChange`         |
| `--overlay-rev` | none                      | A label for the overlay's revision (e.g. its git sha)   |
| `--site-dist`   | `site/dist`               | The prerendered site to cut demos from                  |

The build exits non-zero when a check fails. To check a folder on its own, for example
after merging an overlay into a downloaded release folder:

```bash
node site/lib/design-system/check.mjs <folder-holding-project>
```

## What it writes

| Path under `project/`            | From                                                                                      |
| -------------------------------- | ----------------------------------------------------------------------------------------- |
| `design-system.json`             | The type's index, with `editing: "code"`, `libraries: []` and a `lastChange` stamp        |
| `tokens.json`                    | `packages/theme/tokens/tokens.dtcg.json`, as the type's list-shaped families, with `meta` |
| `tokens.css`                     | `tokens.json`, compiled as the type compiles it, with the `@font-face` rules              |
| `fonts/*.woff2`                  | `@frontile/theme`'s bundled fonts                                                         |
| `README.md`                      | Consuming (live components on a canvas), then the tokens: colour, type roles, scales      |
| `components/<Name>/README.md`    | `manifest.json` (API), the `.md` lead paragraph, recipe size tokens, rendered markup      |
| `components/<Name>/preview.html` | The docs page's demos: static renditions from the prerendered site, mounted live          |
| `components/index.d.ts`          | `manifest.json`: one `<Name>Props` interface per component                                |
| `components/bundle.js`           | Ember, every Frontile export and the canvas adapter, as one classic script (see Live)     |
| `components/bundle.css`          | The full `@frontile/theme` build: Frontile's dist, the theme, previews, Markdown, layout  |
| `components/Cover/preview.html`  | The cover                                                                                 |

A component folder is named after the component its docs page documents; the other
components that page owns (or whose only demos are on it) are listed under "Parts".
Components with no docs page get an API-only README.

### Rendered markup and `data-frontile`

The prerendered HTML keeps Glimmer's rehydration markers, so each invocation in a demo's
template can be paired with exactly the elements it rendered. An invocation whose arguments
are all literals (or bound from a literal list by `{{#each}}`) gets its root element tagged:

```html
<button
  data-frontile="Button"
  data-frontile-args='{"variant":"outline"}'
  class="…"
></button>
```

Callback arguments (`@onPress`) are left out of the args. An invocation with a dynamic
argument, or whose first root belongs to another component (a closed Popover renders only
its trigger Button), is not tagged. A demo whose DOM does not line up with its template is
kept, untagged, and reported as a note.

### Live components: `components/bundle.js`

`live/` builds the bundle. It is build tooling only: nothing in it is published to npm, and
it depends on no React. One classic script assigns `window.Frontile` (the index's
`namespace`):

- `live/entry.js`: Ember's runtime and runtime template compiler, every Frontile export, and
  a booted owner with the services Frontile looks up (notifications, layout regions) and a
  router with the route names in `live/routes.mjs`.
- `live/canvas-adapter.js`: one React wrapper per component, built on the canvas's own
  `window.React`, so a Design canvas mounts `Frontile.Button` with `x-import`. A prop is an
  `@arg` when `manifest.json` lists it for that component; a lowercase or `aria-`/`data-`
  prop is an HTML attribute; any other prop is dropped with a console warning naming it.
  Modal and Drawer take their parts as `Frontile.Modal.Header`, `.Body` and `.Footer`.
- `live/bundle.mjs`: the Rollup build. Frontile's templates compile to wire format and
  Embroider's macros are evaluated with the site as the app. The output is minified,
  ASCII-only, carries the type's `/* @ds-bundle: … */` header and has no literal `</script`
  or `<!--`.

The build fails when `bundle.js` is over 2 MB (`BUNDLE_BUDGET` in `validate.mjs`; the type
itself allows 6 MB), and prints its size on every run. The top README's Consuming section,
generated in `readme.mjs`, tells a canvas how to install and use it, including copying
`components/index.d.ts`, which the canvas's Properties panel reads for dropdowns.

### Live previews

Each demo is also compiled from its `gts preview` fence (`live/demos.mjs`): content-tag and
Babel, as the docs site compiles it. Frontile, Ember and Glimmer imports stay imports and
resolve at run time from the bundle (`Frontile.modules`); anything else the demo imports
(the site's demo icons and helpers) is bundled into it. The preview writes each demo's
static rendition followed by a script that mounts the live demo in its place; without the
bundle, or if the demo fails, the static rendition stays. Which demos a preview holds is
decided on the static renditions alone, so the static preview is unchanged; live scripts are
then added while the preview stays under the type's 256 KB cap, and a demo whose script
does not fit stays static (the build lists them). The README's rendered markup and its
`data-frontile` tags are unchanged: they remain the reference for what props can't express.

`live/canvas-test/Main.dc.html` is a canvas test board that exercises the live components on
a Design canvas; its README says how to run it.

### Theme

The artifact sets `data-theme` on the preview's `<html>`; Frontile themes with `.light` and
`.dark` classes. Every preview carries a small script mirroring one onto the other.

## Checks

- **Format:** paths, required files, size caps, the index marker, `tokens.json` names and
  values, preview markers and forbidden tags, `data-frontile` tags naming a real component
  with JSON args.
- **Bundle:** `components/bundle.js` within the 2 MB budget, with the header and a namespace
  matching the index, ASCII-only, no `</script` or `<!--`.
- **Ship only what exists:** every class named in a Markdown file (`class="…"` attributes,
  and inline code shaped like a utility) must be defined in `bundle.css`. A few classes that
  Frontile's markup carries but no stylesheet defines are listed, with the reason, in
  `NO_CSS_CLASSES` in `classes.mjs`.

## Overlay

`--overlay <dir>` merges a folder laid out like `project/`:

- `README.md` is inserted into the generated README, below its title and version line.
- `tokens.json` is merged: its lists are appended to the generated families (`color.tokens`,
  `type.fonts`, `type.groups`, `type.families`, any `{tokens: […]}` family).
- Any other file is added at its path. Replacing a generated file is an error, and so is a
  `design-system.json` (use `--title`).

The overlay's content hash is stamped into `tokens.json` `meta.overlayHash` and the index's
`lastChange`. Classes the overlay names are scanned into `bundle.css`, so the check covers
them too.

## Releases

`.github/workflows/release-design-system.yml` runs on every `v*` tag. It builds this folder
from the tag, checks that `tokens.json` `meta` and the index's `lastChange` carry the tag's
version and commit, and attaches it to the tag's GitHub release as
`frontile-design-system-<version>.tgz` (one `project/` folder inside). That asset is the
input to the interactive publish step. A tag is pushed before its release is published, so
publishing the release runs the workflow again to attach the asset if the tag run found no
release; whichever run comes second sees the asset and stops. To rebuild and replace an
asset, run the workflow by hand with the tag.

The release notes' "Exports" section comes from `site/lib/release/exports-diff.mjs`, which
the Release Drafter workflow runs on every push to `main`. It diffs the committed
`tokens.dtcg.json` and `manifest.json` (args, variants, defaults, deprecations) and lists
the files changed under `skills/frontile/`, against the previous `v*` tag:

```bash
node site/lib/release/exports-diff.mjs                    # HEAD against the last tag
node site/lib/release/exports-diff.mjs --from v0.18.18 --to v0.18.19
```
