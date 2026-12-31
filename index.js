import {
  appendFile,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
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
import { downloadToStaging, SEP } from './download.js';
import { processStaging } from './postprocess.js';
import { loadQueue, saveQueue } from './queue.js';

const ERROR_LOG = path.resolve('./errors.jsonl');
const STAGING_DIR = path.resolve('./.staging');
const rl = createInterface({ input, output });
const controller = new AbortController();

const queue = [];
let currentUrl = null;
let isWorking = false;
let shouldExitWhenIdle = false;

function print(msg) {
  clearLine(output, 0);
  cursorTo(output, 0);
  output.write(msg + '\n');
  rl.prompt(true);
}

function ask(question) {
  return new Promise((resolve) =>
    rl.question(question, resolve),
  );
}

async function persistQueue() {
  const snapshot = currentUrl
    ? [currentUrl, ...queue]
    : [...queue];
  await saveQueue(snapshot);
}

function parseTrackFromDestination(destPath) {
  const filename = path.basename(destPath);
  const ext = path.extname(filename);
  const base = path.basename(filename, ext);
  const parts = base.split(SEP);
  if (parts.length < 5) return null;

  const [, rawArtist, , rawTitle, rawId] = parts;
  return {
    id: rawId.trim(),
    track: `${rawArtist} - ${rawTitle}`,
  };
}

async function logError(url, err, context = {}) {
  const ids = [
    ...new Set(
      [
        ...(err.message || '').matchAll(
          /ERROR:\s*\[youtube\]\s*([\w-]{11}):/g,
        ),
      ].map((m) => m[1]),
    ),
  ];

  const failed =
    ids.length > 0
      ? ids.map((id) => ({
          id,
          track: context.tracksById?.get(id) ?? null,
        }))
      : context.lastTrack
        ? [context.lastTrack]
        : [];

  const entry = {
    timestamp: new Date().toISOString(),
    url,
    playlist: context.playlist ?? null,
    failed,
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

async function retryErrors({
  includeAll = false,
} = {}) {
  let raw;
  try {
    raw = await readFile(ERROR_LOG, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') {
      print(
        '[Retry] No errors.jsonl found — nothing to retry.',
      );
      return;
    }
    throw err;
  }

  const lines = raw.trim().split('\n').filter(Boolean);
  if (lines.length === 0) {
    print(
      '[Retry] errors.jsonl is empty — nothing to retry.',
    );
    return;
  }

  const seen = new Set(
    currentUrl ? [currentUrl, ...queue] : queue,
  );
  const toRetry = [];
  const kept = [];

  for (const line of lines) {
    try {
      const entry = JSON.parse(line);
      const canRetry =
        includeAll || entry.code !== 'UNAVAILABLE';

      if (canRetry && entry.url) {
        if (!seen.has(entry.url)) {
          seen.add(entry.url);
          toRetry.push(entry.url);
        }
      } else {
        kept.push(line);
      }
    } catch {
      // Skip any malformed line
    }
  }

  if (toRetry.length === 0) {
    print(
      '[Retry] No retryable URLs found in errors.jsonl.',
    );
    return;
  }

  await writeFile(
    ERROR_LOG,
    kept.length > 0 ? kept.join('\n') + '\n' : '',
    'utf8',
  );

  queue.push(...toRetry);
  await persistQueue();
  print(
    `[Retry] Re-queued ${toRetry.length} URL(s) (${kept.length} skipped and kept in errors.jsonl).`,
  );
  processQueue();
}

function createProgressHandler(context) {
  return (line) => {
    const plMatch = line.match(
      /^\[download\] Downloading playlist:\s*(.+)$/,
    );
    if (plMatch) {
      context.playlist = plMatch[1].trim();
      print(
        `\n Downloading playlist: ${context.playlist}`,
      );
      return;
    }

    const destMatch = line.match(
      /^\[download\] Destination:\s*(.+)$/,
    );
    if (destMatch) {
      const parsed = parseTrackFromDestination(
        destMatch[1].trim(),
      );
      if (parsed) {
        context.tracksById.set(
          parsed.id,
          parsed.track,
        );
        context.lastTrack = parsed;
      }
      return;
    }

    if (
      line.startsWith('[download] Downloading item')
    ) {
      print(` ${line.replace('[download] ', '')}`);
      return;
    }

    if (line.startsWith('[ExtractAudio]')) {
      print(' Converting to mp3...');
      return;
    }
  };
}

async function processQueue() {
  if (isWorking) return;
  isWorking = true;

  while (
    queue.length > 0 &&
    !controller.signal.aborted
  ) {
    const url = queue.shift();
    currentUrl = url;

    const context = {
      playlist: null,
      tracksById: new Map(),
      lastTrack: null,
    };
    print(
      `\n[Queue] Starting (${queue.length} remaining): ${url}`,
    );

    try {
      await downloadToStaging(url, {
        stagingDir: STAGING_DIR,
        signal: controller.signal,
        onProgress: createProgressHandler(context),
      });

      const tracks = await processStaging({
        stagingDir: STAGING_DIR,
        signal: controller.signal,
      });

      currentUrl = null;
      await persistQueue();

      print(
        `[Queue] Done! Processed ${tracks.length} track(s).`,
      );
      for (const t of tracks) {
        print(` [${t.index}] ${t.path}`);
      }
    } catch (err) {
      if (err.name === 'AbortError') break;
      await logError(url, err, context);
      currentUrl = null;
      await persistQueue();
      const label =
        context.playlist ||
        context.lastTrack?.track ||
        url;
      print(
        `[Queue] Failed for ${label} (${err.details?.code ?? 'ERROR'}) — logged to errors.jsonl`,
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

process.on('SIGINT', async () => {
  clearLine(output, 0);
  cursorTo(output, 0);
  output.write(
    '\nCancelling current download and saving queue...\n',
  );
  controller.abort();
  await persistQueue();
  rl.close();
  process.exit(130);
});

// Clear any leftovers from a previous crash or hard Ctrl+C
await rm(STAGING_DIR, {
  recursive: true,
  force: true,
});

console.log(
  'Paste YouTube URLs anytime (one per line). Commands: "retry", "retry all", "q" to quit.\n',
);

// Check for saved queue from a previous aborted session
const savedQueue = await loadQueue();
if (savedQueue.length > 0) {
  const answer = await ask(
    `Found ${savedQueue.length} unfinished URL(s) in queue. Resume? (Y/n): `,
  );
  if (answer.trim().toLowerCase() === 'n') {
    await saveQueue([]);
    console.log('[Queue] Saved queue cleared.\n');
  } else {
    queue.push(...savedQueue);
    processQueue();
  }
}

rl.setPrompt('> ');
rl.prompt();

rl.on('line', async (raw) => {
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

  if (line === 'retry' || line === 'retry all') {
    retryErrors({ includeAll: line === 'retry all' });
    rl.prompt();
    return;
  }

  if (line) {
    queue.push(line);
    await persistQueue();
    if (isWorking) {
      print(
        `[Queue] Added to queue (#${queue.length} waiting).`,
      );
    }
    processQueue();
  }

  rl.prompt();
});
