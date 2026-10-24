-- MRU 首页存储（唯一真源：.docs/10-23/OpenItMRU数据模型.md §2；变更须同步文档）

PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS mru_entry (
  id              INTEGER PRIMARY KEY,
  path            TEXT NOT NULL UNIQUE,
  name            TEXT NOT NULL,
  size            INTEGER,
  last_opened_at  INTEGER NOT NULL,
  open_count      INTEGER NOT NULL DEFAULT 1,
  pinned          INTEGER NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'alive',
  relocated_from  TEXT
);

CREATE VIRTUAL TABLE IF NOT EXISTS mru_fts USING fts5(
  name, path, content='mru_entry', content_rowid='id'
);

CREATE TRIGGER IF NOT EXISTS mru_ai AFTER INSERT ON mru_entry BEGIN
  INSERT INTO mru_fts(rowid, name, path) VALUES (new.id, new.name, new.path);
END;

CREATE TRIGGER IF NOT EXISTS mru_ad AFTER DELETE ON mru_entry BEGIN
  INSERT INTO mru_fts(mru_fts, rowid, name, path) VALUES ('delete', old.id, old.name, old.path);
END;

CREATE TRIGGER IF NOT EXISTS mru_au AFTER UPDATE ON mru_entry BEGIN
  INSERT INTO mru_fts(mru_fts, rowid, name, path) VALUES ('delete', old.id, old.name, old.path);
  INSERT INTO mru_fts(rowid, name, path) VALUES (new.id, new.name, new.path);
END;
