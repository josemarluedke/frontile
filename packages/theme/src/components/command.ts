import { tv } from '../tw';
import type { VariantProps } from 'tailwind-variants';

const command = tv({
  slots: {
    // No padding of its own: the search bar runs flush across the top with a
    // divider under it, and the footer runs flush across the bottom. The list
    // carries its own horizontal inset so rows sit off the panel edge.
    base: [
      'flex flex-col',
      'w-full min-w-0',
      'overflow-hidden',
      'text-on-surface-modal'
    ],
    // The bar is not a boxed field. Padding is 10 / 12 / 10 / 20 (top, right,
    // bottom, left) from `sm` up; below it the bar is taller at the top and
    // tighter on the right, to make room for the Cancel button.
    inputWrapper: [
      'flex items-center gap-2 shrink-0',
      'pt-4 pr-2 pb-2 pl-5',
      'sm:pt-2.5 sm:pr-3 sm:pb-2.5',
      'border-b border-neutral-soft',
      'transition-colors',
      // The input draws no ring of its own, so focus is shown on the divider.
      'has-[input:focus-visible]:border-neutral-mild'
    ],
    inputIcon: ['size-4 shrink-0', 'text-neutral'],
    input: [
      'h-12 w-full min-w-0',
      'bg-transparent',
      'font-body text-body-md',
      'outline-hidden',
      'placeholder:text-neutral',
      'disabled:cursor-not-allowed disabled:opacity-disabled'
    ],
    clearButton: 'shrink-0',
    // The phone's way out; from `sm` up the footer teaches Esc instead.
    cancelButton: ['shrink-0', 'sm:hidden'],
    // The `size` variant gives the list a minimum height on purpose: without
    // one the panel collapses and re-expands on every keystroke as results
    // narrow, which reads as jitter.
    //
    // The palette wants denser, plainer rows than a Dropdown menu does. The
    // descendant utilities below apply that without forking `listboxItem`.
    // They must stay as literal strings: Tailwind finds classes by scanning
    // source text, so a class assembled with interpolation is never generated.
    // No `overscroll-contain`: the list is a scroll container even when its
    // items fit, and containing overscroll there swallows wheel events over an
    // inline palette so the page behind it cannot scroll. The dialog does not
    // need it either -- body scroll is locked while it is open.
    list: [
      // Rows sit 8px in from the panel edge while the divider and footer run
      // full width, so the inset lives here rather than on `base`.
      'px-2 py-2',
      'overflow-y-auto overflow-x-hidden',
      'scroll-py-2',
      'gap-1',
      '[&_[data-component=listbox-group]]:pb-1',
      '[&_[data-component=listbox-group]_ul]:gap-1',
      // rows: 40px tall, 8px / 10px padding, 12px between icon, label and
      // trailing text
      '[&_[data-component=listbox-item]]:min-h-10',
      '[&_[data-component=listbox-item]]:rounded-lg',
      '[&_[data-component=listbox-item]]:px-2.5',
      '[&_[data-component=listbox-item]]:py-2',
      '[&_[data-component=listbox-item]]:gap-3',
      // Active and hovered row: a soft overlay fill, no outline. The overlay
      // tokens are translucent, so they read as a highlight on the panel in
      // both schemes where a fixed neutral step would not.
      '[&_[data-component=listbox-item][data-active=true]]:bg-surface-overlay-soft',
      '[&_[data-component=listbox-item]:hover]:bg-surface-overlay-soft',
      '[&_[data-component=listbox-item][data-active=true]]:text-neutral-bolder',
      // row text: one line, truncated
      '[&_[data-component=listbox-item]_[data-part=label]]:font-label',
      '[&_[data-component=listbox-item]_[data-part=label]]:text-label-sm',
      '[&_[data-component=listbox-item]_[data-part=label]]:truncate',
      // `truncate` clips at the line box, and the label ramp's tight line-height
      // is shorter than a descender, so "g" and "j" lose their tails without this.
      '[&_[data-component=listbox-item]_[data-part=label]]:leading-5',
      // Trailing text: a `data-part="trailing"` element in the row's `end`
      // block, or the row's `@shortcut`. Quiet, and never wider than 45% of
      // the row so a long value cannot crowd the label out.
      '[&_[data-component=listbox-item]_[data-part=trailing]]:text-body-xs',
      '[&_[data-component=listbox-item]_[data-part=trailing]]:text-neutral-firm',
      '[&_[data-component=listbox-item]_[data-part=trailing]]:max-w-[45%]',
      '[&_[data-component=listbox-item]_[data-part=trailing]]:truncate',
      '[&_[data-component=listbox-item]_[data-part=trailing]]:shrink-0',
      '[&_[data-component=listbox-item]_[data-test-id=listbox-item-shortcut]]:text-body-xs',
      '[&_[data-component=listbox-item]_[data-test-id=listbox-item-shortcut]]:text-neutral-firm',
      // leading icons are sized and muted unless the consumer says otherwise
      '[&_[data-component=listbox-item]_svg:not([class*=size-])]:size-4',
      '[&_[data-component=listbox-item]_svg]:shrink-0',
      '[&_[data-component=listbox-item]_svg:not([class*=text-])]:text-neutral-firm',
      // group headings: 6px above, 4px below, 10px in from the sides
      '[&_[data-component=listbox-group]>[data-part=title]]:px-2.5',
      '[&_[data-component=listbox-group]>[data-part=title]]:pt-1.5',
      '[&_[data-component=listbox-group]>[data-part=title]]:pb-1',
      '[&_[data-component=listbox-group]>[data-part=title]]:font-label',
      '[&_[data-component=listbox-group]>[data-part=title]]:text-label-xs',
      '[&_[data-component=listbox-group]>[data-part=title]]:text-neutral-firm'
    ],
    // Two lines are expected: a heading (`text-strong-sm`) and, under it, a
    // quieter hint (`text-body-xs`). A lone line keeps the heading style.
    empty: [
      'flex flex-col items-center gap-1',
      'px-4 py-6',
      'text-center',
      'font-body text-strong-sm',
      '[&>:not(:first-child)]:text-body-xs',
      '[&>:not(:first-child)]:text-neutral'
    ],
    loading: [
      'flex items-center justify-center gap-2',
      'py-6',
      'font-body text-body-sm',
      'text-neutral'
    ],
    // Runs full width along the bottom, so it reads as the palette's chrome
    // rather than as a row. Hidden on a phone, where there is no keyboard to
    // teach.
    footer: [
      'hidden sm:flex items-center gap-2',
      'h-10 shrink-0',
      'px-5',
      'border-t border-neutral-soft',
      'font-body text-body-xs',
      'text-neutral-firm',
      'select-none'
    ],
    footerHint: [
      'flex items-center gap-1.5',
      // A dot between hints, drawn here so a custom footer gets it too.
      '[&+&]:before:content-["·"]',
      '[&+&]:before:me-1'
    ],
    // Applied to every keycap the footer draws: 20px tall (`Kbd` size `sm`),
    // a `neutral-mild` border and a small radius.
    kbd: 'border-neutral-mild rounded-sm'
  },
  variants: {
    size: {
      sm: { list: 'max-h-64 min-h-32' },
      md: { list: 'max-h-80 min-h-48' },
      lg: { list: 'max-h-96 min-h-64' }
    },
    /**
     * Draws the palette's own surface, for use outside a dialog. A shrink-wrap
     * layout would otherwise size it to its widest row, so it also carries a
     * sensible minimum width.
     */
    isBordered: {
      true: {
        base: [
          // A percentage here would resolve against a shrink-wrapped parent's
          // indefinite width and vanish; the rem floor is what actually holds.
          'min-w-[28rem] max-w-full',
          'rounded-xl',
          'bg-surface-modal',
          'border border-surface-overlay-mild',
          'shadow-md'
        ]
      }
    }
  },
  defaultVariants: {
    size: 'md'
  }
});

