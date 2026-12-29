export function createQueries(db) {
  return {
    createUser({ username, email = null, displayName = null }) {
      const stmt = db.prepare(`
        INSERT INTO users (username, email, display_name)
        VALUES (@username, @email, @displayName)
      `);
      return stmt.run({ username, email, displayName }).lastInsertRowid;
    },

    insertRelease({
      userId,
      sourceUrl = null,
      playlistId = null,
      playlistTitle = null,
      releaseType = 'unknown',
      album = null,
      albumArtist = null,
      releaseYear = null,
      isPlaylist = false,
      trackCount = 0,
      needsUserInput = false,
      missingFields = [],
    }) {
      const stmt = db.prepare(`
        INSERT INTO releases (
          user_id, source_url, playlist_id, playlist_title, release_type,
          album, album_artist, release_year, is_playlist, track_count,
          needs_user_input, missing_fields
        ) VALUES (
          @userId, @sourceUrl, @playlistId, @playlistTitle, @releaseType,
          @album, @albumArtist, @releaseYear, @isPlaylist, @trackCount,
          @needsUserInput, @missingFields
        )
      `);
      return stmt.run({
        userId,
        sourceUrl,
        playlistId,
        playlistTitle,
        releaseType,
        album,
        albumArtist,
        releaseYear,
        isPlaylist: isPlaylist ? 1 : 0,
        trackCount,
        needsUserInput: needsUserInput ? 1 : 0,
        missingFields: JSON.stringify(missingFields),
      }).lastInsertRowid;
    },

    insertTrack({
      releaseId,
      trackIndex = 1,
      sourceId,
      sourceUrl,
      title,
      artist = 'Unknown Artist',
      album = null,
      durationSeconds = null,
      releaseYear = null,
      fileFormat = 'mp3',
      filePath = null,
    }) {
      const stmt = db.prepare(`
        INSERT INTO tracks (
          release_id, track_index, source_id, source_url, title,
          artist, album, duration_seconds, release_year, file_format, file_path
        ) VALUES (
          @releaseId, @trackIndex, @sourceId, @sourceUrl, @title,
          @artist, @album, @durationSeconds, @releaseYear, @fileFormat, @filePath
        )
        ON CONFLICT(release_id, source_id) DO UPDATE SET
          title = excluded.title,
          artist = excluded.artist,
          album = excluded.album,
          file_path = COALESCE(excluded.file_path, tracks.file_path),
          updated_at = datetime('now')
      `);
      return stmt.run({
        releaseId,
        trackIndex,
        sourceId,
        sourceUrl,
        title,
        artist,
        album,
        durationSeconds,
        releaseYear,
        fileFormat,
        filePath,
      }).lastInsertRowid;
    },

    enqueueItem({ userId, releaseId = null, trackId = null, sourceUrl, priority = 0 }) {
      const stmt = db.prepare(`
        INSERT INTO queue_items (user_id, release_id, track_id, source_url, priority)
        VALUES (@userId, @releaseId, @trackId, @sourceUrl, @priority)
      `);
      return stmt.run({ userId, releaseId, trackId, sourceUrl, priority }).lastInsertRowid;
    },
  };
}
