import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { ytdlp } from './ytdlp.js';

export const SEP = '___';
const OUTPUT_TEMPLATE =
  `%(playlist_index,track_number|01)02d${SEP}` +
  `%(artist,uploader,channel|Unknown Artist)s${SEP}` +
  `%(album,playlist_title|Unknown Album)s${SEP}` +
  `%(title|Untitled Track)s${SEP}` +
  `%(id)s.%(ext)s`;

export async function downloadToStaging(
  url,
  {
    stagingDir = './.staging',
    audioFormat = 'mp3',
    embedThumbnail = true,
    cookiesFromBrowser = 'chrome', // swap to 'firefox' if Chrome's keyring blocks it
    signal,
    onProgress,
  } = {},
) {
  await mkdir(stagingDir, { recursive: true });

  const flags = [
    '--yes-playlist',
    '-i',
    ...(cookiesFromBrowser
      ? ['--cookies-from-browser', cookiesFromBrowser]
      : []),
    '-x',
    '--audio-format',
    audioFormat,
    '--audio-quality',
    '0',
    '--embed-metadata',
    ...(embedThumbnail ? ['--embed-thumbnail'] : []),
    '--no-playlist-reverse',
    '-o',
    path.join(stagingDir, OUTPUT_TEMPLATE),
    url,
  ];

  await ytdlp({
    flags,
    signal,
    onStdout: (line) => {
      if (onProgress) onProgress(line);
    },
  });

  const files = await readdir(stagingDir);
  return files
    .filter((name) =>
      name.toLowerCase().endsWith(`.${audioFormat}`),
    )
    .sort((a, b) => a.localeCompare(b));
}
