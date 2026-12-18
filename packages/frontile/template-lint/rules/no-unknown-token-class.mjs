import { Rule } from 'ember-template-lint';
import { classVisitor, utilityOf } from '../classes.mjs';
import { loadData } from '../data.mjs';
import { checkUtility } from '../tokens.mjs';
import { isAllowed } from '../allow.mjs';

export default class NoUnknownTokenClass extends Rule {
  visitor() {
    const { tokenNames } = loadData();
    const allow = this.config?.allow ?? [];
    return classVisitor((node, className) => {
      const utility = utilityOf(className);
      if (isAllowed(allow, className, utility)) return;
      const problem = checkUtility(utility, tokenNames);
      if (problem) {
        this.log({
          message: `\`${className}\` ${problem}`,
          node,
          source: this.sourceForNode(node)
        });
      }
    });
  }

  parseConfig(config) {
    if (config === true) return {};
    if (config && typeof config === 'object' && !Array.isArray(config)) {
      const { allow = [] } = config;
      if (
        Array.isArray(allow) &&
        allow.every((entry) => typeof entry === 'string')
      ) {
        return { allow };
      }
    }
    throw new Error(
      `${this.ruleName}: expected \`true\` or \`{ allow: string[] }\`, got ${JSON.stringify(config)}`
    );
  }
}
