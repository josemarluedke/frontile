// React wrappers so a Design canvas can mount live Frontile (Ember) components.
//
// A canvas mounts a design system's components with
//   <x-import component-from-global-scope="Frontile.Button" color="primary" on-press="{{ save }}">Save</x-import>
// and renders them with the React 18 it loads itself (window.React / window.ReactDOM). Each wrapper here is a
// React function component that renders the real Ember component into its own element and keeps its @args in
// step with the React props.
//
//  - A prop is an @arg when the component's argument list (from Frontile's manifest.json, at build time) names
//    it. Other lower-case or dashed props (placeholder, aria-label, data-x, disabled) go on as HTML
//    attributes. Any other prop is dropped with a console warning, so a misspelt or invented argument shows up.
//  - Text children become the default block. Element children (markup, nested x-imports) are portalled into a
//    slot inside the default block, so they stay React and stay canvas markup.
//  - Modal and Drawer take their parts as Frontile.Modal.Header / .Body / .Footer (also on Drawer).
//
// React is looked up when a component renders: the canvas loads React after this script runs.

export function makeWrappers({ render, ready, components, args }) {
  let seq = 0;
  const uid = (name) => `fr-${name.toLowerCase()}-${++seq}`;
  const R = () => window.React;
  const RD = () => window.ReactDOM;
  const SKIP = new Set(['children', 'style', 'className', 'key', 'ref']);
  const warned = new Set();

  // Sort a component's props into @args and attributes.
  function sortProps(name, props, known) {
    const out = { args: {}, attrs: {} };
    for (const [k, v] of Object.entries(props)) {
      if (SKIP.has(k) || v === undefined) continue;
      if (!known || known.has(k)) out.args[k] = v;
      else if (/^[a-z][a-z0-9]*$/.test(k) || /^(aria|data)-/.test(k))
        out.attrs[k] = v;
      else if (!warned.has(name + '.' + k)) {
        warned.add(name + '.' + k);
        console.warn(
          `[Frontile] ${name} has no argument "${k}"; it was ignored. Check the component's card.`
        );
      }
    }
    return out;
  }
  function childKind(children) {
    if (children == null || children === false || children === true)
      return 'none';
    if (typeof children === 'string' || typeof children === 'number')
      return 'text';
    if (Array.isArray(children)) {
      const real = children.filter(
        (c) =>
          c != null &&
          c !== false &&
          c !== true &&
          !(typeof c === 'string' && !c.trim())
      );
      if (!real.length) return 'none';
      if (real.every((c) => typeof c === 'string' || typeof c === 'number'))
        return 'text';
    }
    return 'slot';
  }
  const textOf = (children) =>
    Array.isArray(children) ? children.join('') : String(children);
  function invocation(sorted) {
    const a = Object.keys(sorted.args).map((k) => `@${k}={{state.a.${k}}}`);
    const t = Object.keys(sorted.attrs).map(
      (k) => `${k}={{get state.t "${k}"}}`
    );
    return [...a, ...t].join(' ');
  }
  function findSlots(ids) {
    let out = null;
    for (const [part, id] of Object.entries(ids)) {
      const el = document.querySelector(`[data-fr-slot="${id}"]`);
      if (el) (out ||= {})[part] = el;
    }
    return out;
  }

  // Mounts an Ember template into a host element and keeps it in step with the React props.
  function useEmber(name, props, build, parts) {
    const React = R();
    const host = React.useRef(null);
    const inst = React.useRef(null);
    const [slots, setSlots] = React.useState(null);
    const sorted = sortProps(
      name,
      props,
      args[name] ? new Set(args[name]) : null
    );
    const kind = childKind(props.children);
    const text = kind === 'text' ? textOf(props.children) : '';
    const sig =
      Object.keys(sorted.args).sort() +
      '|' +
      Object.keys(sorted.attrs).sort() +
      '|' +
      kind;

    React.useLayoutEffect(() => {
      let cancelled = false;
      ready.then(() => {
        if (cancelled || !host.current) return;
        const cur = inst.current;
        if (cur && cur.sig === sig) {
          Object.assign(cur.handle.state, {
            a: sorted.args,
            t: sorted.attrs,
            text,
          });
          return;
        }
        cur?.handle.destroy();
        const ids = Object.fromEntries(
          parts.map((p) => [p, uid(`${name}-${p}`)])
        );
        const handle = render(
          host.current,
          build(invocation(sorted), kind, ids),
          {
            state: { a: sorted.args, t: sorted.attrs, text },
          }
        );
        inst.current = { sig, handle, ids };
      });
      return () => {
        cancelled = true;
      };
    });

    // Slots can appear late (an overlay renders its content only once open, elsewhere in the page).
    React.useEffect(() => {
      const scan = () => {
        const cur = inst.current;
        if (!cur) return;
        const found = findSlots(cur.ids);
        setSlots((prev) => {
          if (!prev && !found) return prev;
          if (
            prev &&
            found &&
            Object.keys(cur.ids).every((p) => prev[p] === found[p])
          )
            return prev;
          return found;
        });
      };
      const mo = new MutationObserver(scan);
      mo.observe(document.body, { childList: true, subtree: true });
      ready.then(scan);
      return () => mo.disconnect();
    }, []);

    React.useEffect(
      () => () => {
        inst.current?.handle.destroy();
        inst.current = null;
      },
      []
    );
    return { host, slots, kind };
  }

  const hostEl = (ref, style) =>
    R().createElement('div', {
      ref,
      style: style ? { ...style } : { display: 'contents' },
    });
  const slotDiv = (id) =>
    `<div data-fr-slot="${id}" style="display:contents"></div>`;

  function wrap(name) {
    function Wrapped(props) {
      const React = R();
      const e = useEmber(
        name,
        props,
        (inv, kind, ids) => {
          if (kind === 'none') return `<${name} ${inv} />`;
          return `<${name} ${inv}>${kind === 'text' ? '{{state.text}}' : slotDiv(ids.default)}</${name}>`;
        },
        ['default']
      );
      const portal =
        e.kind === 'slot' && e.slots?.default
          ? RD().createPortal(props.children, e.slots.default)
          : null;
      return React.createElement(
        React.Fragment,
        null,
        hostEl(e.host, props.style),
        portal
      );
    }
    Wrapped.displayName = `Frontile.${name}`;
    return Wrapped;
  }

  // An overlay whose parts are yielded components: <Modal as |m|><m.Header/><m.Body/><m.Footer/></Modal>.
  function wrapOverlay(name) {
    let Ctx = null;
    const ctx = () => (Ctx ||= R().createContext(null));
    function Overlay(props) {
      const React = R();
      const e = useEmber(
        name,
        props,
        (inv, kind, ids) =>
          `<${name} ${inv} as |m|>` +
          `<m.Header>${slotDiv(ids.header)}</m.Header>` +
          `<m.Body>${slotDiv(ids.body)}</m.Body>` +
          `<m.Footer>${slotDiv(ids.footer)}</m.Footer>` +
          `</${name}>`,
        ['header', 'body', 'footer']
      );
      // Parts render through a hidden holder and portal themselves into the open overlay.
      return React.createElement(
        React.Fragment,
        null,
        hostEl(e.host, null),
        React.createElement(
          ctx().Provider,
          { value: e.slots },
          React.createElement('div', { hidden: true }, props.children)
        )
      );
    }
    const part = (which) => {
      function Part(props) {
        const el = R().useContext(ctx())?.[which];
        return el ? RD().createPortal(props.children, el) : null;
      }
      Part.displayName = `Frontile.${name}.${which}`;
      return Part;
    };
    Overlay.displayName = `Frontile.${name}`;
    Overlay.Header = part('header');
    Overlay.Body = part('body');
    Overlay.Footer = part('footer');
    return Overlay;
  }

  const OVERLAYS = new Set(['Modal', 'Drawer']);
  const ui = {};
  for (const name of components)
    ui[name] = OVERLAYS.has(name) ? wrapOverlay(name) : wrap(name);
  return ui;
}
