// Finds the class names a template writes, wherever it writes them: a `class`
// attribute, an `@class` argument, an `@classes={{hash …}}` argument, and the
// string literals inside any of those (`class={{if @x "bg-primary"}}`).

/** Visitor that calls `report(node, className)` for every class name found. */
export function classVisitor(report) {
  return {
    AttrNode(node) {
      if (node.name === 'class' || node.name === '@class') {
        visitValue(node.value, report);
      } else if (node.name === '@classes') {
        visitValue(node.value, report, { hashValues: true });
      }
    }
  };
}

function visitValue(value, report, options = {}) {
  switch (value.type) {
    case 'TextNode':
      splitClasses(value.chars, value, report);
      break;
    case 'ConcatStatement':
      value.parts.forEach((part, i) => {
        if (part.type !== 'TextNode') {
          visitValue(part, report, options);
          return;
        }
        // A word touching a dynamic part (`bg-primary-{{@level}}`) is only a
        // fragment of a class, so it is not checked.
        splitClasses(part.chars, part, report, {
          skipFirst: i > 0 && /^\S/.test(part.chars),
          skipLast: i < value.parts.length - 1 && /\S$/.test(part.chars)
        });
      });
      break;
    case 'MustacheStatement':
    case 'SubExpression':
      visitCall(value, report, options);
      break;
  }
}

function visitCall(call, report, options) {
  // `concat` builds one class out of fragments; none is a class by itself.
  const isConcat =
    call.path?.type === 'PathExpression' && call.path.original === 'concat';
  for (const param of call.params ?? []) {
    if (!isConcat) visitExpression(param, report, options);
  }
  for (const pair of call.hash?.pairs ?? []) {
    // Inside a class value, `class=` pairs carry classes; other hash pairs
    // (`{{this.styles.base size=@size}}`) carry variant values, not classes.
    // In `@classes={{hash …}}` every pair is a slot's class string.
    if (options.hashValues || pair.key === 'class') {
      visitExpression(pair.value, report, options);
    }
  }
  if (call.path?.type === 'SubExpression')
    visitCall(call.path, report, options);
}

function visitExpression(expr, report, options) {
  if (expr.type === 'StringLiteral') {
    splitClasses(expr.value, expr, report);
  } else if (expr.type === 'SubExpression') {
    visitCall(expr, report, options);
  }
}

function splitClasses(text, node, report, { skipFirst, skipLast } = {}) {
  const words = text.split(/\s+/);
  words.forEach((name, i) => {
    if (!name) return;
    if (skipFirst && i === 0) return;
    if (skipLast && i === words.length - 1) return;
    report(node, name);
  });
}

/**
 * The utility part of a class: variants (`hover:`, `md:`, `[&>svg]:`) and the
 * `!` important marker (either end) removed. Colons inside brackets belong to
 * the utility (`bg-[color:var(--x)]`), so only top-level colons split.
 */
export function utilityOf(className) {
  let depth = 0;
  let start = 0;
  for (let i = 0; i < className.length; i++) {
    const ch = className[i];
    if (ch === '[' || ch === '(') depth++;
    else if (ch === ']' || ch === ')') depth--;
    else if (ch === ':' && depth === 0) start = i + 1;
  }
  let utility = className.slice(start);
  if (utility.startsWith('!')) utility = utility.slice(1);
  if (utility.endsWith('!')) utility = utility.slice(0, -1);
  if (utility.startsWith('-')) utility = utility.slice(1);
  return utility;
}
