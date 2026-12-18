---
title: Template Lint
order: 5
category: get-started
subcategory: ai
---

# Template Lint

`frontile/template-lint` is an [ember-template-lint](https://github.com/ember-template-lint/ember-template-lint)
plugin for apps that use Frontile. It checks templates against the design tokens and the
[component manifest](./component-manifest.md) of the Frontile version you have installed,
so it catches the mistakes a type checker cannot: a color class that does not exist, an
argument that was renamed, a hand-built `<select>` beside a Frontile `Select`.

It is written for agents as much as for people. An agent that runs it gets a precise
error to fix rather than a rule to remember.

## Rules

| Rule                                 | Default | Reports                                                                                  |
| ------------------------------------ | ------- | ---------------------------------------------------------------------------------------- |
| `frontile/no-unknown-token-class`    | error   | A class in a Frontile namespace that names no token; numbered palette and raw colors     |
| `frontile/no-deprecated-args`        | error   | A deprecated argument, argument value or wrapper-package import, with its replacement    |
| `frontile/prefer-frontile-component` | warning | A raw `<button>`, `<input>`, `<select>`, `<textarea>` or `<table>`, naming the component |

**`no-unknown-token-class`** checks only the namespaces Frontile owns, and every other class
passes:

- semantic color utilities on any color property (`bg-`, `text-`, `border-`, `ring-`,
  `fill-` and the rest) and the `on-` contrast colors, such as `text-on-primary-firm`;
- type roles: `font-<role>` and `text-<role>-<size>`;
- `shadow-elevation-*` and `rounded-*`.

It also rejects Tailwind's numbered palette (`bg-teal-600`) and colors written inline
(`bg-[#0f766e]`, `text-[rgb(…)]`), because both bypass the theme and its dark mode. It does
not check that every Tailwind class exists: a class such as `p-13` is a general Tailwind
linter's job.

**`no-deprecated-args`** reads the deprecations from the manifest, so the messages carry
Frontile's own migration notes:

```
`@intent` on `<Button>` is deprecated. Use `color`. `default` is now `neutral`.
```

**`prefer-frontile-component`** is a warning because a raw element is sometimes the right
call. Address or explain each one rather than suppressing it.

## Set it up

Add the plugin and its recommended configuration to `.template-lintrc.js`:

```js
module.exports = {
  plugins: ['frontile/template-lint'],
  extends: ['recommended', 'frontile:recommended']
};
```

The plugin imports `ember-template-lint` from your app, so it works with the version you
already have (6 or later).

### Allow your app's own classes

An app that defines its own colors or utilities in a Frontile namespace lists them in
`allow`. An entry ending in `*` is a prefix; any other entry is an exact class:

```js
module.exports = {
  plugins: ['frontile/template-lint'],
  extends: ['recommended', 'frontile:recommended'],
  rules: {
    'frontile/no-unknown-token-class': [
      'error',
      { allow: ['bg-brand-*', 'text-on-brand'] }
    ]
  }
};
```

Keep the list short and say why each entry is there. Every entry is a class an agent will
treat as valid.

### Raise a severity

You may make `prefer-frontile-component` an error. Keep the two error rules at `error`:
they report code that is wrong, not a matter of taste.

### Existing code

On an app with existing violations, record them once with ember-template-lint's
[todo feature](https://github.com/ember-template-lint/ember-template-lint#todos)
(`ember-template-lint . --update-todo`) so new and edited code is held to the rules from the
first day. A one-off exception takes a `template-lint-disable` comment with the reason
written beside it.

## A single UI gate: `lint:ui`

Give agents one command to run before they finish UI work: template lint with this plugin,
plus Glint, which catches wrong argument names and invalid values:

```json
{
  "scripts": {
    "lint:ui": "ember-template-lint . && ember-tsc --noEmit"
  }
}
```

Name the command wherever your agents read project instructions, such as `AGENTS.md` or
`CLAUDE.md`. The [Frontile skill](./skill.md) tells an agent to run the command the app
names, and to fall back to `ember-template-lint` plus `ember-tsc --noEmit` when it names
none.

## Lint on every edit: a Claude Code hook

A `PostToolUse` hook can lint each `.gts` or `.gjs` file as an agent saves it and hand any
errors straight back. It lints one file, so it stays fast; leave Glint to `lint:ui` and CI.

`.claude/settings.json`:

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Edit|MultiEdit|Write",
        "hooks": [
          { "type": "command", "command": ".claude/hooks/template-lint.sh" }
        ]
      }
    ]
  }
}
```

`.claude/hooks/template-lint.sh` (make it executable):

```sh
#!/bin/sh
# Lint the template file Claude just edited; exit 2 shows the errors to Claude.
file=$(jq -r '.tool_input.file_path // empty')
case "$file" in
  *.gts | *.gjs) ;;
  *) exit 0 ;;
esac
npx ember-template-lint --quiet "$file" >&2 || exit 2
```

`--quiet` leaves warnings to `lint:ui`, so the hook interrupts only for errors. Keep CI
running template lint and Glint as the final check.
