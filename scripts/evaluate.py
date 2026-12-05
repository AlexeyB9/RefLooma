import json
from pathlib import Path
from statistics import median
import sys
from time import perf_counter

from backend.documents import initialize, list_documents
from backend.retrieval import answer_question, retrieve


CASES = (
    ("Что означает разница между EXPLAIN и EXPLAIN ANALYZE?", "pg-explain"),
    ("Почему план выбирает sequential scan, хотя есть индекс?", "pg-index"),
    ("Возвращает ли VACUUM FULL место операционной системе?", "pg-vacuum"),
    ("Как отменить часть действий внутри транзакции через SAVEPOINT?", "pg-transactions"),
    ("Как восстановить резервную копию pg_dump -Fc?", "pg-backup"),
    ("Что проверить при Connection refused к базе на 127.0.0.1?", "pg-connection"),
    ("Как запустить задачу сборки перед отладкой в launch.json?", "code-launch"),
    ("Как добавить вторую папку в рабочую область VS Code?", "code-workspace"),
    ("Где у VS Code лежат настройки отдельного проекта?", "code-settings"),
    ("Как подставить workspaceFolder в JSON конфигурации?", "code-variables"),
    ("Как изменить сочетание клавиш в keybindings.json?", "code-keybindings"),
    ("Что означает Stage перед коммитом в редакторе?", "code-git"),
)
OUTSIDE = ("Какова площадь Тихого океана?", "Как испечь шарлотку?", "Почему у Венеры нет спутников?")


def main():
    initialize()
    documents = list_documents()
    checks = []
    for question, expected in CASES:
        start = perf_counter()
        found = [source["document_id"] for source in retrieve(question)]
        checks.append({"question": question, "expected": expected, "found": found,
                       "ms": round((perf_counter() - start) * 1000)})
    outside = [{"question": question, "sources": len(retrieve(question))} for question in OUTSIDE]
    samples = [
        answer_question("Чем EXPLAIN ANALYZE отличается от EXPLAIN?", "PostgreSQL", "18", "answer"),
        answer_question("Как запустить сборку перед отладкой в VS Code?", "VS Code", "Актуальная справка", "answer"),
        answer_question("PostgreSQL отвечает Connection refused. Что проверить?", "PostgreSQL", "18", "diagnostic"),
        answer_question(OUTSIDE[0], "", "", "answer"),
    ]
    evidence = {
        "documents": len(documents), "fragments": sum(record["fragment_count"] for record in documents),
        "hit_at_1": sum(item["found"][:1] == [item["expected"]] for item in checks),
        "hit_at_3": sum(item["expected"] in item["found"] for item in checks),
        "median_search_ms": median(item["ms"] for item in checks),
        "checks": checks, "outside": outside, "samples": samples,
    }
    if sys.argv[1:]:
        target = Path(sys.argv[1])
        target.write_text(json.dumps(evidence, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({key: value for key, value in evidence.items() if key not in {"checks", "samples"}},
                     ensure_ascii=False))


if __name__ == "__main__":
    main()
