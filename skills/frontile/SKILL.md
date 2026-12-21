---
name: frontile
description: Build UI with Frontile, the Ember.js component library, in an app that depends on it. Use this whenever writing or editing `.gts`/`.gjs` templates that render Frontile components (Button, Input, Select, Modal, Drawer, Table, Listbox, Autocomplete, Alert, and the rest), choosing between similar Frontile components, styling them with the semantic color system, or upgrading code that still uses the pre-0.18 `@intent`/`@appearance` arguments. Also use it when a Frontile component renders unstyled, when a color class like `bg-primary-500` does not work, or when you need a component's exact arguments.
---

# Frontile

An Ember.js component library styled with Tailwind CSS and Tailwind Variants. Everything
ships from the single `frontile` package; `@frontile/theme` supplies the styling system.

This skill carries judgment and routes to facts. It does not restate argument lists, types,
or defaults. Those live in the declarations on disk, they are version-exact there, and any
copy kept here would go stale on the next release.

## Get the facts before writing the code

Look arguments up rather than recalling them. A wrong guess does not always fail: on 0.18.x
an old spelling still works and only logs a deprecation warning, and from 0.19 a production
build silently ignores it. In this order:

**1. `node_modules/frontile/declarations/**/*.d.ts` — prefer this.**
Authoritative for arguments, types, defaults, and deprecations. Version-exact by
construction, and no network. `frontile` publishes `declarations/`, and Glint needs it, so
every consuming app already has it. The JSDoc is complete, with `@defaultValue` for
defaults:

```ts
/**
 * The button variant. …
 *
 * @defaultValue 'solid'
 */
variant?: 'solid' | 'soft' | 'subtle' | 'outline' | 'ghost' | 'plain' | 'custom' | …;
```

On 0.18.x, an argument on its way out carries a `@deprecated` tag naming its replacement;
never use one in new code. From 0.19 the removed arguments are gone from the declarations,
so Glint rejects them as unknown.

Two more files ship beside the declarations, version-exact for the same reason:

- `node_modules/frontile/manifest.json` — every component's arguments, variants, slots, yielded
  blocks, and deprecations as one JSON document. Read it to scan or compare across
  components (which ones take `@size`, which arguments are deprecated) without opening a
  `.d.ts` per component.
- `node_modules/@frontile/theme/tokens/tokens.dtcg.json` — the resolved value of every design
  token (colors per light and dark scheme, fonts, radii, shadows), in the W3C DTCG format. Read
  it when you need an actual value, such as the hex behind `bg-primary-firm`. The
  same values as CSS custom properties are in `tokens/tokens.css` beside it.

**2. `https://frontile.dev/docs/components/<category>/<name>.md`** — prose, usage examples,
and yielded blocks, which the declarations cannot give. Categories are `buttons`,
`collections`, `disclosure`, `forms`, `layout`, `navigation`, `notifications`, `overlays`,
`status`, `utilities`. Fetch the `.md`, not the HTML page.

**3. `https://frontile.dev/llms.txt`** — the index, when the component's name is not yet
known. Component entries carry a one-line description, so the right one can usually be
picked without fetching anything else. Guide pages are listed without descriptions.

For bulk reading, `llms-components.txt`, `llms-theming.txt`, and `llms-migrations.txt` hold
those sections in full. `llms-full.txt` holds everything and is large enough (~1.2 MB) that
it is rarely the right choice.

Tiers 2 and 3 always describe the latest release, while tier 1 matches the installed
version. Where they disagree about an argument, tier 1 wins.

**With no `node_modules` to read** (claude.ai, a chat with no repository, an app not yet
installed), tier 1 is unavailable: start at tier 2, or tier 3 when the component is unknown,
and say in your answer that it describes the latest Frontile release. frontile.dev also
serves the manifest at `https://frontile.dev/component-manifest.json`, for the same
release.

## The four things most likely to go wrong

Detail for each is in the reference files below.

1. **There is no numbered color scale.** `bg-primary-500` does not exist. Colors are
   semantic categories with named levels: `bg-primary-firm`, `text-on-primary-firm`.
2. **`eq` is not importable from `@ember/helper`.** Reaching for it is a compile error.
3. **Tailwind skips `node_modules`.** Without the `@source` directives in the app's
   stylesheet, every Frontile class is purged and components render unstyled with no error
   anywhere. If components look unstyled, check this before anything else.
4. **`@color` and `@variant` are the current styling arguments.** The pre-0.18 `@intent` and
   `@appearance` only warn on 0.18.x, and from 0.19 fail a development assertion but are
   silently ignored in production. Older examples and nearby call sites are not evidence that
   a spelling is current. See `references/api-naming.md` when upgrading or when one appears.

## References

Load only what the task needs.

| Task                                                 | Read                                                 |
| ---------------------------------------------------- | ---------------------------------------------------- |
| Writing or editing any `.gts` that renders Frontile  | `references/gts-conventions.md`                      |
| Setting or changing colors, variants, or styling     | `references/colors.md`                               |
| Seeing `@intent`/`@appearance`, or upgrading to 0.19 | `references/api-naming.md`                           |
| Choosing between similar components                  | `references/component-selection.md`                  |
| A component's exact arguments                        | The declarations, tier 1 above, not a reference file |

## Before you finish (required)

The last step of any task that edited a template, before you report the work done.

1. **Run the app's UI gate**: the command the app names for checking UI work, in its
   `AGENTS.md`, `CLAUDE.md` or UI contract (often `lint:ui`). If it names none, run
   `npx ember-template-lint <changed files>` and `npx ember-tsc --noEmit`.
2. **Fix every error and run the gate again**, three runs at most. An error is wrong code:
   an unknown token class, a deprecated argument, a type error. Each `frontile/*` message
   names its fix.
3. **Settle every `frontile/*` warning**: use the component it names, or keep the raw
   element and give the reason in your hand-off.
4. **Report anything still failing** after the third run, quoting the messages.

The task is done when the gate is clean, or when your hand-off lists what is left. A
`template-lint-disable` comment carries its reason beside it, and new code passes on its
own rather than through the app's `.lint-todo` baseline.
