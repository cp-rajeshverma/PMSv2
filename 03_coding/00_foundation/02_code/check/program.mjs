// Starts a program of a check, and ends it when it takes too long. A check never waits without an end.
import { execFile, spawnSync } from 'node:child_process';

/**
 * Runs Node.js with these arguments in a folder. Gives its problems: none, its output when it fails, or that it took longer
 * than minutes. Then everything that it has started ends too: Windows would leave test files and their browsers running.
 */
export function program(args, { cwd, minutes }) {
  return new Promise((done) => {
    const child = execFile(process.execPath, args, { cwd, maxBuffer: 100_000_000 }, (error, out, err) => {
      clearTimeout(limit);
      done(error ? [`${out}${err}`.trim() || error.message] : []);
    });
    const limit = setTimeout(() => {
      if (process.platform === 'win32')
        spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore', timeout: 20_000 });
      else child.kill('SIGKILL');
      // Not left to the end of the program: something that it started could still hold its output.
      done([`It was ended after ${minutes} minutes without a result, so nobody knows whether it is right`]);
      child.stdout.destroy();
      child.stderr.destroy();
      child.unref();
    }, minutes * 60_000);
  });
}
