from contextlib import contextmanager
import json
from pathlib import Path
import re
import sqlite3
from uuid import uuid4

from .config import DB_PATH, ROOT
from .models import embed


DOCUMENT_FIELDS = ("title", "product", "version", "url", "tags", "body")


@contextmanager
def connection():
    db = sqlite3.connect(DB_PATH, timeout=8)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    try:
        with db:
            yield db
    finally:
        db.close()


def split_body(body, limit=620):
    chunks = []
    for paragraph in re.split(r"\n\s*\n", body.strip()):
        words = paragraph.split()
        line = []
        size = 0
        for word in words:
            if line and size + len(word) + 1 > limit:
                chunks.append(" ".join(line))
                line, size = [], 0
            line.append(word)
            size += len(word) + 1
        if line:
            chunks.append(" ".join(line))
    return chunks


def index_document(document):
    fragments = split_body(document["body"])
    search_texts = [f'{document["title"]} {document["tags"]} {fragment}' for fragment in fragments]
    vectors = embed(search_texts, "passage: ")
    return [
        (position, excerpt, search_text, vector.tobytes())
        for position, (excerpt, search_text, vector) in enumerate(zip(fragments, search_texts, vectors, strict=True))
    ]


def write_document(db, identifier, document, indexed, update=False):
    values = tuple(document[field] for field in DOCUMENT_FIELDS)
    if update:
        result = db.execute(
            """UPDATE documents SET title=?, product=?, version=?, url=?, tags=?, body=?,
               updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?""",
            (*values, identifier),
        )
        if result.rowcount == 0:
            return None
        db.execute("DELETE FROM chunks WHERE document_id=?", (identifier,))
    else:
        db.execute(
            "INSERT INTO documents(id,title,product,version,url,tags,body) VALUES (?,?,?,?,?,?,?)",
            (identifier, *values),
        )
    db.executemany(
        "INSERT INTO chunks(document_id,position,excerpt,search_text,embedding) VALUES (?,?,?,?,?)",
        ((identifier, *row) for row in indexed),
    )
    return dict(db.execute("SELECT * FROM documents WHERE id=?", (identifier,)).fetchone())


def initialize():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with connection() as db:
        db.execute("PRAGMA journal_mode=WAL")
        db.executescript(Path(__file__).with_name("schema.sql").read_text(encoding="utf-8"))
        if db.execute("SELECT 1 FROM settings WHERE key='seed_loaded'").fetchone():
            return
        docs = json.loads((ROOT / "data" / "corpus.json").read_text(encoding="utf-8"))
        prepared = [(item["id"], item, index_document(item)) for item in docs]
        db.execute("BEGIN IMMEDIATE")
        if db.execute("SELECT 1 FROM settings WHERE key='seed_loaded'").fetchone():
            return
        for identifier, document, indexed in prepared:
            write_document(db, identifier, document, indexed)
        db.execute("INSERT INTO settings VALUES ('seed_loaded','1')")


def list_documents():
    with connection() as db:
        rows = db.execute(
            """SELECT d.id,d.title,d.product,d.version,d.url,d.tags,d.updated_at,
               COUNT(c.id) AS fragment_count
               FROM documents d LEFT JOIN chunks c ON c.document_id=d.id
               GROUP BY d.id ORDER BY d.product, d.title"""
        ).fetchall()
    return [dict(row) for row in rows]


def read_document(identifier):
    with connection() as db:
        result = db.execute("SELECT * FROM documents WHERE id=?", (identifier,)).fetchone()
    return dict(result) if result else None


def save_document(document, identifier=None):
    indexed = index_document(document)
    with connection() as db:
        return write_document(db, identifier or uuid4().hex, document, indexed, update=identifier is not None)


def delete_document(identifier):
    with connection() as db:
        return db.execute("DELETE FROM documents WHERE id=?", (identifier,)).rowcount == 1
