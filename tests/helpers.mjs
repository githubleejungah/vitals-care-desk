import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const read = (p) => readFileSync(join(ROOT, p), 'utf8');
export const json = (p) => JSON.parse(read(p));
export const rules = json('site/config/rules.json');
export const scenario = json('site/data/scenario.json');
export const data = json('site/data/ward-data.json');
