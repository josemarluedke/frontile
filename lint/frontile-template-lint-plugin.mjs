import consumer from '../packages/frontile/template-lint/index.mjs';
import RequireDataPart from './rules/require-data-part.mjs';
import RequireRootDataComponent from './rules/require-root-data-component.mjs';

// Both this internal plugin and the consumer plugin (`frontile/template-lint`)
// are named `frontile`, and ember-template-lint keeps one plugin per name. So
// this one carries the consumer rules too, for dogfooding on test-app (see
// .template-lintrc.js); the docs demos are linted by `pnpm lint:demos`.
export default {
  name: 'frontile',
  rules: {
    ...consumer.rules,
    'frontile/require-data-part': RequireDataPart,
    'frontile/require-root-data-component': RequireRootDataComponent
  }
};
