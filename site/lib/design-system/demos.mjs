// Cut a docs demo out of the prerendered page and tag its Frontile components.
//
// The prerendered DOM keeps Glimmer's rehydration markers: every component
// invocation, every block (`{{#each}}`, `{{#if}}`) and every dynamic mustache
// renders as a `<!--%+b:N%-->` … `<!--%-b:N%-->` comment range. Walking the
// demo's template and that DOM side by side therefore pairs each invocation
// with exactly the elements it rendered, without rendering anything again.
//
// An invocation is tagged only when every argument that can change its markup
// is a literal, or a value the template binds from a literal list. Anything
// else stays untagged: a tag claims "this is what these args render", and a
// guessed claim is worse than none.

import { parseHTML } from 'linkedom';
import { _preprocess as preprocess } from 'ember-source/ember-template-compiler/index.js';

const OPEN = /^%\+b:([^%]+)%$/;
const CLOSE = /^%-b:([^%]+)%$/;

class MappingError extends Error {}

/** `gts preview` fences of a component .md, each with the heading above it. */
export function splitPreviewFences(md) {
  const out = [];
  let heading = null;
  const lines = md.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const h = /^#{2,4}\s+(.+?)\s*$/.exec(lines[i]);
    if (h) {
      heading = h[1];
      continue;
    }
    if (/^```gts preview(\s|$)/.test(lines[i])) {
      const body = [];
      for (i++; i < lines.length && !/^```\s*$/.test(lines[i]); i++)
        body.push(lines[i]);
      out.push({ heading, snippet: body.join('\n') });
    } else if (/^```/.test(lines[i])) {
      for (i++; i < lines.length && !/^```\s*$/.test(lines[i]); i++);
    }
  }
  return out;
}

/** `import { A, B as C } from 'frontile'` → Map(local → exported). */
export function frontileImports(snippet) {
  const map = new Map();
  for (const m of snippet.matchAll(
    /import\s*\{([^}]*)\}\s*from\s*['"]frontile(?:\/[a-z-]+)?['"]/g,
  )) {
    for (const part of m[1].split(',')) {
      const [name, alias] = part.trim().split(/\s+as\s+/);
      if (name) map.set((alias ?? name).trim(), name.trim());
    }
  }
  return map;
}

/** Module-level `const x = ['a', 'b'];` lists of string literals. */
function literalConsts(snippet) {
  const consts = new Map();
  for (const m of snippet.matchAll(
    /^const\s+([A-Za-z_$][\w$]*)\s*=\s*\[([^\]]*)\]\s*;?/gm,
  )) {
    const items = [...m[2].matchAll(/'([^'\\]*)'|"([^"\\]*)"/g)].map(
      (x) => x[1] ?? x[2],
    );
    const rest = m[2].replace(/'[^'\\]*'|"[^"\\]*"/g, '').replace(/[\s,]/g, '');
    if (!rest) consts.set(m[1], items);
  }
  return consts;
}

/**
 * The demo's own template: the one in `export default class`, else the
 * top-level `<template>` that is not assigned to a local (`const Cell =
 * <template>…`), which is a helper component rendered inside the demo.
 */
export function templateOf(snippet) {
  const spans = [];
  const re = /<template>/g;
  let m;
  while ((m = re.exec(snippet))) {
    const end = snippet.indexOf('</template>', m.index);
    if (end < 0) break;
    spans.push({ start: m.index, body: snippet.slice(m.index + 10, end) });
    re.lastIndex = end;
  }
  const cls = snippet.search(/export\s+default\s+class\b/);
  const pick =
    cls >= 0
      ? spans.find((s) => s.start > cls)
      : spans.filter((s) => !/=\s*$/.test(snippet.slice(0, s.start))).at(-1);
  if (!pick) throw new MappingError('no demo <template> in snippet');
  return pick.body;
}

/** Sibling nodes → elements and marker-delimited blocks; text is dropped. */
function items(nodes) {
  const list = [...nodes];
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const n = list[i];
    if (n.nodeType === 1) {
      out.push({ kind: 'el', node: n });
    } else if (n.nodeType === 8) {
      const open = OPEN.exec(n.data);
      if (!open) continue;
      const inner = [];
      let j = i + 1;
      for (; j < list.length; j++) {
        const close = list[j].nodeType === 8 && CLOSE.exec(list[j].data);
        if (close && close[1] === open[1]) break;
        inner.push(list[j]);
      }
      if (j === list.length)
        throw new MappingError(`unclosed block b:${open[1]}`);
      out.push({ kind: 'block', nodes: inner });
      i = j;
    }
  }
  return out;
}

