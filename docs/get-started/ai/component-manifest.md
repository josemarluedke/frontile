---
title: Component Manifest
order: 4
category: get-started
subcategory: ai
---

# Component Manifest

`manifest.json` is one JSON file listing every component in the `frontile` package with
its arguments, variants, slots, yielded blocks and deprecations. It is meant for tools: lint
rules, agents, and anything that compares one Frontile release with another.

It holds the same facts as the type declarations and the API tables on this site, in a shape
a script can read without a TypeScript compiler.

## Where to get it

| Source                                                 | Version                                   |
| ------------------------------------------------------ | ----------------------------------------- |
| `node_modules/frontile/manifest.json`                  | Exactly the version installed in your app |
| [`/component-manifest.json`](/component-manifest.json) | The version this site was built from      |

Prefer the installed copy: it always matches the code your app runs. In Node it resolves as
a package export:

```js
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const manifest = require('frontile/manifest.json');
```

## What is in it

```json
{
  "schemaVersion": 1,
  "frontileVersion": "0.18.18",
  "components": [
    {
      "name": "Button",
      "import": "import { Button } from 'frontile';",
      "category": "buttons",
      "description": "The Button component can be used to trigger an action, such as submitting a form, opening a modal, and more.",
      "source": "src/components/buttons/button.gts",
      "element": "HTMLButtonElement",
      "recipe": "button",
      "args": [
        {
          "name": "variant",
          "type": "\"solid\" | \"soft\" | \"subtle\" | \"outline\" | …",
          "required": false,
          "values": ["solid", "soft", "subtle", "outline", "…"],
          "default": "solid",
          "description": "The button variant. …",
          "deprecatedAliases": [
            {
              "arg": "appearance",
              "values": {
                "default": "solid",
                "outlined": "outline",
                "minimal": "plain"
              }
            }
          ]
        }
      ],
      "variants": {
        "variant": { "values": ["solid", "soft", "…"], "default": "solid" },
        "size": {
          "values": ["xs", "sm", "md", "lg", "xl", "2xl"],
          "default": "md"
        }
      },
      "slots": [],
      "blocks": [
        {
          "name": "default",
          "yields": "[{ classNames: string; isLoading: boolean; }]",
          "params": [
            {
              "type": "Object",
              "properties": [
                { "name": "classNames", "type": "string" },
                { "name": "isLoading", "type": "boolean" }
              ]
            }
          ]
        }
      ],
      "deprecatedImports": ["@frontile/buttons"]
    }
  ]
}
```

Values marked `…` are shortened here; the file has them in full.

### Top level

