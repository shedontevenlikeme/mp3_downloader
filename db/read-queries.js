export function readQueries(db) {
  return {
    // --- Users ---
    getUserByUsername(username) {
      return db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    },

    getUserById(id) {
      return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    },

    // --- Releases ---
    getReleaseById(id) {
      return db.prepare('SELECT * FROM releases WHERE id = ?').get(id);
    },

    findRelease({ userId, albumArtist, releaseType, album }) {
      return db.prepare(`
        SELECT * FROM releases
        WHERE user_id = @userId
          AND album_artist = @albumArtist
          AND release_type = @releaseType
          AND album = @album
        LIMIT 1
      `).get({ userId, albumArtist, releaseType, album });
    },

    listReleasesByUser(userId) {
      return db.prepare(`
        SELECT * FROM releases
        WHERE user_id = ?
        ORDER BY updated_at DESC
      `).all(userId);
    },

    // --- Tracks ---
    getTrackById(id) {
      return db.prepare('SELECT * FROM tracks WHERE id = ?').get(id);
    },

    getTracksByRelease(releaseId) {
      return db.prepare(`
        SELECT * FROM tracks
        WHERE release_id = ?
        ORDER BY track_index ASC
      `).all(releaseId);
    },

    findTrackBySource(releaseId, sourceId) {
      return db.prepare(`
        SELECT * FROM tracks
        WHERE release_id = ? AND source_id = ?
      `).get(releaseId, sourceId);
    },

    // --- Queue ---
    getNextPending() {
      return db.prepare(`
        SELECT * FROM queue_items
        WHERE status = 'pending'
        ORDER BY priority DESC, created_at ASC
        LIMIT 1
      `).get();
    },

    getQueueByUser(userId, status = null) {
      if (status) {
        return db.prepare(`
          SELECT * FROM queue_items
          WHERE user_id = ? AND status = ?
          ORDER BY priority DESC, created_at ASC
        `).all(userId, status);
      }
      return db.prepare(`
        SELECT * FROM queue_items
        WHERE user_id = ?
        ORDER BY created_at DESC
      `).all(userId);
    },

    getQueueItemById(id) {
      return db.prepare('SELECT * FROM queue_items WHERE id = ?').get(id);
    },
  };
}
