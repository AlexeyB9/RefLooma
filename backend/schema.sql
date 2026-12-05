CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    product TEXT NOT NULL,
    version TEXT NOT NULL,
    url TEXT NOT NULL,
    tags TEXT NOT NULL,
    body TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS chunks (
    id INTEGER PRIMARY KEY,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    excerpt TEXT NOT NULL,
    search_text TEXT NOT NULL,
    embedding BLOB NOT NULL,
    UNIQUE (document_id, position)
);

CREATE INDEX IF NOT EXISTS documents_scope ON documents(product, version);

CREATE VIRTUAL TABLE IF NOT EXISTS chunk_index USING fts5(
    search_text, content='chunks', content_rowid='id', tokenize='unicode61'
);

CREATE TRIGGER IF NOT EXISTS fts_insert AFTER INSERT ON chunks BEGIN
    INSERT INTO chunk_index(rowid, search_text) VALUES (new.id, new.search_text);
END;

CREATE TRIGGER IF NOT EXISTS fts_delete AFTER DELETE ON chunks BEGIN
    INSERT INTO chunk_index(chunk_index, rowid, search_text)
    VALUES ('delete', old.id, old.search_text);
END;

CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
