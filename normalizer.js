// metadata-normalizer.js

export const RELEASE_TYPE = {
  SINGLE: 'single',
  EP: 'ep',
  ALBUM: 'album',
  PLAYLIST: 'playlist',
  UNKNOWN: 'unknown',
};

const cleanArtist = (raw = '') =>
  raw
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/\s*VEVO$/i, '')
    .trim();

/**
 * Normalizes a single yt-dlp JSON entry (YouTube / YouTube Music)
 * into a clean track record. Works for both standalone songs and playlist items.
 */
export function normalizeTrack(
  entry,
  fallbackIndex = 0,
) {
  const rawArtist =
    entry.artist ||
    entry.album_artist ||
    entry.creator ||
    entry.uploader ||
    entry.channel ||
    '';

  let artist = cleanArtist(rawArtist);
  let title = (
    entry.track ||
    entry.title ||
    'Unknown Title'
  ).trim();

  // If YT didn't supply a dedicated `track` field, split "Artist - Song Title"
  if (!entry.track && title.includes(' - ')) {
    const [maybeArtist, ...rest] = title.split(' - ');
    if (!entry.artist && maybeArtist.trim()) {
      artist = cleanArtist(maybeArtist);
    }
    title = rest.join(' - ').trim();
  }

  return {
    index: entry.playlist_index ?? fallbackIndex + 1,
    id: entry.id,
    url:
      entry.webpage_url ||
      entry.url ||
      `https://www.youtube.com/watch?v=${entry.id}`,
    title,
    artist: artist || 'Unknown Artist',
    album: entry.album || entry.playlist_title || null,
    duration: entry.duration ?? null,
    releaseYear:
      entry.release_year ||
      (entry.upload_date
        ? Number(entry.upload_date.slice(0, 4))
        : null),
  };
}

/**
 * Normalizes an array of entries from getMetadata() into a unified release object
 * whether the URL was a single song, album, EP, or playlist.
 */
export function normalizeRelease(entries = []) {
  if (entries.length === 0) {
    return {
      isPlaylist: false,
      releaseType: RELEASE_TYPE.UNKNOWN,
      needsUserInput: true,
      missingFields: ['tracks'],
      playlistTitle: null,
      playlistId: null,
      trackCount: 0,
      album: null,
      albumArtist: null,
      tracks: [],
    };
  }

  const tracks = entries.map((entry, i) =>
    normalizeTrack(entry, i),
  );
  const isPlaylist = Boolean(
    entries[0]?.playlist_id || entries.length > 1,
  );

  const uniqueAlbums = [
    ...new Set(
      tracks.map((t) => t.album).filter(Boolean),
    ),
  ];
  const uniqueArtists = [
    ...new Set(
      tracks
        .map((t) => t.artist)
        .filter((a) => a !== 'Unknown Artist'),
    ),
  ];

  const album =
    uniqueAlbums.length === 1 ? uniqueAlbums[0] : null;
  const albumArtist =
    uniqueArtists.length === 1
      ? uniqueArtists[0]
      : uniqueArtists.length > 1
        ? 'Various Artists'
        : null;

  const missingFields = [];
  if (!album) missingFields.push('album');
  if (!albumArtist) missingFields.push('albumArtist');

  // Lightweight release-type inference
  let releaseType = RELEASE_TYPE.UNKNOWN;
  const titleHint = (
    entries[0]?.playlist_title ||
    album ||
    ''
  ).toLowerCase();

  if (!isPlaylist) {
    releaseType = RELEASE_TYPE.SINGLE;
  } else if (
    /\b(full album|album|lp)\b/i.test(titleHint)
  ) {
    releaseType = RELEASE_TYPE.ALBUM;
  } else if (
    /\b(ep|extended play)\b/i.test(titleHint)
  ) {
    releaseType = RELEASE_TYPE.EP;
  } else if (album && tracks.length >= 7) {
    releaseType = RELEASE_TYPE.ALBUM;
  } else if (
    album &&
    tracks.length >= 3 &&
    tracks.length <= 6
  ) {
    releaseType = RELEASE_TYPE.EP;
  }

  return {
    isPlaylist,
    releaseType,
    needsUserInput:
      releaseType === RELEASE_TYPE.UNKNOWN ||
      missingFields.length > 0,
    missingFields,
    playlistTitle: entries[0]?.playlist_title || null,
    playlistId: entries[0]?.playlist_id || null,
    trackCount: tracks.length,
    album,
    albumArtist,
    tracks,
  };
}
