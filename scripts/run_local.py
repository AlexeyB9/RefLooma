from pathlib import Path
import os
import socket
from subprocess import CREATE_NO_WINDOW, Popen, TimeoutExpired
import sys

import uvicorn

from backend.config import MODEL_DIR, ROOT


def in_use(port):
    with socket.socket() as test:
        return test.connect_ex(("127.0.0.1", port)) == 0


def main():
    runtime = ROOT / ".runtime" / "llama" / "llama-server.exe"
    weights = MODEL_DIR / "qwen-1.5b-q4.gguf"
    if in_use(8787) or in_use(8898):
        sys.exit("Порты 8787 и 8898 уже заняты. Проверьте другой запущенный экземпляр RefLooma.")
    if not (ROOT / "dist" / "index.html").is_file():
        sys.exit("Соберите интерфейс командой npm.cmd run build.")
    if not runtime.is_file() or not weights.is_file():
        sys.exit("Загрузите локальные модели командой python scripts/fetch_models.py.")
    os.chdir(ROOT)
    log_path = Path(ROOT / ".runtime" / "model.log")
    with log_path.open("w", encoding="utf-8") as log:
        process = Popen(
            [str(runtime), "--host", "127.0.0.1", "--port", "8898", "-m", str(weights),
             "-t", "6", "-c", "4096", "-ngl", "0", "--parallel", "1"],
            cwd=runtime.parent, stdout=log, stderr=log, creationflags=CREATE_NO_WINDOW,
        )
        try:
            print("RefLooma · http://127.0.0.1:8787", flush=True)
            uvicorn.run("backend.main:app", host="127.0.0.1", port=8787)
        finally:
            process.terminate()
            try:
                process.wait(timeout=5)
            except TimeoutExpired:
                process.kill()
                process.wait()


if __name__ == "__main__":
    main()
