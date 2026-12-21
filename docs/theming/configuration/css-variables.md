---
title: CSS Variables
order: 11
category: theming
subcategory: configuration
---

# CSS Variables Reference

Complete reference of CSS variables available in Frontile's theme system for customization.

## How CSS Variables Work

Frontile uses CSS variables in two ways:

### 1. Theme Variables (`@theme` block)

Variables defined in the `@theme` block automatically generate Tailwind utility classes:

```css
@theme {
  --radius: 8px;        /* Generates: rounded utility */
  --radius-xl: 12px;    /* Generates: rounded-xl utility */
}
```

These are the primary customization points for design tokens.

### 2. Component Variables (`:root` or theme selectors)

Variables defined in `:root` or theme-specific selectors are for component-specific values:

```css
:root {
  --modal-lg: 32rem;    /* Used by Modal component */
  --drawer-md: 28rem;   /* Used by Drawer component */
}
```

## Typography Variables

### Font Families

```css
@theme {
  --font-header: system-ui, sans-serif;
  --font-body: system-ui, sans-serif;
  --font-code: 'Courier New', monospace;
  --font-label: system-ui, sans-serif;
  --font-caption: system-ui, sans-serif;
  --font-marquee: system-ui, sans-serif;
}
```

### Text Styles

Frontile provides text style variables. Each text style category has multiple size variants:

- **Marquee**: `--text-marquee-5xs` through `--text-marquee-3xl`
- **Header**: `--text-header-4xs` through `--text-header-3xl`
- **Strong**: `--text-strong-4xs` through `--text-strong-3xl`
- **Body**: `--text-body-5xs` through `--text-body-3xl`
- **Code**: `--text-code-sm`, `--text-code-md`
- **Caption**: `--text-caption-sm`, `--text-caption-md`
- **Label**: `--text-label-nano` through `--text-label-3xl`

Each text style includes font-size, font-family, font-weight, letter-spacing, and line-height properties.

See [Typography documentation](../design-tokens/typography.md) for detailed information.

## Layout Variables

### Border Width

```css
@theme {
  --border-width-thin: 0.5px;
  --border-width-default: 1px;
  --border-width-heavy: 2px;
  --border-width-aggressive: 4px;
}
```

**Generated utilities:** `border-thin`, `border`, `border-heavy`, `border-aggressive`

### Border Radius

Every step is derived from a single `--radius` base, so you can dial the
roundness of the whole library with one value:

```css
@theme {
  --radius: 0.5rem;                          /* 8px — the one knob */
  --radius-none: 0px;
  --radius-xs: calc(var(--radius) * 0.25);   /* 2px */
  --radius-sm: calc(var(--radius) * 0.5);    /* 4px */
  --radius-md: calc(var(--radius) * 0.75);   /* 6px */
  --radius-lg: calc(var(--radius) * 1);      /* 8px */
  --radius-xl: calc(var(--radius) * 1.5);    /* 12px */
  --radius-2xl: calc(var(--radius) * 2);     /* 16px */
  --radius-3xl: calc(var(--radius) * 3);     /* 24px */
  --radius-4xl: calc(var(--radius) * 4);     /* 32px */
  --radius-default: calc(var(--radius) * 2.5); /* 20px */
  --radius-pill: 9999px;
}
```

**Generated utilities:** `rounded-none`, `rounded-xs`, `rounded-sm`, `rounded-md`, `rounded`, `rounded-lg`, `rounded-xl`, `rounded-2xl`, `rounded-3xl`, `rounded-4xl`, `rounded-default`, `rounded-pill`

To make every component softer or sharper, override `--radius` alone — the rest
of the scale follows:

```css
@theme {
  --radius: 0.75rem; /* menus 18px, list items 12px, modals 24px */
}
```

```css
@theme {
  --radius: 0; /* square everything off */
}
```

`--radius-none` and `--radius-pill` are absolutes and deliberately do not scale,
so `rounded-full` buttons stay pills at any base value.

### Icon Sizes