/** The elements a block rendered at its own top level, through nested blocks. */
function rootElements(nodes) {
  return items(nodes).flatMap((it) =>
    it.kind === 'el' ? [it.node] : rootElements(it.nodes),
  );
}

const kebab = (name) =>
  name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

const INTERFACE_TAGS = {
  HTMLAnchorElement: 'a',
  HTMLDListElement: 'dl',
  HTMLHRElement: 'hr',
  HTMLLIElement: 'li',
  HTMLOListElement: 'ol',
  HTMLParagraphElement: 'p',
  HTMLTableCellElement: 'td',
  HTMLTableRowElement: 'tr',
  HTMLUListElement: 'ul',
  SVGSVGElement: 'svg',
};

/** Does `el` match the manifest's `element` (`HTMLButtonElement` → <button>)? */
function matchesInterface(el, iface) {
  if (!iface) return false;
  if (iface === 'HTMLElement') return true;
  const tag =
    INTERFACE_TAGS[iface] ??
    /^HTML(\w+)Element$/.exec(iface)?.[1]?.toLowerCase();
  if (tag === 'heading') return /^h[1-6]$/i.test(el.tagName);
  return el.tagName.toLowerCase() === tag;
}

/**
 * The root is the component's own when it says so (`data-component`) or is the
 * element its `...attributes` land on. A closed Popover renders only its
 * trigger, a Button: that root belongs to the Button, so the Popover is left
 * untagged rather than claiming it.
 */
function ownsRoot(el, name, spec) {
  const dc = el.getAttribute('data-component');
  if (dc && dc === kebab(name)) return true;
  return matchesInterface(el, spec.element);
}

const isComponentTag = (tag) => /^[A-Z@]/.test(tag) || tag.includes('.');

function evaluate(expr, scope, consts) {
  switch (expr.type) {
    case 'StringLiteral':
    case 'NumberLiteral':
    case 'BooleanLiteral':
      return { ok: true, value: expr.value };
    case 'PathExpression': {
      if (expr.tail?.length) return { ok: false };
      const head = expr.head?.name ?? expr.original;
      if (expr.head?.type === 'VarHead' || expr.head?.type === undefined) {
        if (scope.has(head)) return { ok: true, value: scope.get(head) };
        if (consts.has(head)) return { ok: true, value: consts.get(head) };
      }
      return { ok: false };
    }
    case 'SubExpression': {
      if (expr.path.original !== 'array' || expr.hash.pairs.length)
        return { ok: false };
      const values = expr.params.map((p) => evaluate(p, scope, consts));
      return values.every((v) => v.ok)
        ? { ok: true, value: values.map((v) => v.value) }
        : { ok: false };
    }
    default:
      return { ok: false };
  }
}

function argValue(attr, scope, consts) {
  const v = attr.value;
  if (v.type === 'TextNode') return { ok: true, value: v.chars };
  if (
    v.type === 'MustacheStatement' &&
    !v.params.length &&
    !v.hash.pairs.length
  ) {
    return evaluate(v.path, scope, consts);
  }
  return { ok: false };
}

/** Args that change markup: everything but callbacks. */
function resolveArgs(node, spec, scope, consts) {
  const args = {};
  for (const attr of node.attributes) {
    if (!attr.name.startsWith('@')) continue;
    const name = attr.name.slice(1);
    const declared = spec.args.find((a) => a.name === name);
    if (declared && /=>/.test(declared.type)) continue;
    const r = argValue(attr, scope, consts);
    if (!r.ok) return null;
    args[name] = r.value;
  }
  return Object.fromEntries(
    Object.keys(args)
      .sort()
      .map((k) => [k, args[k]]),
  );
}

