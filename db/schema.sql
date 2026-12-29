-- SQLite schema for mp3_downloader (piratemp3)
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  email TEXT UNIQUE,
  display_name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS releases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  source_url TEXT,
  playlist_id TEXT,
  playlist_title TEXT,
  release_type TEXT NOT NULL DEFAULT 'unknown'
    CHECK (release_type IN ('single', 'ep', 'album', 'playlist', 'unknown')),
  album TEXT,
  album_artist TEXT,
  release_year INTEGER,
  is_playlist INTEGER NOT NULL DEFAULT 0 CHECK (is_playlist IN (0, 1)),
  track_count INTEGER NOT NULL DEFAULT 0,
  needs_user_input INTEGER NOT NULL DEFAULT 0 CHECK (needs_user_input IN (0, 1)),
  missing_fields TEXT NOT NULL DEFAULT '[]', -- JSON array of missing field names
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tracks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  release_id INTEGER NOT NULL,
  track_index INTEGER NOT NULL DEFAULT 1,
  source_id TEXT NOT NULL, -- yt-dlp video/track ID
  source_url TEXT NOT NULL,
  title TEXT NOT NULL,
  artist TEXT NOT NULL DEFAULT 'Unknown Artist',
  album TEXT,
  duration_seconds REAL,
  release_year INTEGER,
  file_format TEXT NOT NULL DEFAULT 'mp3',
  file_path TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (release_id) REFERENCES releases (id) ON DELETE CASCADE,
  UNIQUE (release_id, source_id)
);

CREATE TABLE IF NOT EXISTS queue_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  release_id INTEGER,
  track_id INTEGER,
  source_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'downloading', 'completed', 'failed', 'paused', 'cancelled')),
  priority INTEGER NOT NULL DEFAULT 0,
  progress_percent REAL NOT NULL DEFAULT 0,
  speed TEXT,
  eta TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  next_retry_at TEXT,
  error_category TEXT
    CHECK (error_category IS NULL OR error_category IN (
      'TRANSIENT', 'AUTH_THROTTLE', 'FORMAT_EXTRACTOR', 'PERMANENT', 'LOCAL_IO', 'UNKNOWN'
    )),
  error_code TEXT,
  error_retryable INTEGER CHECK (error_retryable IS NULL OR error_retryable IN (0, 1)),
  error_action TEXT,
  error_exit_code INTEGER,
  error_raw TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  started_at TEXT,
  completed_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  FOREIGN KEY (release_id) REFERENCES releases (id) ON DELETE SET NULL,
  FOREIGN KEY (track_id) REFERENCES tracks (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_releases_user_id ON releases (user_id);
CREATE INDEX IF NOT EXISTS idx_releases_playlist_id ON releases (playlist_id);
CREATE INDEX IF NOT EXISTS idx_tracks_release_id ON tracks (release_id);
CREATE INDEX IF NOT EXISTS idx_tracks_source_id ON tracks (source_id);
CREATE INDEX IF NOT EXISTS idx_queue_items_user_id ON queue_items (user_id);
CREATE INDEX IF NOT EXISTS idx_queue_items_status_priority ON queue_items (status, priority DESC, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_queue_items_release_id ON queue_items (release_id);
CREATE INDEX IF NOT EXISTS idx_queue_items_track_id ON queue_items (track_id);