```css
@theme {
  --size-icon-pico: /* ... */;
  --size-icon-nano: /* ... */;
  --size-icon-micro: /* ... */;
  --size-icon-3xs: /* ... */;
  --size-icon-2xs: /* ... */;
  --size-icon-xs: /* ... */;
  --size-icon-sm: /* ... */;
  --size-icon-md: /* ... */;
  --size-icon-lg: /* ... */;
  --size-icon-xl: /* ... */;
  --size-icon-2xl: /* ... */;
  --size-icon-3xl: /* ... */;
  --size-icon-kilo: /* ... */;
  --size-icon-mega: /* ... */;
}
```

**Generated utilities:** `size-icon-pico` through `size-icon-mega`

See [Icon Sizes documentation](../design-tokens/icons.md) for usage guidelines.

### Elevation Shadows

```css
@theme {
  --shadow-elevation-0: /* ... */;
  --shadow-elevation-1: /* ... */;
  --shadow-elevation-2: /* ... */;
  --shadow-elevation-3: /* ... */;
  --shadow-elevation-4: /* ... */;
  --shadow-elevation-5: /* ... */;
}
```

**Generated utilities:** `shadow-elevation-0` through `shadow-elevation-5`

See [Elevation documentation](../design-tokens/elevation.md) for usage guidelines.

### Opacity

```css
@theme {
  --opacity-hover: .8;
  --opacity-disabled: .5;
}
```

**Generated utilities:** `opacity-hover`, `opacity-disabled`

## Component Variables

These variables are used by specific Frontile components and should be defined in `:root` or theme-specific selectors (not in `@theme` block):

### Modal Sizes

```css
:root {
  --modal-xs: 22rem;
  --modal-sm: 30rem;
  --modal-md: 35rem;
  --modal-lg: 48rem;
  --modal-xl: 60rem;
  --modal-full: 100%;
}
```

### Drawer Sizes

```css
:root {
  --drawer-xs: 22rem;
  --drawer-sm: 30rem;
  --drawer-md: 48rem;
  --drawer-lg: 64rem;
  --drawer-xl: 80rem;
  --drawer-full: 100%;

  /* Top/bottom drawers: a share of the screen height, between a min and a max */
  --drawer-vertical-xs: clamp(12rem, 25svh, 22rem);
  --drawer-vertical-sm: clamp(16rem, 40svh, 30rem);
  --drawer-vertical-md: clamp(20rem, 55svh, 48rem);
  --drawer-vertical-lg: clamp(24rem, 70svh, 64rem);
  --drawer-vertical-xl: clamp(28rem, 85svh, 80rem);
}
```

`--drawer-*` set the width of left/right drawers. Top/bottom drawers use `--drawer-vertical-*` for their height, because the side-panel widths are taller than a phone screen. `--drawer-full` is used for both.

## Color Variables