| Field             | Type   | Meaning                                                                        |
| ----------------- | ------ | ------------------------------------------------------------------------------ |
| `schemaVersion`   | number | The version of this format. See [Versioning](#versioning).                     |
| `frontileVersion` | string | The `frontile` release the file describes.                                     |
| `components`      | array  | One entry per public component, sorted by `name`. See [Component](#component). |

### Component

| Field               | Type           | Meaning                                                                                                                              |
| ------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `name`              | string         | The exported name, as written in a template: `Button`, `ModalHeader`.                                                                |
| `import`            | string         | The import statement to use. From `frontile` when the package root exports it, otherwise from its `frontile/<category>` subpath.     |
| `category`          | string         | The `frontile/<category>` subpath that exports it: `buttons`, `forms`, `overlays`, ….                                                |
| `description`       | string         | One sentence: the lead of the component's docs page, else its JSDoc. Empty when it has neither, which is common for sub-components.  |
| `source`            | string         | Its source file, relative to the package. Informational; not published in the package.                                               |
| `element`           | string \| null | The element `...attributes` lands on, such as `HTMLButtonElement`; `null` when there is none.                                        |
| `recipe`            | string \| null | The `@frontile/theme` style it renders with, the key a `registerCustomStyles` override replaces. `null` for unstyled components.     |
| `args`              | array          | Its arguments, sorted by name. See [Arg](#arg).                                                                                      |
| `variants`          | object         | The recipe's variant axes, keyed by axis. See [Variant](#variant).                                                                   |
| `slots`             | string[]       | The keys `@classes` accepts. Empty when the component takes no `@classes`.                                                           |
| `blocks`            | array          | Its named blocks and what each yields. See [Block](#block).                                                                          |
| `deprecatedImports` | string[]       | Deprecated packages that still re-export it, such as `@frontile/buttons`. Importing from them works and warns; use `import` instead. |

### Arg

| Field               | Type                                | Meaning                                                                                                                  |
| ------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `name`              | string                              | Without the `@`: `variant` is `@variant` in a template.                                                                  |
| `type`              | string                              | The TypeScript type, as text.                                                                                            |
| `required`          | boolean                             | Whether the component requires it.                                                                                       |
| `values`            | string[]                            | Present only when the type is a union of string literals: the accepted values.                                           |
| `default`           | string \| number \| boolean \| null | The documented default (`@defaultValue`), when it is a literal. `null` when none is documented or it is not a literal.   |
| `defaultText`       | string                              | Present only when the documented default is not a literal, such as `{ padding: 16 }` or a sentence; the text as written. |
| `description`       | string                              | The JSDoc description, as Markdown.                                                                                      |
| `deprecated`        | string                              | Present only on a deprecated arg: the deprecation message, which names the replacement.                                  |
| `internal`          | boolean                             | Present only on an arg that Frontile's own yielded components pass. Not for consumers to set.                            |
| `deprecatedAliases` | array                               | Older spellings that still work and map onto this arg. Always present; usually empty.                                    |

Each `deprecatedAliases` entry is one of two shapes:

- `{ "arg": "intent", "values": { "default": "neutral" } }`: the old arg `@intent` still
  works and feeds this arg. `values` maps the old arg's values that were renamed in the move;
  a value not listed kept its spelling.
- `{ "value": "transparent", "replacement": "ghost" }`: a value of this arg that still works
  but is deprecated in favour of `replacement`.

The old arg also appears in `args` under its own name, with `deprecated` set.

### Variant

| Field     | Type           | Meaning                                                                                                  |
| --------- | -------------- | -------------------------------------------------------------------------------------------------------- |
| `values`  | string[]       | The axis's values, in the recipe's order. A boolean axis lists `"true"` (and `"false"` if it styles it). |
| `default` | string \| null | The recipe's `defaultVariants` value for the axis, or `null`.                                            |

Variant axes and args are related but not the same thing. Most axes are set from the arg of
the same name; some are internal state (`isLoading`, `hasStartContent`) with no arg; and a
component may pass its own default instead of leaving the axis unset. So an arg's `default`
and its axis's `default` can differ, and for what a consumer gets by omitting an arg, the
arg's `default` is the one to read. When both are documented and disagree, the build lists
them as warnings.

### Block

| Field    | Type   | Meaning                                                                                                                                           |
| -------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`   | string | The block name; `default` is the main block.                                                                                                      |
| `yields` | string | The block's parameters as a TypeScript tuple, as text. Yielded sub-components read `ModalHeader (labelledById bound)`, naming the args pre-bound. |
| `params` | array  | One entry per positional parameter: its `type`, and for an object parameter its `properties` (`name`, `type`).                                    |

## Naming things in the manifest

Tools that refer to part of a component's API use these names:

| Name                      | Refers to             |
| ------------------------- | --------------------- |
| `Button`                  | the component         |
| `Button.@variant`         | one of its args       |
| `Button.@variant=outline` | one value of that arg |

## What it leaves out

- **Recipe class strings.** Which Tailwind classes a variant applies changes with every
  restyle; the `@frontile/theme` source shows those changes.
- **Legacy packages.** `@frontile/forms-legacy` and `@frontile/changeset-form` are not part
  of `frontile` and are not listed. The deprecated re-export packages appear only as
  `deprecatedImports`.
- **Internal components** that `frontile` does not export.

## Versioning

`schemaVersion` is independent of Frontile's own version.

- **Adding** a field, or a new shape of `deprecatedAliases` entry, can ship in any release
  and does not change `schemaVersion`. Readers should ignore fields they do not know.
- **Removing or renaming** a field, or changing what one means or its type, increases
  `schemaVersion` by one and is called out in the release notes. A reader built for one
  `schemaVersion` should refuse any other rather than guess.

## How it is kept current

The `frontile` build writes `manifest.json` after emitting its type declarations, and the
file is committed. CI rebuilds it and fails when it differs from the committed copy, so any
change to an arg, a variant or a default shows up in review as a change to the manifest.
