import fs from 'node:fs/promises';
import path from 'node:path';
export async function removePreviewFiles(directory) {
  let entries;
  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  for (const entry of entries) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await removePreviewFiles(file);
    else if (
      entry.name.startsWith('.dev.vars') ||
      entry.name === '.env' ||
      entry.name.startsWith('.env.')
    )
      await fs.rm(file);
  }
}
export async function assertRuntimeArtifacts(directory, secrets = {}) {
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await assertRuntimeArtifacts(file, secrets);
      continue;
    }
    if (!entry.isFile())
      throw new Error('Unsupported runtime artifact: ' + file);
    if (
      entry.name.startsWith('.dev.vars') ||
      entry.name === '.env' ||
      entry.name.startsWith('.env.')
    )
      throw new Error(
        'Private preview environment file in runtime artifact: ' + file,
      );
    const bytes = await fs.readFile(file);
    if (entry.name.startsWith('_astro_data-layer-content_')) {
      const match = /\bJSON\.parse\(("(?:\\.|[^"\\])*")\)/.exec(
        bytes.toString(),
      );
      if (!match) throw new Error('Unrecognized runtime content store format');
      const serialized = JSON.parse(JSON.parse(match[1]));
      const map = serialized[0];
      if (!Array.isArray(map) || map[0] !== 'Map' || map.length % 2 !== 1)
        throw new Error('Unrecognized runtime content store format');
      for (let index = 1; index < map.length; index += 2) {
        const key = serialized[map[index]];
        const value = serialized[map[index + 1]];
        if (typeof key !== 'string')
          throw new Error('Unrecognized runtime content store format');
        if (key.startsWith('meta::')) continue;
        if (!Array.isArray(value) || value[0] !== 'Map' || value.length !== 1)
          throw new Error(
            'Bundled content found in runtime artifact; read content from D1',
          );
      }
    }
    for (const [name, value] of Object.entries(secrets))
      if (value && bytes.includes(Buffer.from(value)))
        throw new Error(
          `Credential ${name} found in runtime artifact ${file}; value was not logged`,
        );
  }
}
