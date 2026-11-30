import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { dirname } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { createGzip } from 'node:zlib';
import { unzipSync } from 'fflate';
import tar from 'tar-stream';
import { VOSK_MODELS, voskArchive } from '../src/models.js';

async function addEntries(pack, entries) {
  // The Vosk worker extracts the archive into its own filesystem. Create its
  // directories before their files, even when the ZIP omits directory members.
  const directories = new Set();
  for (const [name] of entries) {
    const parts = name.split('/');
    for (let depth = 1; depth < parts.length; depth++) {
      directories.add(`${parts.slice(0, depth).join('/')}/`);
    }
  }
  for (const name of directories) pack.entry({ name, type: 'directory' });
  for (const [name, bytes] of entries) {
    const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    await new Promise((resolve, reject) => {
      pack.entry({ name, size: buffer.length }, buffer, (error) => error ? reject(error) : resolve());
    });
  }
  pack.finalize();
}

async function ensureModel({ source, size }) {
  const archive = fileURLToPath(new URL(`../public/${voskArchive(source)}`, import.meta.url));
  const cached = await stat(archive, { throwIfNoEntry: false });
  if (cached?.isFile() && cached.size > 0) return;

  const modelUrl = `https://alphacephei.com/vosk/models/${source}.zip`;
  console.log(`Downloading ${source} from Alpha Cephei (${size})…`);
  const response = await fetch(modelUrl, { signal: AbortSignal.timeout(90_000) });
  if (!response.ok) throw new Error(`Model server returned HTTP ${response.status}.`);
  const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
  const entries = Object.entries(files).filter(([name]) => !name.endsWith('/'));
  const root = entries[0]?.[0].split('/')[0];
  const requiredFiles = ['am/final.mdl', 'conf/mfcc.conf', 'conf/model.conf'];
  if (requiredFiles.some((name) => !files[`${root}/${name}`]?.length) || entries.some(([name]) => (
    !name.startsWith(`${root}/`) || name.includes('\\') || name.split('/').some((part) => part === '..' || part === '.')
  ))) {
    throw new Error('The download does not contain the expected Dutch model files.');
  }

  await mkdir(dirname(archive), { recursive: true });
  const temporary = `${archive}.${randomUUID()}.tmp`;
  const pack = tar.pack();
  try {
    await Promise.all([
      pipeline(pack, createGzip(), createWriteStream(temporary, { flags: 'wx' })),
      addEntries(pack, entries),
    ]);
    await rename(temporary, archive);
  } finally {
    await rm(temporary, { force: true });
  }
  console.log(`Cached ${source} in public/models/.`);
}

for (const model of VOSK_MODELS) {
  try {
    await ensureModel(model);
  } catch (error) {
    console.error(`Could not cache ${model.source}. ${error.message}`);
    if (process.argv.includes('--optional')) {
      console.error('Run npm run download:vosk to retry downloads for unavailable models.');
    } else {
      process.exitCode = 1;
    }
  }
}
