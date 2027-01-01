// Starts a program of a check, and ends it when it takes too long. A check never waits without an end.
import { execFile } from 'node:child_process';

/** With all that it started: Windows would leave test files and their browsers running. On a busy computer this takes a while. */
const endAll = (child) => {
  if (process.platform === 'win32')
    execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { timeout: 120_000 }, () => {});
  else child.kill('SIGKILL');
};

/**
 * Runs Node.js with these arguments in a folder. Gives its problems: none, its output when it fails, or that it took longer
 * than minutes. Then it is ended, and nobody waits for that. env: what it gets beside the environment. end(child): a test
 * gives its own.
 */
export function program(args, { cwd, minutes, env = {}, end = endAll }) {
  return new Promise((done) => {
    const child = execFile(
      process.execPath,
      args,
      { cwd, env: { ...process.env, ...env }, maxBuffer: 100_000_000 },
      (error, out, err) => {
        clearTimeout(limit);
        done(error ? [`${out}${err}`.trim() || error.message] : []);
      },
    );
    const limit = setTimeout(() => {
      done([`It was ended after ${minutes} minutes without a result, so nobody knows whether it is right`]);
      end(child);
      // Something that it started could still hold its output.
      child.stdout.destroy();
      child.stderr.destroy();
      child.unref();
    }, minutes * 60_000);
  });
}
