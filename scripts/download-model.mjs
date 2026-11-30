import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { modelDirectory, modelFiles, modelSource } from '../src/model.js';

const destination = new URL(`../static/${modelDirectory}`, import.meta.url);

for (const [file, expectedBytes] of Object.values(modelFiles)) {
  const target = new URL(file, destination);
  if ((await stat(target, { throwIfNoEntry: false }))?.size === expectedBytes) {
    console.log(`Reusing ${file}`);
    continue;
  }

  console.log(`Downloading ${file}`);
  const response = await fetch(new URL(file, modelSource), { signal: AbortSignal.timeout(300_000) });
  if (!response.ok || !response.body) {
    throw new Error(`Could not download ${file} (HTTP ${response.status}).`);
  }

  await mkdir(new URL('.', target), { recursive: true });
  const temporary = new URL(`${file}.${randomUUID()}.part`, destination);
  try {
    await pipeline(Readable.fromWeb(response.body), createWriteStream(temporary, { flags: 'wx' }));
    const { size } = await stat(temporary);
    if (size !== expectedBytes) throw new Error(`${file} has ${size} bytes, expected ${expectedBytes}.`);
    await rename(temporary, target);
  } finally {
    await rm(temporary, { force: true });
  }
}
