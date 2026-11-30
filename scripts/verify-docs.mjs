import { access, readFile } from 'node:fs/promises';

const requiredFiles = [
  'README.md',
  'AGENTS.md',
  'CONTEXT.md',
  'docs/PRODUCT.md',
  'docs/ROADMAP.md',
  'docs/VERIFICATION.md',
  'docs/MODEL_BAKEOFF.md',
  'docs/OPEN_PROBLEMS.md',
];

await Promise.all(requiredFiles.map((path) => access(path)));

const agents = await readFile('AGENTS.md', 'utf8');
if (!agents.includes('Documentation definition of done')) {
  throw new Error('AGENTS.md must retain the documentation definition of done.');
}

console.log(`Documentation check passed (${requiredFiles.length} required files).`);
