// Copies the consumer skill (`<repo>/skills/frontile`) into this package as
// `skills/frontile`, so the published tarball carries it. Runs in `prepack`.
//
// The source stays at the repo root because `npx skills add josemarluedke/frontile`
// discovers it there. The copy is gitignored, so the repo holds one skill, not two.
//
// Apps link to the copy with one committed symlink:
//   .claude/skills/frontile -> ../../node_modules/frontile/skills/frontile
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packageDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);
const source = path.resolve(packageDir, '../../skills/frontile');
const target = path.join(packageDir, 'skills/frontile');

if (!fs.existsSync(path.join(source, 'SKILL.md'))) {
  throw new Error(`copy-skills: no SKILL.md in ${source}`);
}

fs.rmSync(path.join(packageDir, 'skills'), { recursive: true, force: true });
fs.cpSync(source, target, { recursive: true });
console.log(
  `skills/frontile: copied from ${path.relative(packageDir, source)}`
);
