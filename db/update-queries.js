export function updateQueries(db) {
  return {
    // --- Releases ---
    updateReleaseMetadata(id, updates = {}) {
      const allowed = [
        'release_type', 'album', 'album_artist', 'release_year',
        'track_count', 'needs_user_input', 'missing_fields',
      ];
      const fields = ["updated_at = datetime('now')"];
      const params = { id };

      for (const key of allowed) {
        if (key in updates) {
          fields.push(`${key} = @${key}`);
          if (key === 'needs_user_input') {
            params[key] = updates[key] ? 1 : 0;
          } else if (key === 'missing_fields') {
            params[key] = JSON.stringify(updates[key]);
          } else {
            params[key] = updates[key];
          }
        }
      }

      const stmt = db.prepare(`UPDATE releases SET ${fields.join(', ')} WHERE id = @id`);
      return stmt.run(params);
    },

    // --- Tracks ---
    updateTrackFilePath(id, filePath) {
      return db.prepare(`
        UPDATE tracks
        SET file_path = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(filePath, id);
    },

    // --- Queue ---
    updateQueueStatus(id, status, extra = {}) {
      const fields = ['status = @status', "updated_at = datetime('now')"];
      const params = { id, status };

      if (status === 'downloading') fields.push("started_at = datetime('now')");
      if (status === 'completed') {
        fields.push("completed_at = datetime('now')");
        fields.push('progress_percent = 100');
      }

      const allowed = [
        'progress_percent', 'speed', 'eta', 'attempt_count', 'next_retry_at',
        'error_category', 'error_code', 'error_retryable', 'error_action',
        'error_exit_code', 'error_raw',
      ];

      for (const key of allowed) {
        if (key in extra) {
          fields.push(`${key} = @${key}`);
          params[key] = key === 'error_retryable' && extra[key] !== null
            ? (extra[key] ? 1 : 0)
            : extra[key];
        }
      }

      const stmt = db.prepare(`UPDATE queue_items SET ${fields.join(', ')} WHERE id = @id`);
      return stmt.run(params);
    },

    resetQueueItemForRetry(id, nextRetryAt = null) {
      return db.prepare(`
        UPDATE queue_items
        SET status = 'pending',
            progress_percent = 0,
            speed = NULL,
            eta = NULL,
            next_retry_at = ?,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(nextRetryAt, id);
    },
  };
}
