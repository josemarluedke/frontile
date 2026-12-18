import { Rule } from 'ember-template-lint';
import { loadData } from '../data.mjs';

// Which Frontile component replaces a raw element. The names are checked
// against the installed manifest, and the import line comes from it, so a
// component that is not installed is never suggested.
const INPUT_BY_TYPE = {
  checkbox: 'Checkbox',
  radio: 'Radio',
  submit: 'Button',
  button: 'Button',
  reset: 'Button',
  // Frontile has no component for these.
  hidden: null,
  file: null,
  range: null,
  color: null,
  image: null
};

function attrValue(node, name) {
  const attr = node.attributes.find((a) => a.name === name);
  if (!attr) return undefined;
  return attr.value.type === 'TextNode' ? attr.value.chars : null;
}

function replacementFor(node) {
  switch (node.tag) {
    case 'button':
      return 'Button';
    case 'select':
      return 'Select';
    case 'textarea':
      return 'Textarea';
    case 'table':
      return 'Table';
    case 'input': {
      const type = attrValue(node, 'type');
      if (type === 'checkbox' && attrValue(node, 'role') === 'switch') {
        return 'Switch';
      }
      // A dynamic type (`type={{@type}}`) is most often a text-like input.
      if (typeof type === 'string' && type in INPUT_BY_TYPE) {
        return INPUT_BY_TYPE[type];
      }
      return 'Input';
    }
    default:
      return null;
  }
}

export default class PreferFrontileComponent extends Rule {
  visitor() {
    const { manifest } = loadData();
    const imports = new Map(manifest.components.map((c) => [c.name, c.import]));
    return {
      ElementNode: (node) => {
        const name = replacementFor(node);
        if (!name || !imports.has(name)) return;
        this.log({
          message: `A raw \`<${node.tag}>\` rebuilds a Frontile component. Use \`${name}\`: ${imports.get(name)}`,
          node,
          source: this.sourceForNode(node)
        });
      }
    };
  }
}