**Important:** Color variables should be customized using JavaScript configuration, not CSS variables directly. See [Color Customization](customization.md#customizing-colors) for details.

Frontile's semantic colors use a system that automatically calculates:
- Light and dark theme variations
- Contrasting text colors (`on-{color}` classes)
- Colors in OKLCH format for perceptual uniformity

## Overriding Variables

### Global Overrides

Override in the `@theme` block for design tokens:

```css
@import "@frontile/theme";

@theme {
  --radius: 12px;
  --border-width-default: 2px;
  --opacity-hover: .9;
  --size-icon-md: 20px;
}
```

### Theme-Specific Overrides

Use theme selectors for per-theme customization:

```css
/* Light theme - targets .light AND .theme-inverse within .dark */
.light,
.dark .theme-inverse {
  --opacity-hover: .85;
  --shadow-elevation-2: 0px 4px 12px rgba(0, 0, 0, 0.1);
}

/* Dark theme - targets .dark AND .theme-inverse within .light */
.dark,
.light .theme-inverse {
  --opacity-hover: .75;
  --shadow-elevation-2: 0px 4px 12px rgba(0, 0, 0, 0.3);
}
```

**Why both selectors?** This ensures customizations apply to:
- Regular theme usage (`.light` or `.dark`)
- Theme-inverse sections (`.theme-inverse` within opposite theme)

### Component-Specific Overrides

Override component variables in `:root`:

```css
:root {
  --modal-lg: 48rem;
  --drawer-md: 32rem;
}
```

Or per-theme:

```css
.dark {
  --modal-lg: 56rem;
}
```

## Usage Examples

### Example 1: Customize Border Radius

```css
@theme {
  /* Softer corners throughout the app */
  --radius: 12px;
  --radius-xl: 20px;
  --radius-pill: 9999px;
}
```

### Example 2: Adjust Icon Sizes

```css
@theme {
  /* Slightly larger icons */
  --size-icon-sm: 15px;
  --size-icon-md: 19px;
  --size-icon-lg: 23px;
}
```

### Example 3: Theme-Specific Shadows

```css
/* Subtler shadows in light mode */
.light,
.dark .theme-inverse {
  --shadow-elevation-1: 0px 1px 3px rgba(0, 0, 0, 0.05);
  --shadow-elevation-2: 0px 2px 8px rgba(0, 0, 0, 0.08);
}

/* Stronger shadows in dark mode */
.dark,
.light .theme-inverse {
  --shadow-elevation-1: 0px 2px 4px rgba(0, 0, 0, 0.3);
  --shadow-elevation-2: 0px 4px 12px rgba(0, 0, 0, 0.4);
}
```

### Example 4: Custom Font Families

```css
@font-face {
  font-family: 'Inter';
  src: url('/fonts/inter-var.woff2') format('woff2');
  font-weight: 100 900;
}

@theme {
  --font-header: 'Inter', system-ui, sans-serif;
  --font-body: 'Inter', system-ui, sans-serif;
  --font-label: 'Inter', system-ui, sans-serif;
}
```

### Example 5: Adjust Component Sizes

```css
:root {
  /* Larger modals for desktop */
  --modal-md: 36rem;
  --modal-lg: 48rem;
  --modal-xl: 64rem;
}

/* Smaller on mobile */
@media (max-width: 768px) {
  :root {
    --modal-md: 90vw;
    --modal-lg: 90vw;
  }
}
```

## Best Practices

### Use @theme for Design Tokens

Always use `@theme` block for variables that should generate utility classes:

```css
/* ✓ Good */
@theme {
  --radius: 10px;
}

/* ✗ Avoid */
:root {
  --radius: 10px;  /* Won't generate rounded utility */
}
```

### Use :root for Component Values

Use `:root` for component-specific values that don't need utilities:

```css
/* ✓ Good */
:root {
  --modal-lg: 48rem;
  --drawer-md: 32rem;
}
```

### Keep Theme Selectors Consistent

Always use both selectors for theme-specific overrides:

```css
/* ✓ Good - covers all cases */
.light,
.dark .theme-inverse {
  --opacity-hover: .85;
}

/* ✗ Incomplete - misses .theme-inverse */
.light {
  --opacity-hover: .85;
}
```

### Document Your Customizations

Add comments to explain custom values:

```css
@theme {
  /* Brand requires 16px minimum for icon clarity */
  --size-icon-md: 20px;

  /* Softer corners match brand guidelines */
  --radius: 12px;
}
```

## Runtime Customization

CSS variables can be changed at runtime using JavaScript:

```js
// Change globally
document.documentElement.style.setProperty('--radius', '16px');

// Change for specific element
element.style.setProperty('--opacity-hover', '0.9');

// Read current value
const radius = getComputedStyle(document.documentElement)
  .getPropertyValue('--radius');
```

This is useful for user preferences, theme builders, or dynamic customization features.

## Next Steps

- [Customization Guide](customization.md) - Detailed customization examples
- [Theme Switching](theme-switching.md) - Light/dark mode implementation
- [Design Tokens](../design-tokens/overview.md) - Understanding design tokens
