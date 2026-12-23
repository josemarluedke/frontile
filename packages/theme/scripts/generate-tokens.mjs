#!/usr/bin/env node

/**
 * Writes Frontile's static tokens: `tokens/tokens.css`,
 * `tokens/tokens.dtcg.json` and the repo-root `DESIGN.md` frontmatter (its
 * prose is left alone). Runs as part of `@frontile/theme`'s build; CI
 * regenerates and fails if the committed files differ.
 *
 * See `tokens.mjs` for what is read and what is in scope.
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildTokens,
  replaceFrontmatter,
  toCss,
  toDesignMdFrontmatter,
  toDtcg
} from './tokens.mjs';

const PACKAGE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(PACKAGE_DIR, 'tokens');
const DESIGN_MD = join(PACKAGE_DIR, '../../DESIGN.md');

const tokens = buildTokens();

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(join(OUT_DIR, 'tokens.css'), toCss(tokens));
writeFileSync(
  join(OUT_DIR, 'tokens.dtcg.json'),
  `${JSON.stringify(toDtcg(tokens), null, 2)}\n`
);
writeFileSync(
  DESIGN_MD,
  replaceFrontmatter(
    readFileSync(DESIGN_MD, 'utf8'),
    toDesignMdFrontmatter(tokens)
  )
);