function walk(body, dom, ctx, scope) {
  let k = 0;
  const take = (kind, what) => {
    const it = dom[k];
    if (!it || it.kind !== kind) {
      throw new MappingError(
        `template and DOM disagree at ${what} (expected ${kind}, got ${it?.kind ?? 'nothing'})`,
      );
    }
    k++;
    return it;
  };

  for (const node of body) {
    switch (node.type) {
      case 'TextNode':
      case 'CommentStatement':
      case 'MustacheCommentStatement':
        break;
      case 'MustacheStatement':
        // Glimmer's rehydration output wraps every dynamic append, text
        // included, in its own block, so a mustache always owns one.
        take('block', `{{${node.path.original ?? node.path.type}}}`);
        break;
      case 'ElementNode': {
        if (!isComponentTag(node.tag)) {
          const it = take('el', `<${node.tag}>`);
          if (it.node.tagName.toLowerCase() !== node.tag.toLowerCase()) {
            throw new MappingError(
              `template and DOM disagree: <${node.tag}> vs <${it.node.tagName.toLowerCase()}>`,
            );
          }
          walk(node.children, items(it.node.childNodes), ctx, scope);
          break;
        }
        const block = take('block', `<${node.tag}>`);
        const name = ctx.imports.get(node.tag);
        const spec = name && ctx.components.get(name);
        if (!spec) break;
        const args = resolveArgs(node, spec, scope, ctx.consts);
        const roots = rootElements(block.nodes);
        if (!args || !roots.length || !ownsRoot(roots[0], name, spec)) break;
        // linkedom puts a new attribute first: set args, then the name, so the
        // tag reads `data-frontile="Button" data-frontile-args='…'` up front.
        roots[0].setAttribute('data-frontile-args', JSON.stringify(args));
        roots[0].setAttribute('data-frontile', name);
        ctx.instances.push({ component: name, args, roots });
        break;
      }
      case 'BlockStatement': {
        const block = take('block', `{{#${node.path.original}}}`);
        if (
          node.path.original !== 'each' ||
          node.program.blockParams.length < 1
        )
          break;
        const list = evaluate(node.params[0], scope, ctx.consts);
        if (!list.ok || !Array.isArray(list.value)) break;
        const inner = items(block.nodes);
        if (inner.length !== 1 || inner[0].kind !== 'block') {
          throw new MappingError('template and DOM disagree inside {{#each}}');
        }
        const perItem = items(inner[0].nodes);
        if (
          perItem.length !== list.value.length ||
          perItem.some((p) => p.kind !== 'block')
        ) {
          throw new MappingError(
            `template and DOM disagree: {{#each}} of ${list.value.length} rendered ${perItem.length}`,
          );
        }
        const param = node.program.blockParams[0];
        list.value.forEach((value, i) => {
          walk(
            node.program.body,
            items(perItem[i].nodes),
            ctx,
            new Map([...scope, [param, value]]),
          );
        });
        break;
      }
      default:
        throw new MappingError(`unsupported template node ${node.type}`);
    }
  }
  if (k !== dom.length) {
    throw new MappingError(
      `template and DOM disagree: ${dom.length - k} rendered node(s) left over`,
    );
  }
}

function stripComments(root) {
  const walker = [...root.childNodes];
  while (walker.length) {
    const n = walker.pop();
    if (n.nodeType === 8) n.remove();
    else if (n.childNodes?.length) walker.push(...n.childNodes);
  }
}

/** Serialize, writing the args attribute in single quotes so its JSON reads plainly. */
export function serialize(nodes) {
  return nodes
    .map((n) => n.outerHTML ?? n.textContent)
    .join('')
    .replace(/data-frontile-args="([^"]*)"/g, (all, v) => {
      const json = v.replace(/&quot;/g, '"').replace(/&amp;/g, '&');
      return json.includes("'") ? all : `data-frontile-args='${json}'`;
    })
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/**
 * @param {{snippet: string, html: string, components: Map<string, {args: {name: string, type: string}[]}>}} input
 *   `html` is the demo's `.docfy-demo__example` element as prerendered.
 * @returns {{html: string, instances: {component: string, args: object, markup: string}[], error?: string}}
 */
export function mapDemo({ snippet, html, components }) {
  const { document } = parseHTML(
    `<!doctype html><html><body>${html}</body></html>`,
  );
  const example = document.body.firstElementChild;
  const ctx = {
    imports: frontileImports(snippet),
    consts: literalConsts(snippet),
    components,
    instances: [],
  };
  let error;
  try {
    const top = items(example.childNodes);
    if (top.length !== 1 || top[0].kind !== 'block') {
      throw new MappingError(
        'template and DOM disagree: the demo is not one rendered block',
      );
    }
    let ast;
    try {
      ast = preprocess(templateOf(snippet), { mode: 'codemod' });
    } catch (e) {
      if (e instanceof MappingError) throw e;
      throw new MappingError(
        `template does not parse: ${e.message.split('\n')[0]}`,
      );
    }
    walk(ast.body, items(top[0].nodes), ctx, new Map());
  } catch (e) {
    if (!(e instanceof MappingError)) throw e;
    error = e.message;
    for (const el of example.querySelectorAll('[data-frontile]')) {
      el.removeAttribute('data-frontile');
      el.removeAttribute('data-frontile-args');
    }
    ctx.instances = [];
  }
  stripComments(example);
  const instances = ctx.instances.map((i) => ({
    component: i.component,
    args: i.args,
    markup: serialize(i.roots),
  }));
  return {
    html: serialize([...example.childNodes]),
    instances,
    ...(error ? { error } : {}),
  };
}
