// Generate TypeScript types for the JSON API from ../schema/*.schema.json.
//   node scripts/gen-types.mjs          write src/api/types.gen.ts
//   node scripts/gen-types.mjs --check  fail if the committed file is out of date (CI)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from 'json-schema-to-typescript';

const here = dirname(fileURLToPath(import.meta.url));
const schemaDir = join(here, '..', '..', 'schema');
const outFile = join(here, '..', 'src', 'api', 'types.gen.ts');

const NAMES = {
  'meta.schema.json': 'Meta',
  'market.schema.json': 'Market',
  'coins_index.schema.json': 'CoinsIndex',
  'coin.schema.json': 'CoinDetail',
  'news_latest.schema.json': 'NewsLatest',
  'news_index.schema.json': 'NewsIndex',
  'strategies.schema.json': 'Strategies',
  'summary.schema.json': 'Summary',
};

const parts = [
  '/* Generated from schema/*.schema.json by scripts/gen-types.mjs. Do not edit by hand;',
  ' * run `npm run types` after changing a schema. */',
  '/* eslint-disable */',
  '',
];
for (const file of readdirSync(schemaDir).filter((f) => f.endsWith('.schema.json')).sort()) {
  const schema = JSON.parse(readFileSync(join(schemaDir, file), 'utf8'));
  schema.title = NAMES[file] ?? schema.title;
  const ts = await compile(schema, schema.title, {
    bannerComment: '', additionalProperties: false, strictIndexSignatures: true,
    format: true, ignoreMinAndMaxItems: true, style: { singleQuote: true },
  });
  parts.push(`// ${file}`, ts.trim(), '');
}
const output = parts.join('\n');

if (process.argv.includes('--check')) {
  let current = '';
  try { current = readFileSync(outFile, 'utf8'); } catch { /* missing */ }
  if (current !== output) {
    console.error('src/api/types.gen.ts is out of date with schema/. Run `npm run types`.');
    process.exit(1);
  }
  console.log('types.gen.ts matches schema/');
} else {
  writeFileSync(outFile, output);
  console.log(`wrote ${outFile}`);
}
