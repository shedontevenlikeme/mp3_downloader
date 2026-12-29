import { ytdlp } from './ytdlp.js';

export async function getMetadata(
  url,
  { flatPlaylist = false, signal } = {},
) {
  const flags = [
    '--dump-json',
    '--no-warnings',
    '--skip-download',
    ...(flatPlaylist ? ['--flat-playlist'] : []),
    url,
  ];

  const { output } = await ytdlp({ flags, signal });

  // yt-dlp outputs one JSON object per line (1 for a track, N for a playlist)
  return output
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}
