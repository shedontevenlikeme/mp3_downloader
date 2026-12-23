import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

async function ytdlp({ flags = [] } = {}) {
  const config = {
    stdio: ['ignore', 'pipe', 'pipe'],
    signal: ABORT.signal,
  };
  const output = [];
  const errors = [];

  return new Promise((resolve, reject) => {
    const proccess = spawn('yt-dlp', flags, config);

    const read = {
      stdout: (line) => output.push(line),
      stderr: (line) => errors.push(line),
    };
    const cleanup = () => {
      read.stderr.close();
      read.stdout.close();
    };
    const events = {
      error: (err) => {
        cleanup();
        reject(err);
      },
      close: (code, signal) => {
        cleanup();
        if (code === 0) {
          resolve({ output, errors });
        } else {
          reject(
            new Error(
              errors.join('\n') ||
                `yt-dlp exited with code ${code ?? 'null'} (signal: ${signal ?? 'none'})`,
            ),
          );
        }
      },
    };

    Object.keys(read).forEach((input) => {
      const fn = read[input];
      read[input] = createInterface({
        input: proccess[input],
        crlfDelay: Infinity,
      });
      read[input].on('line', fn);
    });

    Object.keys(events).forEach((event) => {
      proccess.on(event, events[event]);
    });
  });
}
