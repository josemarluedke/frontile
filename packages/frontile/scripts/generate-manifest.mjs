// Writes manifest.json. Runs as the last step of `pnpm build`, after rollup has
// emitted `declarations/`, and needs `@frontile/theme` built (the workspace
// filter `frontile...` builds it first).
//
//   node scripts/generate-manifest.mjs                 regenerate
//   node scripts/generate-manifest.mjs --set-version   only sync frontileVersion
//
// `--set-version` is for the `version` lifecycle: a release bumps package.json
// and must carry the committed manifest with it, without needing a build.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildManifest,
  defaultConflicts,
  serializeManifest
} from './manifest.mjs';

const packageDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
);
const manifestPath = path.join(packageDir, 'manifest.json');

if (process.argv.includes('--set-version')) {
  const { version } = JSON.parse(
    fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8')
  );
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.frontileVersion = version;
  fs.writeFileSync(manifestPath, serializeManifest(manifest));
} else {
  const { useStyles } = await import('@frontile/theme');
  const manifest = buildManifest({ packageDir, styles: useStyles() });
  fs.writeFileSync(manifestPath, serializeManifest(manifest));
  console.log(
    `manifest.json: ${manifest.components.length} components (schema v${manifest.schemaVersion})`
  );
  const conflicts = defaultConflicts(manifest);
  if (conflicts.length) {
    console.warn(
      `manifest.json: ${conflicts.length} arg default(s) disagree with the recipe:\n  ${conflicts.join('\n  ')}`
    );
  }
}
