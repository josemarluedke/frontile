// preview.html documents: the artifact's frame preloads tokens.css,
// bundle.css and the fonts, and sets `data-theme` on <html>. Frontile scopes
// its theme on `.light` / `.dark`, so every preview carries a shim mirroring
// the one onto the other.

export const PREVIEW_BUDGET = 240 * 1024;

export const THEME_SHIM = `<script>
(function () {
  var root = document.documentElement;
  function sync() {
    var dark = root.getAttribute('data-theme') === 'dark';
    root.classList.toggle('dark', dark);
    root.classList.toggle('light', !dark);
  }
  sync();
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
})();
</script>`;

const escapeHtml = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const STYLE = `<style>
  body { margin: 0; padding: 16px; background: var(--color-surface-app); color: var(--color-neutral-strong); font-family: var(--font-body); }
  section + section { margin-top: 20px; }
  h3 { margin: 0 0 8px; font-family: var(--font-label); font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--color-neutral-firm); }
</style>`;

/**
 * @param {{group: string, title: string, demos: {heading: string|null, html: string}[]}} opts
 * @returns {{html: string, dropped: number}}
 */
export function componentPreview({ group, title, demos }) {
  const head = (n) =>
    `<!-- @dsCard group="${escapeHtml(group)}" height=480 subtitle="Static rendition of the ${escapeHtml(title)} docs demos (${n} of ${demos.length})" -->`;
  const sections = [];
  let size = 2048;
  for (const d of demos) {
    const s = `<section>${d.heading ? `<h3>${escapeHtml(d.heading)}</h3>` : ''}<div>${d.html}</div></section>`;
    if (size + s.length > PREVIEW_BUDGET && sections.length) break;
    sections.push(s);
    size += s.length;
  }
  const html = [
    head(sections.length),
    '<!doctype html>',
    '<html>',
    '<head>',
    '<meta charset="utf-8">',
    STYLE,
    '</head>',
    '<body>',
    '<div id="root">',
    ...sections,
    '</div>',
    THEME_SHIM,
    '</body>',
    '</html>',
    '',
  ].join('\n');
  return { html, dropped: demos.length - sections.length };
}

/**
 * components/Cover/preview.html (the type's cover.md): colour blocks from the
 * category tokens, a pill pattern, the name and one tagline.
 */
export function coverPreview({ title, tagline }) {
  return `<!-- @dsCard height=300 -->
<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  html, body { margin: 0; }
  body { width: 960px; height: 300px; position: relative; background: var(--color-surface-app); overflow: hidden; }
  svg { position: absolute; left: 0; top: 0; }
  .b-primary { fill: var(--color-primary); }
  .b-secondary { fill: var(--color-secondary); }
  .b-tertiary { fill: var(--color-tertiary); }
  .b-ink { fill: var(--color-neutral-bolder); }
  .b-tint { fill: var(--color-primary-muted); }
  .ground { fill: var(--color-surface-app); }
  .name { position: absolute; left: 40px; bottom: 40px; max-width: 440px; }
  .name h1 { margin: 0; font-family: var(--font-marquee); font-weight: 600; font-size: 96px; line-height: .95; color: var(--color-neutral-bolder); }
  .name p { margin: 8px 0 0; font-family: var(--font-body); font-size: 14px; color: var(--color-neutral-firm); }
</style>
</head>
<body>
<div id="root">
<svg width="960" height="300" viewBox="0 0 960 300" aria-hidden="true">
  <!--
    blocks: color-primary 200x300, color-neutral-bolder 160x176, color-secondary 160x124, color-tertiary 100x140, color-primary-muted 100x160
    arrangement: one tall primary slab bleeding top and bottom with stacked satellites, flush from x=500
    pattern: pills cut from the slab; Frontile buttons are rounded-full at every size
    steps: pill 120x40 rx 20 (half the short side), gap 16; blocks square (flush)
  -->
  <rect class="b-primary" x="500" y="0" width="200" height="300"/>
  <rect class="b-ink" x="700" y="0" width="160" height="176"/>
  <rect class="b-secondary" x="700" y="176" width="160" height="124"/>
  <rect class="b-tertiary" x="860" y="0" width="100" height="140"/>
  <rect class="b-tint" x="860" y="140" width="100" height="160"/>
  <rect class="ground" x="540" y="40" width="120" height="40" rx="20"/>
  <rect class="ground" x="540" y="96" width="120" height="40" rx="20"/>
  <rect class="ground" x="540" y="152" width="80" height="40" rx="20"/>
  <rect class="b-tint" x="740" y="40" width="80" height="40" rx="20"/>
  <rect class="b-primary" x="740" y="96" width="80" height="40" rx="20"/>
</svg>
<div class="name">
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(tagline)}</p>
</div>
</div>
${THEME_SHIM}
</body>
</html>
`;
}
