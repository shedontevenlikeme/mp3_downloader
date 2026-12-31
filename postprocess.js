import { spawn } from 'node:child_process';
import {
  appendFile,
  mkdir,
  readdir,
  rm,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { SEP } from './download.js';

const DEFAULT_OUTPUT_ROOT = path.join(
  os.homedir(),
  'Music',
  'Library',
);

function sanitizeSegment(
  str = '',
  fallback = 'Unknown',
) {
  const cleaned = str
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\s*VEVO$/i, '')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

function inferReleaseType(album = '', trackCount = 1) {
  const hint = album.toLowerCase();
  if (trackCount <= 1) return 'single';
  if (/\b(full album|album|lp)\b/i.test(hint))
    return 'album';
  if (/\b(ep|extended play)\b/i.test(hint))
    return 'ep';
  if (trackCount >= 7) return 'album';
  if (trackCount >= 3 && trackCount <= 6) return 'ep';
  return 'playlist';
}

function resolveAlbumArtist(tracks) {
  const counts = new Map();
  for (const t of tracks) {
    counts.set(
      t.artist,
      (counts.get(t.artist) ?? 0) + 1,
    );
  }
  const sorted = [...counts.entries()].sort(
    (a, b) => b[1] - a[1],
  );
  return sorted[0]?.[0] || 'Unknown Artist';
}

function parseStagingFilename(filename) {
  const ext = path.extname(filename);
  const base = path.basename(filename, ext);
  const parts = base.split(SEP);

  if (parts.length < 5) {
    throw new Error(
      `Unexpected staging filename format: ${filename}`,
    );
  }

  const [
    rawIndex,
    rawArtist,
    rawAlbum,
    rawTitle,
    rawId,
  ] = parts;
  const artistParts = rawArtist
    .split(',')
    .map((a) => sanitizeSegment(a, ''))
    .filter(Boolean);

  const primaryArtist =
    artistParts[0] || 'Unknown Artist';
  const featuredArtists = artistParts.slice(1);
  let title = sanitizeSegment(
    rawTitle,
    'Untitled Track',
  );

  const alreadyHasFeat =
    /\b(feat\.?|ft\.?|featuring)\b/i.test(title);
  if (featuredArtists.length > 0 && !alreadyHasFeat) {
    title = `${title} (feat. ${featuredArtists.join(', ')})`;
  }

  return {
    filename,
    index: rawIndex.padStart(2, '0'),
    artist: primaryArtist,
    album: sanitizeSegment(rawAlbum, 'Unknown Album'),
    title,
    id: rawId.trim(),
    ext: ext.replace(/^\./, '').toLowerCase() || 'mp3',
  };
}

function runFfmpeg(args, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', args, {
      stdio: ['ignore', 'ignore', 'pipe'],
      signal,
    });

    const stderr = [];
    child.stderr.on('data', (chunk) =>
      stderr.push(chunk.toString()),
    );

    child.on('error', (err) => reject(err));
    child.on('close', (code) => {
      if (code === 0) return resolve();
      reject(
        new Error(
          `ffmpeg exited with code ${code}:\n${stderr.join('')}`,
        ),
      );
    });
  });
}

export async function processStaging({
  stagingDir = './.staging',
  outputRoot = DEFAULT_OUTPUT_ROOT,
  archivePath = './.archive.txt',
  audioFormat = 'mp3',
  signal,
} = {}) {
  const entries = await readdir(stagingDir);
  const audioNames = entries
    .filter((name) =>
      name.toLowerCase().endsWith(`.${audioFormat}`),
    )
    .sort((a, b) => a.localeCompare(b));

  if (audioNames.length === 0) {
    return [];
  }

  const tracks = audioNames.map(parseStagingFilename);
  const albumArtist = resolveAlbumArtist(tracks);
  const releaseType = inferReleaseType(
    tracks[0].album,
    tracks.length,
  );
  const results = [];

  for (const meta of tracks) {
    const finalDir = path.join(
      outputRoot,
      albumArtist,
      releaseType,
      meta.album,
    );
    await mkdir(finalDir, { recursive: true });

    const finalPath = path.join(
      finalDir,
      `${meta.index} - ${meta.title}.${meta.ext}`,
    );
    const stagingPath = path.join(
      stagingDir,
      meta.filename,
    );

    await runFfmpeg(
      [
        '-y',
        '-i',
        stagingPath,
        '-map',
        '0:a',
        '-map',
        '0:v?',
        '-c:a',
        'copy',
        '-c:v',
        'mjpeg',
        '-q:v',
        '2',
        '-vf',
        "crop='if(gt(ih,iw),iw,ih)':'if(gt(iw,ih),ih,iw)'",
        '-disposition:v:0',
        'attached_pic',
        '-id3v2_version',
        '3',
        '-metadata',
        `title=${meta.title}`,
        '-metadata',
        `artist=${meta.artist}`,
        '-metadata',
        `album=${meta.album}`,
        '-metadata',
        `album_artist=${albumArtist}`,
        '-metadata',
        `track=${Number(meta.index)}`,
        '-metadata',
        `comment=id:${meta.id}`,
        finalPath,
      ],
      signal,
    );

    await appendFile(
      archivePath,
      `youtube ${meta.id}\n`,
      'utf8',
    );
    await rm(stagingPath, { force: true });
    results.push({
      ...meta,
      albumArtist,
      releaseType,
      path: finalPath,
    });
  }

  await rm(stagingDir, {
    recursive: true,
    force: true,
  });
  return results;
}
