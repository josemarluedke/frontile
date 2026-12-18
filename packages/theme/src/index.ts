import * as components from './components';
import type { ClassValue } from 'tailwind-variants';
export type * from './components';
export * from './tw';

type Components = typeof components;

/**
 * What a style override has to be for the component that reads it: callable
 * with that component's variant props, returning what the shipped style
 * returns (a class string, or one function per slot).
 *
 * Only the call signature is kept. `typeof components` also carries each
 * style's class strings as literal types (`base: 'bg-surface-input rounded-xl
 * ...'`), and requiring those would reject every override that changes a class
 * -- which is every override.
 *
 * Entries that are not styles at all (`overlayTransitions` is a plain object)
 * keep their own type.
 */
type StyleOverride<T> = T extends (...args: infer A) => infer R
  ? (...args: A) => R
  : T;

export type CustomStyles = {
  [K in keyof Components]?: StyleOverride<Components[K]>;
};

let localStyles: Components = components;

function registerCustomStyles(styles: CustomStyles): void {
  // Each override has the call signature of the style it replaces (see
  // `StyleOverride`), which is all a component uses -- so it stands in for it.
  localStyles = { ...localStyles, ...(styles as Partial<Components>) };
}

function useStyles(): Components {
  return localStyles;
}

export type SlotsToClasses<S extends string> = {
  [key in S]?: ClassValue;
};

export { useStyles, registerCustomStyles };
export type { ClassValue };
