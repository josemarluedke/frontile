/**
 * Does an `allow` entry cover this class? An entry ending in `*` is a prefix
 * (`bg-brand-*`); any other entry is an exact class. Entries match the whole
 * class as written or its utility without variants, so `bg-brand-*` also
 * covers `hover:bg-brand-500`.
 */
export function isAllowed(allow, className, utility) {
  return allow.some((entry) =>
    entry.endsWith('*')
      ? className.startsWith(entry.slice(0, -1)) ||
        utility.startsWith(entry.slice(0, -1))
      : className === entry || utility === entry
  );
}