const commandDialog = tv({
  slots: {
    // Sits the panel a fixed 72px below the top edge rather than centering it:
    // a palette is read top-down, and a vertically centered one moves as
    // results change. 24px gutters on the sides and bottom keep it on a narrow
    // tablet; the panel itself is 560px (38rem less the two gutters).
    //
    // Below `sm` the palette is the whole screen: no offset, no gutters, and
    // the base fills the overlay so the panel can.
    base: [
      'flex flex-col flex-1 min-h-0 w-full',
      'sm:flex-none sm:max-w-[38rem] sm:mt-18 sm:mb-6 sm:px-6'
    ],
    panel: [
      'relative flex flex-col flex-1 min-h-0',
      'w-full',
      'overflow-hidden',
      'bg-surface-modal',
      'text-on-surface-modal',
      'outline-hidden',
      // No border or ring: elevation alone separates the panel from the scrim.
      'sm:flex-none sm:rounded-3xl sm:shadow-elevation-4',
      // On a phone the palette fills the screen, so its list takes whatever
      // height is left instead of the `size` variant's cap.
      'max-sm:[&_[data-component=command]]:flex-1',
      'max-sm:[&_[data-component=command]]:min-h-0',
      'max-sm:[&_[data-component=listbox]]:flex-1',
      'max-sm:[&_[data-component=listbox]]:min-h-0',
      'max-sm:[&_[data-component=listbox]]:max-h-none'
    ]
  }
});

export type CommandVariants = VariantProps<typeof command>;
export type CommandSlots = keyof ReturnType<typeof command>;
export type CommandDialogSlots = keyof ReturnType<typeof commandDialog>;

export { command, commandDialog };
