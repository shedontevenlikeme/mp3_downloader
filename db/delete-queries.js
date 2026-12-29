export function deleteQueries(db) {
  return {
    // --- Users ---
    deleteUserById(id) {
      return db.prepare('DELETE FROM users WHERE id = ?').run(id);
    },

    // --- Releases ---
    deleteReleaseById(id) {
      return db.prepare('DELETE FROM releases WHERE id = ?').run(id);
    },

    // --- Tracks ---
    deleteTrackById(id) {
      return db.prepare('DELETE FROM tracks WHERE id = ?').run(id);
    },

    deleteTracksByRelease(releaseId) {
      return db.prepare('DELETE FROM tracks WHERE release_id = ?').run(releaseId);
    },

    // --- Queue ---
    deleteQueueItemById(id) {
      return db.prepare('DELETE FROM queue_items WHERE id = ?').run(id);
    },

    clearCompletedQueueItems(userId) {
      return db.prepare(`
        DELETE FROM queue_items
        WHERE user_id = ? AND status = 'completed'
      `).run(userId);
    },

    clearQueueByStatus(userId, status) {
      return db.prepare(`
        DELETE FROM queue_items
        WHERE user_id = ? AND status = ?
      `).run(userId, status);
    },
  };
}
