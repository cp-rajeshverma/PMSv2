import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** A temporary folder with the given files, removed after the test. Returns its path. */
export function folderWith(t, files) {
  const root = mkdtempSync(join(tmpdir(), 'sdlcpipe-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 10 }));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(
      join(root, name),
      typeof content === 'string' || Buffer.isBuffer(content) ? content : JSON.stringify(content),
    );
  }
  return root;
}

/** Renames a folder. On Windows a virus scanner can hold a new one for a moment, so this tries again. */
export async function move(from, to) {
  for (let attempt = 1; ; attempt++) {
    try {
      renameSync(from, to);
      return;
    } catch (error) {
      if (error.code !== 'EPERM' || attempt === 50) throw error;
      await new Promise((done) => setTimeout(done, 50));
    }
  }
}
