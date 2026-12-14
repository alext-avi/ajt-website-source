import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  removePreviewFiles,
  assertRuntimeArtifacts,
} from './lib/runtime-artifacts.mjs';
test('runtime builds remove preview environment files and reject credentials in remaining artifacts', async (t) => {
  const root = await fs.mkdtemp(
    path.join(os.tmpdir(), 'ajt-runtime-artifacts-'),
  );
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, 'server'));
  const key = 'synthetic-private-credential';
  await fs.writeFile(
    path.join(root, 'server/.dev.vars'),
    `B2_MEDIA_APPLICATION_KEY=${key}`,
  );
  await fs.writeFile(
    path.join(root, 'server/.env.preview'),
    `B2_MEDIA_APPLICATION_KEY=${key}`,
  );
  await fs.writeFile(path.join(root, 'server/entry.mjs'), 'export default {};');
  await assert.rejects(assertRuntimeArtifacts(root), /Private preview/);
  await removePreviewFiles(root);
  await assertRuntimeArtifacts(root, { B2_MEDIA_APPLICATION_KEY: key });
  await fs.writeFile(
    path.join(root, 'server/entry.mjs'),
    `export const accidental=${JSON.stringify(key)};`,
  );
  await assert.rejects(
    assertRuntimeArtifacts(root, { B2_MEDIA_APPLICATION_KEY: key }),
    (error) =>
      error.message.includes('B2_MEDIA_APPLICATION_KEY') &&
      !error.message.includes(key),
  );
});

test('runtime artifact checks reject bundled project entries and unknown store formats', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ajt-runtime-content-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const file = path.join(root, '_astro_data-layer-content_fixture.mjs');
  const writeStore = (data) =>
    fs.writeFile(
      file,
      `export default JSON.parse(${JSON.stringify(JSON.stringify(data))});`,
    );
  await writeStore([['Map', 1, 2], 'projects', ['Map']]);
  await assertRuntimeArtifacts(root);
  await writeStore([
    ['Map', 1, 2],
    'projects',
    ['Map', 3, 4],
    'example',
    { body: 'A synthetic project body' },
  ]);
  await assert.rejects(assertRuntimeArtifacts(root), /Bundled content found/);
  await fs.writeFile(file, 'export default new Map();');
  await assert.rejects(
    assertRuntimeArtifacts(root),
    /Unrecognized runtime content store/,
  );
});
