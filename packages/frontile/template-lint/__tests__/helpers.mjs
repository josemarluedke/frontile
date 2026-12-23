import Linter from 'ember-template-lint';
import plugin from '../index.mjs';

/**
 * Lints `source` with only the given rule enabled and returns the messages
 * and severities, so tests read as "this template produces these problems".
 */
export async function lint(rule, source, ruleConfig = true) {
  const linter = new Linter({
    config: {
      plugins: [plugin],
      rules: { [rule]: ruleConfig }
    }
  });
  const results = await linter.verify({
    source,
    filePath: 'app/components/example.gts',
    moduleId: 'app/components/example'
  });
  return results.map((r) => r.message);
}

export async function lintWithSeverity(rule, source, ruleConfig = true) {
  const linter = new Linter({
    config: {
      plugins: [plugin],
      rules: { [rule]: ruleConfig }
    }
  });
  const results = await linter.verify({
    source,
    filePath: 'app/components/example.gts',
    moduleId: 'app/components/example'
  });
  return results.map((r) => ({ message: r.message, severity: r.severity }));
}

/** Lints a fixture file from disk, the way the CLI would. */
export async function lintFile(rule, filePath) {
  const { readFile } = await import('node:fs/promises');
  const linter = new Linter({
    config: { plugins: [plugin], rules: { [rule]: true } }
  });
  const results = await linter.verify({
    source: await readFile(filePath, 'utf8'),
    filePath,
    moduleId: filePath
  });
  return results.map((r) => ({ message: r.message, line: r.line }));
}
