// `frontile/template-lint`: an ember-template-lint plugin for apps that use
// Frontile. It checks templates against the tokens and component manifest of
// the installed Frontile, read at lint time.
//
//   // .template-lintrc.js
//   plugins: ['frontile/template-lint'],
//   extends: ['recommended', 'frontile:recommended'],
import NoDeprecatedArgs from './rules/no-deprecated-args.mjs';
import NoUnknownTokenClass from './rules/no-unknown-token-class.mjs';
import PreferFrontileComponent from './rules/prefer-frontile-component.mjs';

export default {
  name: 'frontile',
  rules: {
    'frontile/no-deprecated-args': NoDeprecatedArgs,
    'frontile/no-unknown-token-class': NoUnknownTokenClass,
    'frontile/prefer-frontile-component': PreferFrontileComponent
  },
  configurations: {
    recommended: {
      rules: {
        'frontile/no-deprecated-args': 'error',
        'frontile/no-unknown-token-class': 'error',
        'frontile/prefer-frontile-component': 'warn'
      }
    }
  }
};
