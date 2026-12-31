import { appendFile, rm } from 'node:fs/promises';
import path from 'node:path';
import {
  clearLine,
  createInterface,
  cursorTo,
} from 'node:readline';
import {
  stdin as input,
  stdout as output,
} from 'node:process';
import { downloadToStaging } from './download.js';
import { processStaging } from './postprocess.js';

const ERROR_LOG = path.resolve('./errors.jsonl');
const STAGING_DIR = path.resolve('./.staging');
const rl = createInterface({ input, output });
const controller = new AbortController();

const queue = [];
let isWorking = false;
let shouldExitWhenIdle = false;

function print(msg) {
  clearLine(output, 0);
  cursorTo(output, 0);
  output.write(msg + '\n');
  rl.prompt(true);
}

async function logError(url, err) {
  const entry = {
    timestamp: new Date().toISOString(),
    url,
    code: err.details?.code ?? 'UNKNOWN_ERROR',
    category: err.details?.category ?? 'UNKNOWN',
    retryable: err.details?.retryable ?? false,
    message: err.message,
  };

  await appendFile(
    ERROR_LOG,
    JSON.stringify(entry) + '\n',
    'utf8',
  );
}

function handleProgress(line) {
  if (
    line.startsWith('[download] Downloading playlist:')
  ) {
    print(`\n  ${line.replace('[download] ', '')}`);
    return;
  }

  if (line.startsWith('[download] Downloading item')) {
    print(`  ${line.replace('[download] ', '')}`);
    return;
  }

  if (line.startsWith('[ExtractAudio]')) {
    print('  Converting to mp3...');
    return;
  }
}

async function processQueue() {
  if (isWorking) return;
  isWorking = true;

  while (
    queue.length > 0 &&
    !controller.signal.aborted
  ) {
    const url = queue.shift();
    print(
      `\n[Queue] Starting (${queue.length} remaining): ${url}`,
    );

    try {
      await downloadToStaging(url, {
        stagingDir: STAGING_DIR,
        signal: controller.signal,
        onProgress: handleProgress,
      });

      const tracks = await processStaging({
        stagingDir: STAGING_DIR,
        signal: controller.signal,
      });

      print(
        `[Queue] Done! Processed ${tracks.length} track(s).`,
      );
      for (const t of tracks) {
        print(`  [${t.index}] ${t.path}`);
      }
    } catch (err) {
      if (err.name === 'AbortError') break;
      await logError(url, err);
      print(
        `[Queue] Failed for ${url} (${err.details?.code ?? 'ERROR'}) — logged to errors.jsonl`,
      );
    } finally {
      await rm(STAGING_DIR, {
        recursive: true,
        force: true,
      });
    }
  }

  isWorking = false;

  if (
    shouldExitWhenIdle ||
    controller.signal.aborted
  ) {
    rl.close();
    process.exit(controller.signal.aborted ? 130 : 0);
  }
}

process.on('SIGINT', () => {
  clearLine(output, 0);
  cursorTo(output, 0);
  output.write(
    '\nCancelling current download and exiting...\n',
  );
  controller.abort();
  rl.close();
});

// Clear any leftovers from a previous crash or hard Ctrl+C
await rm(STAGING_DIR, {
  recursive: true,
  force: true,
});

console.log(
  'Paste YouTube URLs anytime (one per line). Type "q" to quit when queue finishes.\n',
);
rl.setPrompt('> ');
rl.prompt();

rl.on('line', (raw) => {
  const line = raw.trim();

  if (
    line === 'q' ||
    line === 'quit' ||
    line === 'exit'
  ) {
    if (!isWorking && queue.length === 0) {
      rl.close();
      process.exit(0);
    }
    shouldExitWhenIdle = true;
    print(
      `[Queue] Will exit after ${queue.length + (isWorking ? 1 : 0)} remaining item(s)...`,
    );
    return;
  }

  if (line) {
    queue.push(line);
    if (isWorking) {
      print(
        `[Queue] Added to queue (#${queue.length} waiting).`,
      );
    }
    processQueue();
  }

  rl.prompt();
});
