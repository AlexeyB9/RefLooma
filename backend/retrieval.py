import re
from time import perf_counter

import numpy as np

from .documents import connection
from .models import embed, generate_answer


STOP_WORDS = set("""
    как что чем для или это его той они мне при про мой моя можно нужно когда если
    почему зачем который чтобы какой какие делать работе запросе покажи хочу лучше
    how what does can and the why for with from that use using
""".split())
SOURCE_FIELDS = ("document_id", "title", "product", "version", "url", "excerpt")


def terms(text):
    words = re.findall(r"[^\W_]+(?:_[^\W_]+)*", text.casefold())
    return list(dict.fromkeys(word for word in words if len(word) >= 3 and word not in STOP_WORDS))


def retrieve(question, product="", version="", limit=3):
    words = terms(question)
    lexical_query = " OR ".join(f'"{word}"' for word in words[:24])
    scope = "WHERE (?='' OR d.product=?) AND (?='' OR d.version=?)"
    parameters = (product, product, version, version)
    with connection() as db:
        db.execute("BEGIN")
        rows = db.execute(
            """SELECT c.id,c.document_id,c.search_text,c.excerpt,c.embedding,
               d.product,d.version,d.title,d.url FROM chunks c JOIN documents d ON c.document_id=d.id """
            + scope, parameters,
        ).fetchall()
        lexical = {}
        if lexical_query:
            matches = db.execute(
                """SELECT c.id FROM chunk_index JOIN chunks c ON chunk_index.rowid=c.id
                   JOIN documents d ON c.document_id=d.id """
                + scope + " AND chunk_index MATCH ? ORDER BY bm25(chunk_index) LIMIT 24",
                (*parameters, lexical_query),
            )
            lexical = {row["id"]: index for index, row in enumerate(matches, start=1)}
    if not rows:
        return []

    vector = embed([question], "query: ")[0]
    matrix = np.vstack([np.frombuffer(row["embedding"], dtype="<f4") for row in rows])
    similarity = matrix @ vector
    scored = []
    for row, cosine in zip(rows, similarity, strict=True):
        rank = lexical.get(row["id"])
        combined = float(cosine) + (0.25 / (5 + rank) if rank else 0)
        if cosine >= 0.79 or (rank and cosine >= 0.76):
            scored.append((combined, float(cosine), row))
    scored.sort(key=lambda item: (-item[0], -item[1], item[2]["id"]))

    selected = []
    seen = set()
    for combined, cosine, row in scored:
        if combined < max(0.805, scored[0][0] - 0.055):
            break
        if row["document_id"] in seen:
            continue
        selected.append({**{field: row[field] for field in SOURCE_FIELDS}, "similarity": round(cosine, 3)})
        seen.add(row["document_id"])
        if len(selected) == limit:
            break
    return selected


def answer_question(question, product, version, mode):
    start = perf_counter()
    sources = retrieve(question, product, version)
    retrieved = perf_counter()
    answer = generate_answer(question, sources, mode) if sources else ""
    if answer is None:
        status = "excerpts"
        answer = "\n\n".join(f"{source['excerpt']} [{index}]" for index, source in enumerate(sources, 1))
    elif not answer:
        status = "insufficient"
        answer = ("В выбранной документации пока мало сведений для ответа. "
                  "Уточните продукт, добавьте текст ошибки или расширьте корпус.")
    else:
        status = "generated"
    return {
        "question": question, "answer": answer, "sources": sources, "status": status, "mode": mode,
        "search_ms": round((retrieved - start) * 1000),
        "elapsed_ms": round((perf_counter() - start) * 1000),
    }
