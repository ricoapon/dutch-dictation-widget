import { spawnSync } from 'node:child_process';
import { access, mkdir } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VOSK_ARCHIVE } from '../src/models.js';

const [modelFolder] = process.argv.slice(2);
if (!modelFolder) {
  console.error('Usage: npm run prepare:vosk -- <extracted vosk-model-small-nl-0.22 directory>');
  process.exit(1);
}

const source = resolve(modelFolder);
for (const file of ['am/final.mdl', 'conf/mfcc.conf', 'conf/model.conf']) {
  try {
    await access(join(source, file));
  } catch {
    console.error(`Missing ${file}. Pass the extracted Vosk model directory.`);
    process.exit(1);
  }
}

const archive = fileURLToPath(new URL(`../public/${VOSK_ARCHIVE}`, import.meta.url));
await mkdir(dirname(archive), { recursive: true });
const result = spawnSync('tar', ['-czf', archive, '-C', dirname(source), '--', basename(source)], { stdio: 'inherit' });
if (result.status !== 0) {
  console.error(result.error?.message ?? 'Could not create the Vosk archive.');
  process.exit(1);
}
console.log(`Vosk archive ready at ${archive}`);
