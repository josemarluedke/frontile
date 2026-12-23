---
title: Upgrading to v0.19
order: 1
category: migrations
subcategory: v0.19
---

# Upgrading to v0.19

v0.19 removes what v0.18 deprecated. Every replacement already exists in
0.18.x, and the v0.18 guides below hold the actual mappings. One change has no
deprecation warning: [Table footer columns](#table-footer-columns).

## The short version

1. Upgrade to the latest 0.18.x.
2. Run your app and your test suite, and fix every Frontile deprecation
   warning. Each one names its replacement.
3. Upgrade to v0.19.
4. Run your test suite again, in a development build. Any removed argument you
   missed now fails an assertion that names the replacement.

Step 4 matters because production builds strip those assertions. A removed
argument that reaches production is silently ignored. The
[v0.19 release notes](../../releases/v0.19.md#what-breaks-and-how-loudly) list
what each one falls back to, including the two that change behavior:
`FormFeedback @intent` and the notifications `appearance` option.

## Table footer columns

`@footerColumns` on Table now renders each column's `value` and `Cell`. Before
v0.19 both were ignored and only `name` was shown. A footer cell has no row, so
they receive `column` and `items`, not `row`.

If you reuse your body columns as footer columns, a `value` or `Cell` that reads
`row` throws. Give the footer its own columns:

```ts
import type { FooterColumnConfig } from 'frontile';

footerColumns = [
  { key: 'name', name: 'Total' },
  {
    key: 'price',
    name: 'Price',
    value: ({ items }) => items.reduce((sum, item) => sum + item.price, 0)
  }
] as const satisfies FooterColumnConfig<Product>[];
```

Footer columns annotated as `ColumnConfig<T>[]` need the type
`FooterColumnConfig<T>[]`. See
[Custom Footer Cells](../../../packages/frontile/src/components/collections/table.md#custom-footer-cells).

## Checklist

- [ ] Imports moved from `@frontile/*` packages to `frontile`
      ([Package Consolidation](../v0.18/package-consolidation.md))
- [ ] Off `@frontile/forms-legacy` ([Forms Legacy](../v0.18/forms-legacy.md))
- [ ] Off `@frontile/changeset-form` ([Changeset Form](../v0.18/changeset-form.md))
- [ ] No `@appearance`/`@intent` on components, no `@radius` on Chip, no
      `@onClick` on CloseButton
      ([Component API Naming](../v0.18/component-api-naming.md))
- [ ] Notifications use `status`, not `appearance`, in `add()` calls and in
      `config/environment.js`
- [ ] No imports of `FrontileStickyOptions` or the `@frontile/theme`
      `forms-legacy` recipes
- [ ] Any Modal, Drawer, Popover or other overlay used from a `.hbs` template is
      re-exported from your app or moved to `.gts`
      ([release notes](../../releases/v0.19.md#hbs-templates))
- [ ] Table `@footerColumns` typed as `FooterColumnConfig`, with no `value` or
      `Cell` that reads `row` ([Table footer columns](#table-footer-columns))
- [ ] `@frontile/*` packages other than `@frontile/theme` removed from
      `package.json`
- [ ] Test suite run in a development build, with no failed assertions
