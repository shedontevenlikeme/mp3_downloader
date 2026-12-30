import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { classifyYtdlpError } from './error.js';

export async function ytdlp({
  flags = [],
  signal,
  onStdout,
} = {}) {
  // Ensure ANSI codes never break stderr regex classification
  const args = flags.includes('--no-color')
    ? flags
    : ['--no-color', ...flags];
  const config = {
    stdio: ['ignore', 'pipe', 'pipe'],
    signal,
  };

  const output = [];
  const errors = [];

  return new Promise((resolve, reject) => {
    const child = spawn('yt-dlp', args, config);

    const rl = {
      stdout: createInterface({
        input: child.stdout,
        crlfDelay: Infinity,
      }),
      stderr: createInterface({
        input: child.stderr,
        crlfDelay: Infinity,
      }),
    };

    const cleanup = () => {
      rl.stdout?.close();
      rl.stderr?.close();
    };

    rl.stdout.on('line', (line) => {
      if (onStdout) {
        onStdout(line);
      }
      output.push(line);
    });
    rl.stderr.on('line', (line) => errors.push(line));

    child.on('error', (err) => {
      cleanup();

      // Let caller handle intentional cancellations cleanly
      if (err.name === 'AbortError') {
        return reject(err);
      }

      const classified = classifyYtdlpError({
        exitCode: null,
        stderr: errors.join('\n'),
        spawnError: err,
      });

      const error = new Error(
        classified.raw || err.message,
      );
      error.details = classified;
      reject(error);
    });

    child.on('close', (code, closeSignal) => {
      cleanup();

      if (code === 0) {
        return resolve({ output, errors });
      }

      const classified = classifyYtdlpError({
        exitCode: code,
        stderr: errors.join('\n'),
      });

      const error = new Error(
        classified.raw ||
          `yt-dlp exited with code ${code ?? 'null'} (signal: ${closeSignal ?? 'none'})`,
      );
      error.details = classified;
      reject(error);
    });
  });
}
