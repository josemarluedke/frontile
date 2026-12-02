import type { CSSRuleObject, PluginAPI } from './types';

function drawerSizes(
  addComponents: PluginAPI['addComponents'],
  margin: string
): void {
  const sizes = ['xs', 'sm', 'md', 'lg', 'xl', 'full'];

  sizes.forEach((key) => {
    const sizeVar = `var(--drawer-${key})`;

    // `min()` keeps the size within the viewport. A media query cannot be used
    // here: `var()` is not allowed in a media query condition.
    //
    // Bottom/top drawers have their own scale (`--drawer-vertical-*`), a share
    // of the screen height: the side-panel widths (up to 80rem) are taller
    // than any phone, so on one `lg`, `xl` and `full` would all look alike.
    // `svh` is the height with mobile browser toolbars shown, so the cap
    // doesn't push the drawer under them.
    addComponents({
      [`.drawer--vertical-${key}`]: {
        maxHeight:
          key === 'full'
            ? `calc(${sizeVar} - 1rem)`
            : `min(var(--drawer-vertical-${key}), calc(100svh - ${margin}))`
      }
    });

    addComponents({
      [`.drawer--horizontal-${key}`]: {
        maxWidth:
          key === 'full'
            ? `calc(${sizeVar} - 1rem)`
            : `min(${sizeVar}, calc(100vw - ${margin}))`
      }
    });
  });
}

function modalSizes(
  addComponents: PluginAPI['addComponents'],
  margin: string
): void {
  const sizes = ['xs', 'sm', 'md', 'lg', 'xl', 'full'];

  sizes.forEach((key) => {
    const sizeVar = `var(--modal-${key})`;
    let rules: CSSRuleObject;

    if (key === 'full') {
      rules = {
        width: sizeVar,
        height: sizeVar,
        marginTop: 'auto',
        marginBottom: 'auto',
        borderRadius: '0'
      };
    } else {
      // `min()` keeps the size within the viewport. A media query cannot be
      // used here: `var()` is not allowed in a media query condition.
      rules = {
        maxWidth: `min(${sizeVar}, calc(100vw - ${margin}))`
      };
    }

    addComponents({ [`.modal--${key}`]: rules });
  });
}

export { modalSizes, drawerSizes };
